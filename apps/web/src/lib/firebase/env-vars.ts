import 'server-only';
import { createHash } from 'node:crypto';
import { decryptEnvValue, encryptEnvValue } from '@/lib/crypto/env-vars';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  runProjectMutationTransaction,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  envVarTargetSchema,
  projectEnvVarSchema,
  type ProjectDoc,
  type ProjectEnvVarDoc,
} from '@/lib/schemas/firestore';

export interface MaskedEnvVar {
  id: string;
  key: string;
  maskedPreview: string;
  target: ProjectEnvVarDoc['target'];
  updatedAt: string;
}

async function requireOwnedProject(projectId: string, uid: string) {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }
  const projectRef = db.collection('projects').doc(projectId);
  const snap = await projectRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }
  const project = snap.data() as ProjectDoc;
  if (project.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  return { db, projectRef, project };
}

function varIdFromKey(key: string): string {
  return `env_${createHash('sha256').update(key).digest('hex').slice(0, 16)}`;
}

export async function listProjectEnvVars(projectId: string, uid: string): Promise<MaskedEnvVar[]> {
  const { projectRef } = await requireOwnedProject(projectId, uid);
  const snap = await projectRef.collection('envVars').get();
  return snap.docs
    .map((d) => {
      const parsed = projectEnvVarSchema.parse(d.data());
      return {
        id: parsed.id,
        key: parsed.key,
        maskedPreview: parsed.maskedPreview,
        target: parsed.target,
        updatedAt: parsed.updatedAt,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export async function upsertProjectEnvVar(
  projectId: string,
  uid: string,
  input: { key: string; value: string; target?: string },
): Promise<MaskedEnvVar> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }

  const normalizedKey = input.key.trim().toUpperCase();
  const target = envVarTargetSchema.parse(input.target ?? 'all');
  const encrypted = encryptEnvValue(input.value);
  const id = varIdFromKey(normalizedKey);

  return runProjectMutationTransaction({
    db: db as unknown as ProjectTransactionDb,
    projectId,
    uid,
    action: 'updated with environment variables',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, projectRef }) => {
      const ref = projectRef.collection('envVars').doc(id);
      const existing = await tx.get(ref);
      const now = new Date().toISOString();
      const createdAt = existing.exists
        ? ((existing.data() as Partial<ProjectEnvVarDoc>).createdAt ?? now)
        : now;

      const doc = projectEnvVarSchema.parse({
        id,
        projectId,
        ownerId: uid,
        key: normalizedKey,
        ...encrypted,
        target,
        createdAt,
        updatedAt: now,
      });

      tx.set(ref, doc);
      return {
        id: doc.id,
        key: doc.key,
        maskedPreview: doc.maskedPreview,
        target: doc.target,
        updatedAt: doc.updatedAt,
      };
    },
  });
}

export async function revealProjectEnvVar(
  projectId: string,
  uid: string,
  varId: string,
): Promise<{ key: string; value: string }> {
  const { projectRef } = await requireOwnedProject(projectId, uid);
  const snap = await projectRef.collection('envVars').doc(varId).get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Environment variable not found.', 404);
  }
  const doc = projectEnvVarSchema.parse(snap.data());
  return {
    key: doc.key,
    value: decryptEnvValue({
      encryptedValue: doc.encryptedValue,
      iv: doc.iv,
      authTag: doc.authTag,
    }),
  };
}

export async function deleteProjectEnvVar(
  projectId: string,
  uid: string,
  varId: string,
): Promise<void> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }

  await runProjectMutationTransaction({
    db: db as unknown as ProjectTransactionDb,
    projectId,
    uid,
    action: 'modified by deleting environment variables',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, projectRef }) => {
      tx.delete(projectRef.collection('envVars').doc(varId));
    },
  });
}
