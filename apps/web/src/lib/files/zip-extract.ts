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

export interface ExtractedZipEntry {
  file: ValidatedFileInfo;
  buffer: Buffer;
}

export interface RejectedZipEntry {
  path: string;
  reason: string;
}

export interface ExtractZipOptions {
  /** Rejects ZIP archives that do not contain a root `index.html` after stripping a single wrapper folder. */
  requireIndexHtml?: boolean;
}

interface JsZipInternalData {
  uncompressedSize?: number;
  compressedSize?: number;
}

/** Strips a single common wrapper directory (e.g., `dist/index.html` -> `index.html`) when all entries share it. */
function stripCommonTopFolder(paths: string[]): string[] {
  if (paths.length === 0) return paths;
  const firstSegments = paths.map((p) => p.split('/')[0]);
  const candidate = firstSegments[0];
  if (!candidate) return paths;

  const allShareWrapper = paths.every((p) => p.includes('/') && p.startsWith(`${candidate}/`));
  if (!allShareWrapper) return paths;

  return paths.map((p) => p.slice(candidate.length + 1));
}

/** Safely extracts and validates static site files from a ZIP buffer with pre-decompression anti-zip-bomb guards. */
export async function extractValidatedZipEntries(
  zipBuffer: Buffer,
  options: ExtractZipOptions = {},
): Promise<{
  entries: ExtractedZipEntry[];
  rejected: RejectedZipEntry[];
}> {
  if (zipBuffer.byteLength > MAX_ZIP_SIZE_BYTES) {
    throw new Error('ZIP archive exceeds the 50 MB upload limit.');
  }

  const archive = await JSZip.loadAsync(zipBuffer);
  const rawFileNames = Object.keys(archive.files).filter((name) => {
    const entry = archive.files[name];
    if (!entry || entry.dir) return false;
    if (name.startsWith('__MACOSX/') || name.endsWith('/.DS_Store') || name === '.DS_Store') {
      return false;
    }
    return true;
  });

  if (rawFileNames.length > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP archive contains more than ${MAX_ZIP_ENTRIES} files.`);
  }

  // Pre-decompression metadata checks block zip bombs BEFORE inflating buffers into memory.
  let declaredTotalUncompressed = 0;
  for (const name of rawFileNames) {
    const zipObj = archive.files[name] as
      (JSZip.JSZipObject & { _data?: JsZipInternalData }) | undefined;
    const declaredSize = zipObj?._data?.uncompressedSize;
    const compressedSize = zipObj?._data?.compressedSize;

    if (typeof declaredSize === 'number' && declaredSize >= 0) {
      if (declaredSize > MAX_FILE_SIZE_BYTES) {
        throw new Error(
          `ZIP entry "${name}" exceeds the 25 MB per-file limit before decompression.`,
        );
      }
      if (
        typeof compressedSize === 'number' &&
        compressedSize > 0 &&
        declaredSize > 2 * 1024 * 1024 &&
        declaredSize / compressedSize > MAX_ZIP_COMPRESSION_RATIO
      ) {
        throw new Error(
          `ZIP entry "${name}" triggers anti-zip-bomb ratio protection (> ${MAX_ZIP_COMPRESSION_RATIO}:1).`,
        );
      }
      declaredTotalUncompressed += declaredSize;
      if (declaredTotalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
        throw new Error('Declared extracted ZIP size exceeds the 100 MB safety limit.');
      }
    }
  }

  const normalizedNames = stripCommonTopFolder(
    rawFileNames.map((n) => n.replace(/\\/g, '/').replace(/^\/+/, '')),
  );

  const entries: ExtractedZipEntry[] = [];
  const rejected: RejectedZipEntry[] = [];
  let totalUncompressed = 0;

  for (let i = 0; i < rawFileNames.length; i += 1) {
    const originalName = rawFileNames[i]!;
    const targetPath = normalizedNames[i] ?? originalName;
    const zipObj = archive.files[originalName];
    if (!zipObj) continue;

    // Pre-screen path & extension before inflating the compressed entry.
    const preCheck = validateProjectFile(targetPath, 0);
    if (!preCheck.ok) {
      rejected.push({ path: targetPath, reason: preCheck.reason });
      continue;
    }

    const buffer = await zipObj.async('nodebuffer');
    totalUncompressed += buffer.byteLength;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error('Extracted ZIP size exceeds the 100 MB safety limit.');
    }

    const validation = validateProjectFile(targetPath, buffer.byteLength);
    if (!validation.ok) {
      rejected.push({ path: targetPath, reason: validation.reason });
      continue;
    }

    entries.push({ file: validation.file, buffer });
  }

  if (options.requireIndexHtml) {
    const hasRootIndex = entries.some((entry) => entry.file.path.toLowerCase() === 'index.html');
    if (!hasRootIndex) {
      throw new Error(
        'ZIP archive must include a root index.html file (e.g. index.html or dist/index.html).',
      );
    }
  }

  return { entries, rejected };
}
