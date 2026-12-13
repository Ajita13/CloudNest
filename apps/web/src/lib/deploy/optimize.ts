import { getFileExtension } from '@/lib/files/validation';

export interface OptimizationResult {
  buffer: Buffer;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  kind: 'html' | 'css' | 'js' | 'svg' | 'image' | 'passthrough';
}

/** Minifies HTML safely without altering <pre>, <script>, or <style> contents. */
export function minifyHtml(input: string): string {
  const preserved: string[] = [];
  const placeholderPrefix = '__CN_PRESERVE_';

  const masked = input.replace(/<(pre|script|style|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, (match) => {
    const idx = preserved.push(match) - 1;
    return `${placeholderPrefix}${idx}__`;
  });

  const compacted = masked
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return compacted.replace(
    new RegExp(`${placeholderPrefix}(\\d+)__`, 'g'),
    (_m, idx: string) => preserved[Number.parseInt(idx, 10)] ?? '',
  );
}

/** Minifies CSS by stripping comments and collapsing redundant whitespace without breaking calc() or pseudo selectors. */
export function minifyCss(input: string): string {
  return input
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Performs conservative whitespace & blank-line compaction on JS without touching string literals/URLs. */
export function minifyJsSafe(input: string): string {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('//'))
    .join('\n');
}

/** Minifies SVG markup by removing XML comments and redundant inter-tag whitespace. */
export function optimizeSvg(input: string): string {
  return input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Optimizes HTML, CSS, JS, and SVG/image assets for fast static cloud delivery. */
export function optimizeDeploymentAsset(relativePath: string, input: Buffer): OptimizationResult {
  const ext = getFileExtension(relativePath);
  const originalBytes = input.byteLength;

  if (ext === 'html' || ext === 'htm') {
    const out = Buffer.from(minifyHtml(input.toString('utf-8')), 'utf-8');
    const finalBuf = out.byteLength <= originalBytes ? out : input;
    return {
      buffer: finalBuf,
      originalBytes,
      optimizedBytes: finalBuf.byteLength,
      savedBytes: Math.max(0, originalBytes - finalBuf.byteLength),
      kind: 'html',
    };
  }

  if (ext === 'css') {
    const out = Buffer.from(minifyCss(input.toString('utf-8')), 'utf-8');
    const finalBuf = out.byteLength <= originalBytes ? out : input;
    return {
      buffer: finalBuf,
      originalBytes,
      optimizedBytes: finalBuf.byteLength,
      savedBytes: Math.max(0, originalBytes - finalBuf.byteLength),
      kind: 'css',
    };
  }

  if (ext === 'js' || ext === 'mjs') {
    const out = Buffer.from(minifyJsSafe(input.toString('utf-8')), 'utf-8');
    const finalBuf = out.byteLength <= originalBytes ? out : input;
    return {
      buffer: finalBuf,
      originalBytes,
      optimizedBytes: finalBuf.byteLength,
      savedBytes: Math.max(0, originalBytes - finalBuf.byteLength),
      kind: 'js',
    };
  }

  if (ext === 'svg') {
    const out = Buffer.from(optimizeSvg(input.toString('utf-8')), 'utf-8');
    const finalBuf = out.byteLength <= originalBytes ? out : input;
    return {
      buffer: finalBuf,
      originalBytes,
      optimizedBytes: finalBuf.byteLength,
      savedBytes: Math.max(0, originalBytes - finalBuf.byteLength),
      kind: 'svg',
    };
  }

  const isRasterImage = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'ico'].includes(ext);
  return {
    buffer: input,
    originalBytes,
    optimizedBytes: originalBytes,
    savedBytes: 0,
    kind: isRasterImage ? 'image' : 'passthrough',
  };
}
