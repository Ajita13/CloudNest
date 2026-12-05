import fs from 'node:fs';
import path from 'node:path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { validateProjectFile } from '../src/lib/files/validation';
import { templateDocSchema } from '../src/lib/schemas/templates';
import { BUILT_IN_TEMPLATES, getCompiledTemplateFiles } from '../src/lib/templates/catalog';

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

async function seedTemplates() {
  loadEnvFile(path.resolve(process.cwd(), '.env.local'));
  loadEnvFile(path.resolve(process.cwd(), '.env'));
  loadEnvFile(path.resolve(process.cwd(), '../../.env'));

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

  if (!projectId || !clientEmail || !privateKey || !bucketName) {
    console.error(
      'Missing Firebase Admin credentials. Ensure FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY, and FIREBASE_STORAGE_BUCKET are set in apps/web/.env.local.',
    );
    process.exit(1);
  }

  if (getApps().length === 0) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      storageBucket: bucketName,
    });
  }

  const db = getFirestore();
  const bucket = getStorage().bucket(bucketName);
  const now = new Date().toISOString();

  console.log(`Seeding ${BUILT_IN_TEMPLATES.length} CloudNest templates to Firestore & Storage...`);

  for (const tpl of BUILT_IN_TEMPLATES) {
    const files = getCompiledTemplateFiles(tpl);
    const storagePrefix = `templates/${tpl.id}`;
    const uploadedPaths: string[] = [];

    for (const file of files) {
      const buffer = Buffer.from(file.content, 'utf-8');
      const validation = validateProjectFile(file.relativePath, buffer.byteLength);
      const contentType = validation.ok ? validation.file.contentType : 'application/octet-stream';

      await bucket.file(`${storagePrefix}/${file.relativePath}`).save(buffer, {
        contentType,
        resumable: false,
      });

      if (file.relativePath !== 'preview.svg') {
        uploadedPaths.push(file.relativePath);
      }
    }

    const templateDoc = templateDocSchema.parse({
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      description: tpl.description,
      tags: tpl.tags,
      previewImageUrl: `/api/templates/${tpl.id}/preview/preview.svg`,
      storagePrefix,
      filePaths: uploadedPaths,
      builderState: tpl.builderState,
      featured: tpl.featured,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('templates').doc(tpl.id).set(templateDoc);
    console.log(`  ✓ Seeded ${tpl.id} (${tpl.category})`);
  }

  console.log('Done seeding CloudNest templates.');
}

seedTemplates().catch((err) => {
  console.error('Template seeding failed:', err);
  process.exit(1);
});
