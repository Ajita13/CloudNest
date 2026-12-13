# Security Architecture & Hardening

CloudNest enforces multi-layered isolation, input/output validation, and least-privilege defaults across control plane, object storage, and hosted outputs.

## Core Security Controls

1. **Identity & Multi-Tenant Ownership**
   - `ownerId` is **always** derived server-side from verified Firebase session cookies (`httpOnly`, `SameSite=Lax`) or SHA-256 hashed scoped Personal API Keys (`read`, `deploy`, `full`). Client-supplied `ownerId` fields are ignored/overwritten.
   - Every project, file, deployment, rollback, cancellation, comparison, submission, and env route verifies `resource.ownerId === user.uid` (`403 Forbidden` otherwise).
   - Firestore Security Rules (`apps/web/firestore.rules`) lock `build_jobs`, `audit_logs`, and private user subcollections to server-only Admin SDK writes.

2. **Upload, ZIP & Build Sandbox Protections**
   - Path traversal (`..`, Windows drive letters, null bytes) is blocked across file uploads, ZIP extraction, S3 keys, and live static site resolution.
   - Executable and server-side extensions (`.php`, `.py`, `.sh`, `.exe`, `.bat`, `.ps1`, `.dll`, `.jsp`, `.asp`) are rejected pre-upload and pre-deploy.
   - Pre-decompression ZIP inspection rejects archives exceeding `100:1` compression ratios or `100 MB` uncompressed ceilings.
   - Docker worker service runs with `cap_drop: [ALL]`, `no-new-privileges:true`, memory/CPU limits (`512m` / `0.75` CPU), and constrained `/tmp` `tmpfs` (`noexec,nosuid`).

3. **Storage Race & Crash Recovery**
   - Immutable unique versioned object paths prevent silent pre-commit overwrites.
   - Deletion quiescence protocol (`deleting` status + active mutation leases + grace drain + prefix reconciliation) prevents late uploads from leaving orphans.
   - Worker crash recovery reclaims expired `build_jobs` leases (`reclaimStaleBuildJobs`) and dead-letters exhausted jobs cleanly.

4. **Origin Isolation, Headers & Anti-Spam**
   - Deployed websites serve under separate origins (`NEXT_PUBLIC_SITES_ORIGIN` / `:8080/s/<slug>`) with `X-Content-Type-Options: nosniff` and safe CSP/frame policies.
   - AI prompts/responses strictly sanitize/validate generated HTML/CSS/JS via Zod schemas before saving; Gemini failure diagnosis redacts tokens, keys, and local filesystem paths.
   - Form endpoint `/api/forms/submit` verifies signed HMAC tokens, minimum interaction latency, honeypot `_cn_hp_trap`, and rate limits.
