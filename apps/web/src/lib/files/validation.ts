export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB per file
export const MAX_DIRECT_MULTIPART_BYTES = 4 * 1024 * 1024; // 4 MB Vercel serverless direct request ceiling
export const MAX_ZIP_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB zip archive
export const MAX_ZIP_ENTRIES = 300;
export const MAX_ZIP_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB anti-zip-bomb limit
export const MAX_ZIP_COMPRESSION_RATIO = 100;

const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'com',
  'msi',
  'scr',
  'vbs',
  'vbe',
  'ps1',
  'psm1',
  'sh',
  'bash',
  'zsh',
  'php',
  'phtml',
  'asp',
  'aspx',
  'jsp',
  'cgi',
  'pl',
  'py',
  'rb',
  'jar',
  'war',
  'elf',
  'bin',
  'app',
  'dmg',
  'iso',
  'deb',
  'rpm',
  'sys',
  'drv',
  'pem',
  'key',
  'pfx',
  'p12',
]);

const BLOCKED_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.htaccess',
  '.htpasswd',
  'id_rsa',
  'id_ed25519',
]);

const MIME_BY_EXT: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  scss: 'text/x-scss; charset=utf-8',
  js: 'application/javascript; charset=utf-8',
  mjs: 'application/javascript; charset=utf-8',
  cjs: 'application/javascript; charset=utf-8',
  jsx: 'text/jsx; charset=utf-8',
  ts: 'text/typescript; charset=utf-8',
  tsx: 'text/tsx; charset=utf-8',
  json: 'application/json; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  svg: 'image/svg+xml',
  md: 'text/markdown; charset=utf-8',
  mdx: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  yaml: 'application/yaml; charset=utf-8',
  yml: 'application/yaml; charset=utf-8',
  toml: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  webmanifest: 'application/manifest+json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
};

const TEXT_EXTENSIONS = new Set([
  'html',
  'htm',
  'css',
  'scss',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'json',
  'xml',
  'svg',
  'md',
  'mdx',
  'txt',
  'yaml',
  'yml',
  'toml',
  'csv',
  'webmanifest',
  'map',
]);

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'avif',
  'ico',
  'bmp',
  'svg',
]);

/** Normalizes and validates a relative path inside a project workspace, blocking traversal & system files. */
export function normalizeRelativeFilePath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes('\0')) return null;

  const unified = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!unified || /^[a-zA-Z]:/.test(unified)) return null;

  const segments = unified.split('/').filter((seg) => seg.length > 0);
  if (segments.length === 0) return null;

  for (const seg of segments) {
    if (seg === '.' || seg === '..') return null;
    if (seg === '.git' || seg === '__MACOSX' || seg === '.DS_Store') return null;
  }

  return segments.join('/');
}

export function getFileExtension(path: string): string {
  const base = path.split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

export interface ValidatedFileInfo {
  path: string;
  extension: string;
  contentType: string;
  isText: boolean;
  isImage: boolean;
}

/** Validates file name, extension safety, allowed types, and size limit. */
export function validateProjectFile(
  rawPath: string,
  sizeBytes: number,
): { ok: true; file: ValidatedFileInfo } | { ok: false; reason: string } {
  const normalized = normalizeRelativeFilePath(rawPath);
  if (!normalized) {
    return { ok: false, reason: `Invalid or unsafe file path "${rawPath}".` };
  }

  const baseName = (normalized.split('/').pop() ?? '').toLowerCase();
  if (BLOCKED_BASENAMES.has(baseName)) {
    return { ok: false, reason: `Security policy blocks "${baseName}".` };
  }

  const ext = getFileExtension(normalized);
  if (!ext) {
    return { ok: false, reason: `File "${normalized}" must have an allowed extension.` };
  }

  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `Executable/script extension ".${ext}" is blocked.` };
  }

  const contentType = MIME_BY_EXT[ext];
  if (!contentType) {
    return { ok: false, reason: `File type ".${ext}" is not supported for static hosting.` };
  }

  if (sizeBytes < 0 || sizeBytes > MAX_FILE_SIZE_BYTES) {
    return { ok: false, reason: `File "${normalized}" exceeds the 25 MB per-file limit.` };
  }

  return {
    ok: true,
    file: {
      path: normalized,
      extension: ext,
      contentType,
      isText: TEXT_EXTENSIONS.has(ext),
      isImage: IMAGE_EXTENSIONS.has(ext),
    },
  };
}

export function isTextFilePath(path: string): boolean {
  return TEXT_EXTENSIONS.has(getFileExtension(path));
}

export function isImageFilePath(path: string): boolean {
  return IMAGE_EXTENSIONS.has(getFileExtension(path));
}

export function getMonacoLanguage(path: string): string {
  const ext = getFileExtension(path);
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
    case 'scss':
      return 'css';
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return 'javascript';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'json':
    case 'webmanifest':
    case 'map':
      return 'json';
    case 'md':
    case 'mdx':
      return 'markdown';
    case 'xml':
    case 'svg':
      return 'xml';
    case 'yaml':
    case 'yml':
      return 'yaml';
    default:
      return 'plaintext';
  }
}
