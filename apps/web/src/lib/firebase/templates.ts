import 'server-only';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { normalizeRelativeFilePath, validateProjectFile } from '@/lib/files/validation';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { uploadProjectFiles } from '@/lib/firebase/files';
import { createProjectForUser, ProjectRepositoryError } from '@/lib/firebase/projects';
import type { ProjectDoc, UserDoc } from '@/lib/schemas/firestore';
import {
  templateDocSchema,
  type CloneTemplateInput,
  type TemplateDoc,
} from '@/lib/schemas/templates';
import {
  BUILT_IN_TEMPLATES,
  buildTemplatePreviewSvg,
  getCompiledTemplateFiles,
  type BuiltInTemplate,
} from '@/lib/templates/catalog';

function toBuiltinTemplateDoc(tpl: BuiltInTemplate): TemplateDoc {
  const now = '2026-12-01T00:00:00.000Z';
  const compiled = compileBuilderToFiles(tpl.builderState);
  return {
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    description: tpl.description,
    tags: tpl.tags,
    previewImageUrl: `/api/templates/${tpl.id}/preview/preview.svg`,
    storagePrefix: `templates/${tpl.id}`,
    filePaths: compiled.map((f) => f.relativePath),
    builderState: tpl.builderState,
    featured: tpl.featured,
    createdAt: now,
    updatedAt: now,
  };
}

function getStorageBucket() {
  const storage = getAdminStorage();
  if (!storage) return null;
  const bucketName =
    getServerEnv().FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  return bucketName ? storage.bucket(bucketName) : null;
}

/** Lists templates from Firestore if seeded, falling back cleanly to the built-in catalog. */
export async function listTemplates(): Promise<{
  templates: TemplateDoc[];
  source: 'firestore' | 'builtin';
}> {
  const db = getAdminDb();
  if (db) {
    try {
      const snap = await db.collection('templates').get();
      if (!snap.empty) {
        const docs = snap.docs
          .map((d) => templateDocSchema.parse(d.data()))
          .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
        return { templates: docs, source: 'firestore' };
      }
    } catch {
      // Fall back to built-in catalog if Firestore isn't seeded or reachable
    }
  }

  return {
    templates: BUILT_IN_TEMPLATES.map(toBuiltinTemplateDoc),
    source: 'builtin',
  };
}

/** Serves template HTML/CSS/SVG assets from Firebase Storage or compiles on demand. */
export async function getTemplatePreviewAsset(
  templateId: string,
  rawPath: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const normalized = normalizeRelativeFilePath(rawPath || 'index.html');
  if (!normalized) return null;

  const bucket = getStorageBucket();
  if (bucket) {
    try {
      const storagePath = `templates/${templateId}/${normalized}`;
      const fileRef = bucket.file(storagePath);
      const [exists] = await fileRef.exists();
      if (exists) {
        const [buffer] = await fileRef.download();
        const validation = validateProjectFile(normalized, buffer.byteLength);
        return {
          buffer,
          contentType: validation.ok ? validation.file.contentType : 'application/octet-stream',
        };
      }
    } catch {
      // Fallback to built-in compiler below
    }
  }

  const builtin = BUILT_IN_TEMPLATES.find((t) => t.id === templateId);
  if (!builtin) return null;

  if (normalized === 'preview.svg') {
    return {
      buffer: Buffer.from(buildTemplatePreviewSvg(builtin), 'utf-8'),
      contentType: 'image/svg+xml',
    };
  }

  const files = getCompiledTemplateFiles(builtin);
  const match = files.find((f) => f.relativePath === normalized);
  if (!match) return null;

  const validation = validateProjectFile(normalized, Buffer.byteLength(match.content, 'utf-8'));
  return {
    buffer: Buffer.from(match.content, 'utf-8'),
    contentType: validation.ok ? validation.file.contentType : 'text/plain; charset=utf-8',
  };
}

/** Clones a template's builderState and Storage files into a brand-new user project. */
export async function cloneTemplateIntoProject(
  user: UserDoc,
  templateId: string,
  input: CloneTemplateInput,
): Promise<ProjectDoc> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }

  let templateDoc: TemplateDoc | null = null;
  const fsSnap = await db.collection('templates').doc(templateId).get();
  if (fsSnap.exists) {
    templateDoc = templateDocSchema.parse(fsSnap.data());
  } else {
    const builtin = BUILT_IN_TEMPLATES.find((t) => t.id === templateId);
    if (builtin) templateDoc = toBuiltinTemplateDoc(builtin);
  }

  if (!templateDoc) {
    throw new ProjectRepositoryError('Template not found.', 404);
  }

  // Gather files from Firebase Storage first, or compile from builderState if unseeded
  const bucket = getStorageBucket();
  const filesToCopy: Array<{ relativePath: string; buffer: Buffer }> = [];

  if (bucket && fsSnap.exists) {
    for (const relPath of templateDoc.filePaths) {
      try {
        const [buffer] = await bucket.file(`${templateDoc.storagePrefix}/${relPath}`).download();
        filesToCopy.push({ relativePath: relPath, buffer });
      } catch {
        // Fallback below if any Storage object is missing
      }
    }
  }

  if (filesToCopy.length === 0) {
    const compiled = compileBuilderToFiles(templateDoc.builderState);
    for (const file of compiled) {
      filesToCopy.push({
        relativePath: file.relativePath,
        buffer: Buffer.from(file.content, 'utf-8'),
      });
    }
  }

  // Create project + claim unique slug transactionally
  const created = await createProjectForUser(user, {
    name: input.name,
    slug: input.slug,
    description: templateDoc.description,
    sourceType: 'template',
    framework: 'static',
    templateId: templateDoc.id,
  });

  const now = new Date().toISOString();
  await db.collection('projects').doc(created.id).set(
    {
      builderState: templateDoc.builderState,
      updatedAt: now,
    },
    { merge: true },
  );

  // Write template files into users/{uid}/projects/{projectId}/
  try {
    const uploadResult = await uploadProjectFiles(created.id, user, filesToCopy);
    return {
      ...created,
      builderState: templateDoc.builderState,
      totalBytes: uploadResult.projectTotalBytes,
      updatedAt: now,
    };
  } catch (err) {
    // Still keep the project if Storage bucket isn't configured yet, or rethrow quota errors
    if (err instanceof ProjectRepositoryError && err.status === 413) {
      throw err;
    }
    return {
      ...created,
      builderState: templateDoc.builderState,
      updatedAt: now,
    };
  }
}
