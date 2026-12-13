import 'server-only';
import { randomBytes } from 'node:crypto';
import { PLAN_LIMITS } from '@/lib/constants/plans';
import {
  buildDnsInstructions,
  normalizeCustomDomain,
  verifyDomainDnsRecords,
  type DnsRecordInstruction,
} from '@/lib/domains/dns';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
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
  const txDb = db as unknown as ProjectTransactionDb;
  const rootDomain = getClientEnv().NEXT_PUBLIC_ROOT_DOMAIN;

  const normalized = normalizeCustomDomain(rawHostname, rootDomain);
  if (!normalized.ok) {
    throw new ProjectRepositoryError(normalized.reason, 400);
  }

  return runProjectMutationTransaction({
    db: txDb,
    projectId,
    uid: user.uid,
    action: 'assigned a custom domain',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, project }) => {
      const typedProject = project as unknown as ProjectDoc;
      const domainRef = txDb.collection('domains').doc(normalized.hostname);
      const userDomainsQuery = txDb.collection('domains').where('ownerId', '==', user.uid);

      const [userDomainsSnap, existing] = await Promise.all([
        tx.get(userDomainsQuery),
        tx.get(domainRef),
      ]);

      const customCount = userDomainsSnap.docs.filter(
        (d) => (d.data() as DomainDoc).type === 'custom',
      ).length;
      const maxCustomDomains = PLAN_LIMITS[user.plan].maxCustomDomains;
      if (customCount >= maxCustomDomains) {
        throw new ProjectRepositoryError(
          `Custom domain limit reached (${maxCustomDomains} on ${user.plan} plan).`,
          403,
        );
      }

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
        projectId: typedProject.id,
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

      tx.set(domainRef, domainDoc);
      return enrichDomain(domainDoc, typedProject);
    },
  });
}

export async function verifyCustomDomain(
  uid: string,
  domainId: string,
): Promise<{ domain: EnrichedDomain; details: string[] }> {
  const db = requireDb();
  const txDb = db as unknown as ProjectTransactionDb;
  const domainKey = domainId.toLowerCase();
  const initialSnap = await db.collection('domains').doc(domainKey).get();
  if (!initialSnap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const initialDomain = domainDocSchema.parse(initialSnap.data());
  if (initialDomain.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  return withProjectMutationLease(
    {
      db: txDb,
      projectId: initialDomain.projectId,
      uid,
      action: 'modified by domain verification',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async ({ project }) => {
      if (initialDomain.type === 'subdomain') {
        return {
          domain: enrichDomain(initialDomain, project as unknown as ProjectDoc),
          details: ['Built-in CloudNest subdomain is automatically verified with SSL.'],
        };
      }

      const dnsResult = await verifyDomainDnsRecords(
        initialDomain.id,
        initialDomain.verificationToken,
        initialDomain.dnsTarget,
      );

      return runProjectMutationTransaction({
        db: txDb,
        projectId: initialDomain.projectId,
        uid,
        action: 'modified by domain verification',
        missingAsConflict: true,
        createError: (message, status) => new ProjectRepositoryError(message, status),
        mutate: async ({ tx, project: latestProject }) => {
          const domainRef = txDb.collection('domains').doc(domainKey);
          const currentSnap = await tx.get(domainRef);
          if (!currentSnap.exists) {
            throw new ProjectRepositoryError('Domain not found.', 404);
          }

          const latestDomain = domainDocSchema.parse(currentSnap.data());
          const now = new Date().toISOString();
          const updated = domainDocSchema.parse({
            ...latestDomain,
            verificationStatus: dnsResult.verificationStatus,
            sslStatus: dnsResult.sslStatus,
            lastCheckedAt: now,
            verifiedAt:
              dnsResult.verificationStatus === 'verified'
                ? (latestDomain.verifiedAt ?? now)
                : latestDomain.verifiedAt,
          });

          tx.set(
            domainRef,
            {
              verificationStatus: updated.verificationStatus,
              sslStatus: updated.sslStatus,
              lastCheckedAt: updated.lastCheckedAt,
              verifiedAt: updated.verifiedAt,
            },
            { merge: true },
          );

          return {
            domain: enrichDomain(updated, latestProject as unknown as ProjectDoc),
            details: dnsResult.details,
          };
        },
      });
    },
  );
}

export async function setPrimaryProjectDomain(
  uid: string,
  domainId: string,
): Promise<EnrichedDomain> {
  const db = requireDb();
  const txDb = db as unknown as ProjectTransactionDb;
  const domainKey = domainId.toLowerCase();
  const snap = await db.collection('domains').doc(domainKey).get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const initialTarget = domainDocSchema.parse(snap.data());
  if (initialTarget.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  return runProjectMutationTransaction({
    db: txDb,
    projectId: initialTarget.projectId,
    uid,
    action: 'updated with a primary domain',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, project }) => {
      const targetRef = txDb.collection('domains').doc(domainKey);
      const siblingsQuery = txDb
        .collection('domains')
        .where('projectId', '==', initialTarget.projectId);

      const [latestSnap, siblingsSnap] = await Promise.all([
        tx.get(targetRef),
        tx.get(siblingsQuery),
      ]);
      if (!latestSnap.exists) {
        throw new ProjectRepositoryError('Domain not found.', 404);
      }

      const target = domainDocSchema.parse(latestSnap.data());
      if (target.verificationStatus !== 'verified') {
        throw new ProjectRepositoryError(
          'Verify DNS records before setting a primary domain.',
          400,
        );
      }

      for (const doc of siblingsSnap.docs) {
        tx.set(doc.ref, { isPrimary: doc.id === target.id }, { merge: true });
      }

      return enrichDomain({ ...target, isPrimary: true }, project as unknown as ProjectDoc);
    },
  });
}

export async function deleteCustomDomain(uid: string, domainId: string): Promise<void> {
  const db = requireDb();
  const txDb = db as unknown as ProjectTransactionDb;
  const domainKey = domainId.toLowerCase();
  const snap = await db.collection('domains').doc(domainKey).get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Domain not found.', 404);
  }

  const initialTarget = domainDocSchema.parse(snap.data());
  if (initialTarget.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  if (initialTarget.type === 'subdomain') {
    throw new ProjectRepositoryError('Cannot remove the default CloudNest subdomain.', 400);
  }

  await runProjectMutationTransaction({
    db: txDb,
    projectId: initialTarget.projectId,
    uid,
    action: 'modified by removing a custom domain',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx }) => {
      const targetRef = txDb.collection('domains').doc(domainKey);
      const siblingsQuery = txDb
        .collection('domains')
        .where('projectId', '==', initialTarget.projectId);

      const [latestSnap, siblingsSnap] = await Promise.all([
        tx.get(targetRef),
        tx.get(siblingsQuery),
      ]);
      if (!latestSnap.exists) {
        throw new ProjectRepositoryError('Domain not found.', 404);
      }

      const target = domainDocSchema.parse(latestSnap.data());
      if (target.type === 'subdomain') {
        throw new ProjectRepositoryError('Cannot remove the default CloudNest subdomain.', 400);
      }

      tx.delete(targetRef);

      if (target.isPrimary) {
        const fallbackSub = siblingsSnap.docs.find(
          (d) => d.id !== target.id && (d.data() as DomainDoc).type === 'subdomain',
        );
        if (fallbackSub) {
          tx.set(fallbackSub.ref, { isPrimary: true }, { merge: true });
        }
      }
    },
  });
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
  const projectSnap = await db.collection('projects').doc(domain.projectId).get();
  if (!projectSnap.exists) return null;

  const project = projectSnap.data() as ProjectDoc;
  if (project.status === 'deleting') return null;

  return domain.slug ?? project.slug ?? null;
}
