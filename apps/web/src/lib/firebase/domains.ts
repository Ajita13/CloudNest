import 'server-only';
import { randomBytes } from 'node:crypto';
import {
  buildDnsInstructions,
  normalizeCustomDomain,
  verifyDomainDnsRecords,
  type DnsRecordInstruction,
} from '@/lib/domains/dns';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  domainDocSchema,
  type DomainDoc,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

export interface EnrichedDomain extends DomainDoc {
  projectName: string;
  projectSlug: string;
  dnsRecords: DnsRecordInstruction[];
}

function requireDb() {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }
  return db;
}

function enrichDomain(domain: DomainDoc, proj?: ProjectDoc | null): EnrichedDomain {
  const apexIp = process.env.CUSTOM_DOMAIN_A_RECORD || '76.76.21.21';
  return {
    ...domain,
    projectName: proj?.name ?? 'CloudNest Site',
    projectSlug: proj?.slug ?? domain.slug ?? domain.projectId,
    dnsRecords:
      domain.type === 'custom'
        ? buildDnsInstructions(domain.id, domain.verificationToken, domain.dnsTarget, apexIp)
        : [],
  };
}

export async function listUserDomains(uid: string, projectId?: string): Promise<EnrichedDomain[]> {
  const db = requireDb();
  const [projectsSnap, domainsSnap] = await Promise.all([
    db.collection('projects').where('ownerId', '==', uid).get(),
    projectId
      ? db.collection('domains').where('projectId', '==', projectId).get()
      : db.collection('domains').where('ownerId', '==', uid).get(),
  ]);

  const projectMap = new Map<string, ProjectDoc>();
  for (const doc of projectsSnap.docs) {
    projectMap.set(doc.id, doc.data() as ProjectDoc);
  }

  return domainsSnap.docs
    .map((doc) => {
      const parsed = domainDocSchema.parse(doc.data());
      if (parsed.ownerId !== uid) return null;
      return enrichDomain(parsed, projectMap.get(parsed.projectId));
    })
    .filter((item): item is EnrichedDomain => item !== null)
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.id.localeCompare(b.id));
}

export async function addCustomDomainToProject(
  user: UserDoc,
  projectId: string,
  rawHostname: string,
): Promise<EnrichedDomain> {
  const db = requireDb();
  const rootDomain = getClientEnv().NEXT_PUBLIC_ROOT_DOMAIN;

  const normalized = normalizeCustomDomain(rawHostname, rootDomain);
  if (!normalized.ok) {
    throw new ProjectRepositoryError(normalized.reason, 400);
  }

  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }
  const project = projectSnap.data() as ProjectDoc;
  if (project.ownerId !== user.uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  // Enforce plan custom domain quota
  const userDomainsSnap = await db.collection('domains').where('ownerId', '==', user.uid).get();
  const customCount = userDomainsSnap.docs.filter(
    (d) => (d.data() as DomainDoc).type === 'custom',
  ).length;
  const maxCustomDomains = user.plan === 'pro' ? 10 : user.plan === 'team' ? 50 : 1;
  if (customCount >= maxCustomDomains) {
    throw new ProjectRepositoryError(
      `Custom domain limit reached (${maxCustomDomains} on ${user.plan} plan).`,
      403,
    );
  }

  const domainRef = db.collection('domains').doc(normalized.hostname);
  const existing = await domainRef.get();
  if (existing.exists) {
    throw new ProjectRepositoryError(
      `Domain "${normalized.hostname}" is already registered on CloudNest.`,
      409,
    );
  }

  const now = new Date().toISOString();
  const verificationToken = `cloudnest-verify=${randomBytes(12).toString('hex')}`;
  const serverEnv = getServerEnv();
  const dnsTarget = serverEnv.CUSTOM_DOMAIN_CNAME_TARGET || 'cname.vercel-dns.com';

  const domainDoc = domainDocSchema.parse({
    id: normalized.hostname,
    projectId: project.id,
    ownerId: user.uid,
    type: 'custom',
    slug: null,
    verificationStatus: 'pending',
    verificationToken,
    dnsTarget,
    sslStatus: 'pending',
    isPrimary: false,
    lastCheckedAt: null,
    verifiedAt: null,
    createdAt: now,
  });

  await domainRef.set(domainDoc);
  return enrichDomain(domainDoc, project);
}

export async function verifyCustomDomain(
  uid: string,
  domainId: string,
): Promise<{ domain: EnrichedDomain; details: string[] }> {
  const db = requireDb();
  const domainRef = db.collection('domains').doc(domainId.toLowerCase());
  const snap = await domainRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const domain = domainDocSchema.parse(snap.data());
  if (domain.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  const projectSnap = await db.collection('projects').doc(domain.projectId).get();
  const project = projectSnap.exists ? (projectSnap.data() as ProjectDoc) : null;

  if (domain.type === 'subdomain') {
    return {
      domain: enrichDomain(domain, project),
      details: ['Built-in CloudNest subdomain is automatically verified with SSL.'],
    };
  }

  const dnsResult = await verifyDomainDnsRecords(
    domain.id,
    domain.verificationToken,
    domain.dnsTarget,
  );
  const now = new Date().toISOString();

  const updated = domainDocSchema.parse({
    ...domain,
    verificationStatus: dnsResult.verificationStatus,
    sslStatus: dnsResult.sslStatus,
    lastCheckedAt: now,
    verifiedAt:
      dnsResult.verificationStatus === 'verified' ? (domain.verifiedAt ?? now) : domain.verifiedAt,
  });

  await domainRef.set(
    {
      verificationStatus: updated.verificationStatus,
      sslStatus: updated.sslStatus,
      lastCheckedAt: updated.lastCheckedAt,
      verifiedAt: updated.verifiedAt,
    },
    { merge: true },
  );

  return {
    domain: enrichDomain(updated, project),
    details: dnsResult.details,
  };
}

export async function setPrimaryProjectDomain(
  uid: string,
  domainId: string,
): Promise<EnrichedDomain> {
  const db = requireDb();
  const targetRef = db.collection('domains').doc(domainId.toLowerCase());
  const snap = await targetRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const target = domainDocSchema.parse(snap.data());
  if (target.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  if (target.verificationStatus !== 'verified') {
    throw new ProjectRepositoryError('Verify DNS records before setting a primary domain.', 400);
  }

  const siblingsSnap = await db
    .collection('domains')
    .where('projectId', '==', target.projectId)
    .get();

  const batch = db.batch();
  for (const doc of siblingsSnap.docs) {
    batch.set(doc.ref, { isPrimary: doc.id === target.id }, { merge: true });
  }
  await batch.commit();

  const projSnap = await db.collection('projects').doc(target.projectId).get();
  const project = projSnap.exists ? (projSnap.data() as ProjectDoc) : null;

  return enrichDomain({ ...target, isPrimary: true }, project);
}

export async function deleteCustomDomain(uid: string, domainId: string): Promise<void> {
  const db = requireDb();
  const targetRef = db.collection('domains').doc(domainId.toLowerCase());
  const snap = await targetRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const target = domainDocSchema.parse(snap.data());
  if (target.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  if (target.type === 'subdomain') {
    throw new ProjectRepositoryError('Cannot remove the default CloudNest subdomain.', 400);
  }

  await targetRef.delete();

  if (target.isPrimary) {
    const siblingsSnap = await db
      .collection('domains')
      .where('projectId', '==', target.projectId)
      .get();
    const fallbackSub = siblingsSnap.docs.find((d) => (d.data() as DomainDoc).type === 'subdomain');
    if (fallbackSub) {
      await fallbackSub.ref.set({ isPrimary: true }, { merge: true });
    }
  }
}

/** Resolves any verified custom hostname (or subdomain) to its CloudNest project slug. */
export async function resolveHostnameToSlug(rawHost: string): Promise<string | null> {
  const host = rawHost.split(':')[0]?.toLowerCase().trim();
  if (!host) return null;

  const db = getAdminDb();
  if (!db) return null;

  const domainSnap = await db.collection('domains').doc(host).get();
  if (!domainSnap.exists) return null;

  const domain = domainDocSchema.parse(domainSnap.data());
  if (domain.type === 'custom' && domain.verificationStatus !== 'verified') {
    return null;
  }
  if (domain.slug) return domain.slug;

  const projectSnap = await db.collection('projects').doc(domain.projectId).get();
  if (!projectSnap.exists) return null;
  return (projectSnap.data() as ProjectDoc).slug ?? null;
}
