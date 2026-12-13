import { createHash, createHmac } from 'node:crypto';
import type { BlobBucket, BlobBucketFile } from '@/lib/firebase/blob-store';

export interface S3StorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  forcePathStyle?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function normalizeObjectKey(rawPath: string): string {
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.split('/').some((seg) => seg === '..')) {
    throw new Error(`Invalid S3 object key: "${rawPath}".`);
  }
  return cleaned;
}

function buildCanonicalPath(bucket: string, key?: string): string {
  const encodedBucket = encodeRfc3986(bucket);
  if (!key) {
    return `/${encodedBucket}`;
  }
  const encodedKey = key.split('/').map(encodeRfc3986).join('/');
  return `/${encodedBucket}/${encodedKey}`;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function makeS3StatusError(message: string, status: number): Error & { code: number } {
  const err = new Error(message) as Error & { code: number };
  err.code = status;
  return err;
}

/**
 * Pure-Node AWS Signature Version 4 client implementing BlobBucket for MinIO / S3.
 * Supports path-style requests (http://localhost:9000/<bucket>/<key>) with zero paid cloud deps.
 */
export class S3BlobBucket implements BlobBucket {
  readonly backendKind = 's3' as const;
  readonly name: string;
  private readonly baseUrl: URL;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: S3StorageConfig) {
    this.name = config.bucket;
    this.baseUrl = new URL(config.endpoint.replace(/\/+$/, ''));
    this.region = config.region || 'us-east-1';
    this.accessKeyId = config.accessKeyId;
    this.secretAccessKey = config.secretAccessKey;
    this.timeoutMs = config.timeoutMs ?? 8_000;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async signedRequest(params: {
    method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
    key?: string;
    query?: Record<string, string>;
    body?: Buffer;
    headers?: Record<string, string>;
  }): Promise<Response> {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payload = params.body ?? Buffer.alloc(0);
    const payloadHash = sha256Hex(payload);

    const canonicalUri = buildCanonicalPath(this.name, params.key);
    const queryEntries = Object.entries(params.query ?? {}).sort(([a], [b]) => a.localeCompare(b));
    const canonicalQuery = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const headerMap: Record<string, string> = {
      host: this.baseUrl.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    for (const [k, v] of Object.entries(params.headers ?? {})) {
      if (v !== undefined) {
        headerMap[k.toLowerCase()] = v.trim();
      }
    }

    const sortedHeaderKeys = Object.keys(headerMap).sort();
    const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headerMap[k]}\n`).join('');
    const signedHeaders = sortedHeaderKeys.join(';');

    const canonicalRequest = [
      params.method,
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const authorization =
      `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const requestHeaders = new Headers();
    for (const [k, v] of Object.entries(headerMap)) {
      if (k !== 'host') {
        requestHeaders.set(k, v);
      }
    }
    requestHeaders.set('Authorization', authorization);

    const url = `${this.baseUrl.origin}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      return await this.fetchImpl(url, {
        method: params.method,
        headers: requestHeaders,
        body: params.method === 'PUT' ? new Uint8Array(payload) : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async exists(): Promise<[boolean]> {
    try {
      const res = await this.signedRequest({ method: 'HEAD' });
      return [res.ok];
    } catch {
      return [false];
    }
  }

  file(rawPath: string): BlobBucketFile {
    const key = normalizeObjectKey(rawPath);

    return {
      save: async (data, options) => {
        const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf-8');
        const extraHeaders: Record<string, string> = {};
        if (options?.contentType) {
          extraHeaders['content-type'] = options.contentType;
        }
        const cacheControl = options?.metadata?.cacheControl;
        if (typeof cacheControl === 'string' && cacheControl.trim()) {
          extraHeaders['cache-control'] = cacheControl.trim();
        }
        const res = await this.signedRequest({
          method: 'PUT',
          key,
          body: buffer,
          headers: extraHeaders,
        });
        if (!res.ok) {
          throw makeS3StatusError(`S3 PUT failed for "${key}" (${res.status}).`, res.status);
        }
      },

      download: async () => {
        const res = await this.signedRequest({ method: 'GET', key });
        if (res.status === 404) {
          throw makeS3StatusError(`No such object: ${key}`, 404);
        }
        if (!res.ok) {
          throw makeS3StatusError(`S3 GET failed for "${key}" (${res.status}).`, res.status);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        return [buf];
      },

      exists: async () => {
        const res = await this.signedRequest({ method: 'HEAD', key });
        if (res.status === 404) {
          return [false];
        }
        if (!res.ok) {
          throw makeS3StatusError(`S3 HEAD failed for "${key}" (${res.status}).`, res.status);
        }
        return [true];
      },

      delete: async (options) => {
        const res = await this.signedRequest({ method: 'DELETE', key });
        if (res.status === 404 && options?.ignoreNotFound) {
          return;
        }
        if (!res.ok && res.status !== 204) {
          throw makeS3StatusError(`S3 DELETE failed for "${key}" (${res.status}).`, res.status);
        }
      },

      copy: async (destination) => {
        const rawDest =
          typeof destination === 'string'
            ? destination
            : typeof (destination as { name?: unknown })?.name === 'string'
              ? String((destination as { name: string }).name)
              : String(destination);
        const destKey = normalizeObjectKey(rawDest);
        const copySource = buildCanonicalPath(this.name, key);
        const res = await this.signedRequest({
          method: 'PUT',
          key: destKey,
          headers: { 'x-amz-copy-source': copySource },
        });
        if (!res.ok) {
          throw makeS3StatusError(
            `S3 COPY failed for "${key}" -> "${destKey}" (${res.status}).`,
            res.status,
          );
        }
      },
    };
  }

  async deleteFiles(query: { prefix?: string }): Promise<{ deletedCount: number }> {
    const prefix = query.prefix ? normalizeObjectKey(query.prefix) : '';
    let continuationToken: string | undefined;
    let deletedCount = 0;

    do {
      const params: Record<string, string> = {
        'list-type': '2',
        'max-keys': '500',
      };
      if (prefix) {
        params.prefix = prefix;
      }
      if (continuationToken) {
        params['continuation-token'] = continuationToken;
      }

      const res = await this.signedRequest({ method: 'GET', query: params });
      if (res.status === 404) {
        return { deletedCount };
      }
      if (!res.ok) {
        throw makeS3StatusError(`S3 list failed (${res.status}).`, res.status);
      }

      const xml = await res.text();
      const keyMatches = Array.from(xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g));
      const keys = keyMatches.map((m) => decodeXmlEntities(m[1] ?? '').trim()).filter(Boolean);

      const BATCH = 20;
      for (let i = 0; i < keys.length; i += BATCH) {
        const chunk = keys.slice(i, i + BATCH);
        await Promise.all(chunk.map((k) => this.file(k).delete({ ignoreNotFound: true })));
        deletedCount += chunk.length;
      }

      const truncatedMatch = xml.match(/<IsTruncated>(true|false)<\/IsTruncated>/i);
      const tokenMatch = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/);
      if (truncatedMatch?.[1]?.toLowerCase() === 'true' && tokenMatch?.[1]) {
        continuationToken = decodeXmlEntities(tokenMatch[1]);
      } else {
        continuationToken = undefined;
      }
    } while (continuationToken);

    return { deletedCount };
  }
}

export function createS3BucketFromConfig(config: {
  S3_ENDPOINT?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  S3_REGION?: string;
}): S3BlobBucket | null {
  if (
    !config.S3_ENDPOINT ||
    !config.S3_BUCKET ||
    !config.S3_ACCESS_KEY_ID ||
    !config.S3_SECRET_ACCESS_KEY
  ) {
    return null;
  }

  return new S3BlobBucket({
    endpoint: config.S3_ENDPOINT,
    bucket: config.S3_BUCKET,
    accessKeyId: config.S3_ACCESS_KEY_ID,
    secretAccessKey: config.S3_SECRET_ACCESS_KEY,
    region: config.S3_REGION || 'us-east-1',
    forcePathStyle: true,
  });
}
