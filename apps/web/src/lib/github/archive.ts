import { createHmac, timingSafeEqual } from 'node:crypto';
import JSZip from 'jszip';
import {
  MAX_FILE_SIZE_BYTES,
  MAX_ZIP_COMPRESSION_RATIO,
  MAX_ZIP_ENTRIES,
  MAX_ZIP_SIZE_BYTES,
  MAX_ZIP_UNCOMPRESSED_BYTES,
  validateProjectFile,
  type ValidatedFileInfo,
} from '@/lib/files/validation';

export interface ExtractedRepoFile {
  file: ValidatedFileInfo;
  buffer: Buffer;
}

/** Verifies GitHub's X-Hub-Signature-256 header using constant-time comparison. */
export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expectedHex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length).trim();

  if (expectedHex.length !== providedHex.length) {
    return false;
  }

  try {
    return timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(providedHex, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Extracts files from a GitHub zipball archive, stripping the `<owner>-<repo>-<sha>/` wrapper
 * and optionally filtering/stripping the chosen build output folder (e.g. `dist`, `out`, `public`, or `/`).
 */
export async function extractGitHubRepoArchive(
  zipBuffer: Buffer,
  outputDir = '/',
): Promise<{
  entries: ExtractedRepoFile[];
  rejected: Array<{ path: string; reason: string }>;
}> {
  if (zipBuffer.byteLength > MAX_ZIP_SIZE_BYTES) {
    throw new Error('Repository archive exceeds the 50 MB limit.');
  }

  const archive = await JSZip.loadAsync(zipBuffer);
  const allNames = Object.keys(archive.files).filter((name) => {
    const obj = archive.files[name];
    return obj && !obj.dir;
  });

  if (allNames.length > MAX_ZIP_ENTRIES * 3) {
    throw new Error('Repository archive has too many files. Specify a build output subfolder.');
  }

  const cleanOutputDir = outputDir
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim();

  const entries: ExtractedRepoFile[] = [];
  const rejected: Array<{ path: string; reason: string }> = [];
  let totalUncompressed = 0;

  for (const rawName of allNames) {
    const normalizedRaw = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    const slashIdx = normalizedRaw.indexOf('/');
    // Strip GitHub's `<owner>-<repo>-<sha>/` top-level directory
    const repoRelative = slashIdx !== -1 ? normalizedRaw.slice(slashIdx + 1) : normalizedRaw;
    if (!repoRelative) continue;

    let targetPath = repoRelative;
    if (cleanOutputDir && cleanOutputDir !== '.') {
      const prefix = `${cleanOutputDir}/`;
      if (!repoRelative.startsWith(prefix)) {
        continue;
      }
      targetPath = repoRelative.slice(prefix.length);
    }

    if (!targetPath) continue;
    if (entries.length >= MAX_ZIP_ENTRIES) {
      throw new Error(`Extracted output exceeds ${MAX_ZIP_ENTRIES} files limit.`);
    }

    const zipObj = archive.files[rawName];
    if (!zipObj) continue;

    const internal = (
      zipObj as JSZip.JSZipObject & {
        _data?: { uncompressedSize?: number; compressedSize?: number };
      }
    )._data;
    if (typeof internal?.uncompressedSize === 'number') {
      if (internal.uncompressedSize > MAX_FILE_SIZE_BYTES) {
        throw new Error(`Repository entry "${targetPath}" exceeds the 25 MB per-file limit.`);
      }
      if (
        typeof internal.compressedSize === 'number' &&
        internal.compressedSize > 0 &&
        internal.uncompressedSize > 2 * 1024 * 1024 &&
        internal.uncompressedSize / internal.compressedSize > MAX_ZIP_COMPRESSION_RATIO
      ) {
        throw new Error(`Repository entry "${targetPath}" failed archive safety ratio checks.`);
      }
    }

    const buffer = await zipObj.async('nodebuffer');
    totalUncompressed += buffer.byteLength;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error('Extracted repository size exceeds 100 MB safety limit.');
    }

    const validation = validateProjectFile(targetPath, buffer.byteLength);
    if (!validation.ok) {
      rejected.push({ path: targetPath, reason: validation.reason });
      continue;
    }

    entries.push({ file: validation.file, buffer });
  }

  const hasRootIndex = entries.some((e) => e.file.path.toLowerCase() === 'index.html');
  if (entries.length > 0 && !hasRootIndex) {
    throw new Error(
      `Imported folder "${outputDir || '/'}" does not contain an index.html entry file. Set the Build Output Folder to where index.html is located (e.g. dist, out, build).`,
    );
  }

  return { entries, rejected };
}
