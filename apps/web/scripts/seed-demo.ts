import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { compileBuilderToFiles } from '../src/lib/builder/compiler';
import { createInitialBuilderDocument } from '../src/lib/builder/defaults';
import { PLAN_LIMITS } from '../src/lib/constants/plans';

const DEMO_UID = 'demo_cloudnest_user';
const DEMO_PROJECT_ID = 'proj_demo_portfolio';
const DEMO_DEPLOYMENT_ID = 'dep_demo_portfolio_v1';
const DEMO_SLUG = 'cloudnest-demo-portfolio';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getBlobId(relativePath: string): string {
  return createHash('sha256').update(relativePath).digest('hex').slice(0, 32);
}

async function seedDemo() {
  loadEnvFile(path.resolve(process.cwd(), '.env.local'));
  loadEnvFile(path.resolve(process.cwd(), '.env'));

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    process.stderr.write('Missing FIREBASE_ADMIN_* credentials in apps/web/.env.local.\n');
    process.exit(1);
  }

  if (getApps().length === 0) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
  }

  const db = getFirestore();
  const isClean = process.argv.includes('--clean');

  if (isClean) {
    const subs = await db
      .collection('projects')
      .doc(DEMO_PROJECT_ID)
      .collection('form_submissions')
      .get();
    const files = await db.collection('projects').doc(DEMO_PROJECT_ID).collection('files').get();
    const blobs = await db.collection('projects').doc(DEMO_PROJECT_ID).collection('blobs').get();
    const depBlobs = await db
      .collection('deployments')
      .doc(DEMO_DEPLOYMENT_ID)
      .collection('blobs')
      .get();

    const batch = db.batch();
    for (const d of [...subs.docs, ...files.docs, ...blobs.docs, ...depBlobs.docs]) {
      batch.delete(d.ref);
    }
    batch.delete(db.collection('projects').doc(DEMO_PROJECT_ID));
    batch.delete(db.collection('deployments').doc(DEMO_DEPLOYMENT_ID));
    batch.delete(db.collection('slugs').doc(DEMO_SLUG));
    batch.delete(db.collection('users').doc(DEMO_UID));
    await batch.commit();
    process.stdout.write('Removed CloudNest demo Firestore records.\n');
    return;
  }

  const now = new Date().toISOString();
  const builderDoc = createInitialBuilderDocument('CloudNest Demo Portfolio');
  const compiled = compileBuilderToFiles(builderDoc);
  const totalBytes = compiled.reduce((acc, f) => acc + Buffer.byteLength(f.content, 'utf-8'), 0);

  await db.collection('users').doc(DEMO_UID).set(
    {
      uid: DEMO_UID,
      name: 'Demo Creator',
      email: 'demo@cloudnest.local',
      photoURL: null,
      defaultTheme: 'dark',
      accentColor: 'rose',
      onboardingCompleted: true,
      plan: 'free',
      storageUsed: totalBytes,
      limits: PLAN_LIMITS.free,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    },
    { merge: true },
  );

  await db.collection('slugs').doc(DEMO_SLUG).set({
    slug: DEMO_SLUG,
    projectId: DEMO_PROJECT_ID,
    ownerId: DEMO_UID,
    createdAt: now,
  });

  await db
    .collection('projects')
    .doc(DEMO_PROJECT_ID)
    .set({
      id: DEMO_PROJECT_ID,
      ownerId: DEMO_UID,
      name: 'CloudNest Demo Portfolio',
      slug: DEMO_SLUG,
      description:
        'Realistic demo portfolio seeded via Firestore Blob Store (no Blaze bucket needed).',
      status: 'live',
      sourceType: 'builder',
      framework: 'static',
      templateId: 'nova-portfolio',
      activeDeploymentId: DEMO_DEPLOYMENT_ID,
      latestDeploymentId: DEMO_DEPLOYMENT_ID,
      deploymentCount: 1,
      totalBytes,
      liveUrl: `/s/${DEMO_SLUG}`,
      customDomain: null,
      githubRepo: null,
      builderState: builderDoc,
      createdAt: now,
      updatedAt: now,
    });

  const batch = db.batch();
  for (const file of compiled) {
    const bytes = Buffer.from(file.content, 'utf-8');
    const blobId = getBlobId(file.relativePath);
    const contentType = file.relativePath.endsWith('.css')
      ? 'text/css; charset=utf-8'
      : 'text/html; charset=utf-8';

    batch.set(db.collection('projects').doc(DEMO_PROJECT_ID).collection('files').doc(blobId), {
      id: blobId,
      projectId: DEMO_PROJECT_ID,
      ownerId: DEMO_UID,
      path: file.relativePath,
      name: file.relativePath.split('/').pop() ?? file.relativePath,
      contentType,
      sizeBytes: bytes.byteLength,
      storageBackend: 'firestore',
      createdAt: now,
      updatedAt: now,
    });

    batch.set(db.collection('projects').doc(DEMO_PROJECT_ID).collection('blobs').doc(blobId), {
      relativePath: file.relativePath,
      contentBase64: bytes.toString('base64'),
      contentType,
      sizeBytes: bytes.byteLength,
      updatedAt: now,
    });

    batch.set(
      db.collection('deployments').doc(DEMO_DEPLOYMENT_ID).collection('blobs').doc(blobId),
      {
        relativePath: file.relativePath,
        contentBase64: bytes.toString('base64'),
        contentType,
        sizeBytes: bytes.byteLength,
        updatedAt: now,
      },
    );
  }

  batch.set(db.collection('deployments').doc(DEMO_DEPLOYMENT_ID), {
    id: DEMO_DEPLOYMENT_ID,
    projectId: DEMO_PROJECT_ID,
    ownerId: DEMO_UID,
    version: 1,
    isActive: true,
    status: 'live',
    commitMessage: 'Initial demo portfolio deployment',
    fileCount: compiled.length,
    totalBytes,
    storageBackend: 'firestore',
    buildDurationMs: 420,
    logs: ['[seed] Compiled builder workspace', '[live] Served via Firestore Blob Store'],
    createdAt: now,
    updatedAt: now,
    deployedAt: now,
  });

  batch.set(
    db
      .collection('projects')
      .doc(DEMO_PROJECT_ID)
      .collection('form_submissions')
      .doc('sub_demo_lead_01'),
    {
      id: 'sub_demo_lead_01',
      projectId: DEMO_PROJECT_ID,
      ownerId: DEMO_UID,
      slug: DEMO_SLUG,
      formType: 'contact',
      name: 'Priya Sharma',
      email: 'priya.sample@example.com',
      message: 'Interested in collaborating on a product design sprint.',
      reservationDate: null,
      guests: null,
      recipientEmail: null,
      pagePath: '/',
      status: 'pending_review',
      createdAt: now,
    },
  );

  await batch.commit();
  process.stdout.write(
    `Seeded Firestore demo site at /s/${DEMO_SLUG} (run with --clean to remove).\n`,
  );
}

seedDemo().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
