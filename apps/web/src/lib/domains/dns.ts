import { resolve4, resolveCname, resolveTxt } from 'node:dns/promises';

const HOSTNAME_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Normalizes user domain input (`https://WWW.Example.com/path` -> `www.example.com`) and validates it. */
export function normalizeCustomDomain(
  raw: string,
  rootDomain = 'cloudnest.app',
): { ok: true; hostname: string } | { ok: false; reason: string } {
  let cleaned = raw.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.split('/')[0] ?? '';
  cleaned = cleaned.split(':')[0] ?? '';
  cleaned = cleaned.replace(/\.+$/, '');

  if (!cleaned || cleaned.length > 253 || !HOSTNAME_REGEX.test(cleaned)) {
    return { ok: false, reason: 'Enter a valid domain such as app.example.com or example.com.' };
  }

  const normalizedRoot = rootDomain.toLowerCase();
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.localhost') ||
    cleaned === normalizedRoot ||
    cleaned.endsWith(`.${normalizedRoot}`)
  ) {
    return {
      ok: false,
      reason: `Cannot add "${cleaned}" as a custom domain. Use a domain you own outside ${normalizedRoot}.`,
    };
  }

  return { ok: true, hostname: cleaned };
}

export function isApexDomain(hostname: string): boolean {
  return hostname.split('.').length === 2;
}

export interface DnsRecordInstruction {
  recordType: 'TXT' | 'CNAME' | 'A';
  name: string;
  value: string;
  purpose: string;
}

export function buildDnsInstructions(
  hostname: string,
  verificationToken: string,
  dnsTarget: string,
  apexIp = '76.76.21.21',
): DnsRecordInstruction[] {
  const apex = isApexDomain(hostname);
  const subLabel = apex ? '@' : (hostname.split('.')[0] ?? '@');

  return [
    {
      recordType: 'TXT',
      name: `_cloudnest-verify.${hostname}`,
      value: verificationToken,
      purpose: 'Domain ownership verification',
    },
    apex
      ? {
          recordType: 'A',
          name: '@',
          value: apexIp,
          purpose: `Apex A record (or ALIAS/ANAME to ${dnsTarget})`,
        }
      : {
          recordType: 'CNAME',
          name: subLabel,
          value: dnsTarget,
          purpose: 'Subdomain edge traffic routing',
        },
  ];
}

export interface DnsVerificationResult {
  txtVerified: boolean;
  routingVerified: boolean;
  verificationStatus: 'verified' | 'pending' | 'failed';
  sslStatus: 'active' | 'pending';
  details: string[];
}

/** Performs live DNS TXT + CNAME/A lookups to verify custom domain ownership & routing. */
export async function verifyDomainDnsRecords(
  hostname: string,
  verificationToken: string,
  dnsTarget: string,
): Promise<DnsVerificationResult> {
  const details: string[] = [];
  let txtVerified = false;
  let routingVerified = false;

  // 1. Check TXT verification on _cloudnest-verify.<hostname> and <hostname>
  for (const txtHost of [`_cloudnest-verify.${hostname}`, hostname]) {
    try {
      const records = await resolveTxt(txtHost);
      const flattened = records.map((chunks) => chunks.join(''));
      if (flattened.some((val) => val.includes(verificationToken))) {
        txtVerified = true;
        details.push(`TXT verification token matched on ${txtHost}.`);
        break;
      }
    } catch {
      // Ignore NXDOMAIN / ENODATA for individual candidate host
    }
  }

  if (!txtVerified) {
    details.push(`TXT record "_cloudnest-verify.${hostname}" not found or token mismatch.`);
  }

  // 2. Check CNAME or A routing record
  try {
    const cnames = await resolveCname(hostname);
    if (
      cnames.some(
        (c) => c.toLowerCase().replace(/\.$/, '') === dnsTarget.toLowerCase().replace(/\.$/, ''),
      )
    ) {
      routingVerified = true;
      details.push(`CNAME points to ${dnsTarget}.`);
    } else if (cnames.length > 0) {
      details.push(`CNAME currently points to ${cnames[0]} (expected ${dnsTarget}).`);
    }
  } catch {
    // Try A record lookup if no CNAME (e.g. apex domain)
    try {
      const aRecords = await resolve4(hostname);
      if (aRecords.length > 0) {
        routingVerified = true;
        details.push(`A record resolves to ${aRecords.join(', ')}.`);
      }
    } catch {
      details.push(`No CNAME or A routing record resolved yet for ${hostname}.`);
    }
  }

  if (txtVerified && routingVerified) {
    let sslActive = false;
    try {
      const tlsProbe = await fetch(`https://${hostname}`, {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(3000),
      });
      if (tlsProbe.status < 500) {
        sslActive = true;
        details.push(
          `HTTPS TLS handshake succeeded on https://${hostname} (HTTP ${tlsProbe.status}).`,
        );
      } else {
        details.push(
          `DNS verified, but https://${hostname} returned HTTP ${tlsProbe.status}. Check edge SSL provisioning.`,
        );
      }
    } catch {
      details.push(
        `DNS verified. HTTPS TLS handshake to https://${hostname} is not active yet — bind the domain in your hosting edge (e.g. Vercel Domains) to issue a TLS certificate.`,
      );
    }

    return {
      txtVerified,
      routingVerified,
      verificationStatus: 'verified',
      sslStatus: sslActive ? 'active' : 'pending',
      details,
    };
  }

  return {
    txtVerified,
    routingVerified,
    verificationStatus: txtVerified ? 'pending' : 'failed',
    sslStatus: 'pending',
    details,
  };
}
