# CloudNest — Full-Stack Static Hosting & Deployment Platform

**CloudNest** is a multi-tenant static web hosting and deployment platform built with **Next.js 14 (App Router)**, **Firebase Authentication / Cloud Firestore (plus optional Firebase Storage)**, **Zustand + Monaco Editor**, and server-side **Google Gemini AI workflows**.

Users can create projects from scratch or via an **AI Website Generator**, author multi-page sites in a **Visual Block Builder** + Monaco code workspace, upload static assets or validated `.zip` bundles (with pre-decompression zip-bomb protection), deploy immutable versioned snapshots (via Firebase Storage or automatic zero-Blaze-billing **Firestore Blob Store fallback**), collect & triage **visitor form leads with CSV export**, import GitHub repositories, verify custom domains against real DNS records, authenticate CI scripts with **scoped Personal API Keys**, monitor privacy-first analytics, and diagnose failed deployments using Gemini AI.

---

## Table of Contents

- [Aim, Problem & Solution](#aim-problem--solution)
- [Core Features](#core-features)
- [Detailed Guides & Architecture Diagrams](#detailed-guides--architecture-diagrams)
- [System Architecture](#system-architecture)
- [End-to-End Deployment Workflow](#end-to-end-deployment-workflow)
- [Tech Stack](#tech-stack)
- [API Reference](#api-reference)
- [Local Setup & Verification](#local-setup--verification)
- [Production Deployment Guide (Vercel + Firebase)](#production-deployment-guide-vercel--firebase)
- [Security Architecture & Known Limitations](#security-architecture--known-limitations)
- [Future Work](#future-work)
- [Demo Script](#demo-script)
- [Mentor Q&A Pack](#mentor-qa-pack)
- [Resume Bullets](#resume-bullets)

---

## Aim, Problem & Solution

- **Aim:** Build an end-to-end, security-hardened static site hosting platform demonstrating real authentication, server-enforced storage quotas, isolated site delivery, DNS verification, deployment versioning/rollback, and practical backend AI diagnostics.
- **Problem:** Student and developer hosting prototypes often rely on client-side state, insecure Firestore/Storage rules, mock upgrades, unvalidated ZIP uploads vulnerable to path traversal or zip bombs, and shared origins that expose SaaS cookies to user-uploaded scripts.
- **Solution:** CloudNest routes all project, file, deployment, domain, and AI mutations through authenticated Next.js Route Handlers backed by `httpOnly` Firebase session cookies, server-verified Firestore/Storage rules, AES-256-GCM secret encryption, pre-decompression ZIP/asset guardrails, origin separation between the dashboard (`NEXT_PUBLIC_APP_URL`) and user sites (`NEXT_PUBLIC_SITES_ORIGIN`), and strict plan enforcement (`Free`: 5 projects, 500 MB storage, 1 custom domain).

---

## Core Features

1. **Authentication & Account Security**
   - Email/Password registration (`/register`), sign-in (`/login`), `/login?mode=signup`, and Forgot Password reset emails.
   - Google OAuth sign-in and GitHub OAuth sign-in via Firebase Authentication popup flows (`httpOnly` `cloudnest_session` cookie minted by `/api/auth/session`).
   - Edge JWT session verification (`jose` + Firebase Google X.509 certificates) protecting `/dashboard/*`.
   - Password change with current-password re-authentication and full account cascade deletion (`sites/{slug}/`, `users/{uid}/projects/`, `env`, domains, and Firestore profile).
2. **Project & File Workspace (`/dashboard/projects`, `/dashboard/files`)**
   - Create, rename, search, duplicate (with quota + file copy + `builderState`), and delete projects with full Storage/Firestore cleanup.
   - Cross-project Global File Manager (`/dashboard/files`) supporting upload, search, filter, preview, download, and deletion.
   - Direct multipart uploads (`<= 4 MB` safe Vercel payload ceiling) plus direct-to-Firebase-Storage staging (`users/{ownerId}/staging/{projectId}/...`) for larger files (up to `25 MB` individual assets, `50 MB` `.zip` archives) followed by server-side validation.
   - Pre-decompression `.zip` guardrails: blocks path traversal (`..`, Windows drive letters, null bytes), dangerous executables (`.exe`, `.sh`, `.bat`, `.cmd`, `.ps1`, `.dll`, `.php`, `.phtml`, `.cgi`), compression ratios above `100:1`, oversized uncompressed totals (`> 100 MB`), and archives missing a root `index.html`.
3. **Deployments, Versioning & Rollback (`/dashboard/deployments`)**
   - Immutable versioned snapshots under `sites/{slug}/v{n}/` in Firebase Storage with real `queued -> building -> uploading -> live` / `failed` logs, QR code sharing, and one-click version rollback (`/api/deployments/[id]/rollback`).
   - Enforces `index.html` presence before going live and maintains accurate `live` + `ready` deployment counts.
4. **Templates, Visual Builder & GitHub Import**
   - Live template gallery with safe sandboxed iframe previews, `Clone as Draft`, and `One-Click Deploy` (`/api/templates/[id]/clone`).
   - Visual block builder + Monaco editor synced to project workspace files (`/api/projects/[id]/builder`).
   - GitHub OAuth repository import (`public_repo` read) with zip-bomb/extension/index.html checks and HMAC-SHA256 `push` webhook auto-deploys (`/api/webhooks/github`). Note: CloudNest hosts pre-built static HTML/CSS/JS output directories and does **not** run arbitrary shell builds (`npm run build`) on the server.
5. **Custom Domains & Privacy-Friendly Analytics**
   - Custom domain verification using Node `dns.promises` (`resolveCname` / `resolveTxt` / `resolve4`) against configurable `CUSTOM_DOMAIN_CNAME_TARGET` (default `cname.vercel-dns.com`) and `CUSTOM_DOMAIN_A_RECORD` (`76.76.21.21`), plus a real `3s` HTTPS probe (`https://<hostname>`) before marking `sslStatus: "active"` (otherwise `"pending"`).
   - Edge middleware custom hostname and wildcard `<slug>.<rootDomain>` rewriting to `/s/<slug>`.
   - Real visit analytics (`/api/track` + injected tracker beacon with daily rotating SHA-256 visitor hash) visualized with Recharts.
6. **Backend AI Workflows (Google Gemini)**
   - **AI Website Generator (`POST /api/ai/generate-site`):** Converts a project title and natural-language brief into a complete structured multi-section `BuilderDocument` (with interactive navigation, contact/reservation forms, lightbox galleries, and domain-specific deterministic fallbacks when `GEMINI_API_KEY` is absent).
   - **AI Deployment Assistant (`POST /api/deployments/[id]/assist`):** On failed deployments, verifies session + project ownership, redacts secrets/tokens/keys/local paths via `sanitizeLogTextForAi`, enforces per-user (`10/hr`) and IP (`15/hr`) rate limits, and calls Google Gemini (`gemini-2.5-flash-lite` by default via `GEMINI_MODEL`). Returns `503` cleanly if `GEMINI_API_KEY` is unconfigured.
7. **Public Form Submissions, Anti-Spam & Leads Inbox**
   - Deployed websites serve signed HMAC `cloudnest-form-token` sessions with `< 800ms` bot-speed detection, `_cn_hp_trap` autofill-resistant honeypot checks, URL/link-stuffing heuristics, and per-IP+slug rate limiting at `POST /api/forms/submit`.
   - Valid leads persist with `status: 'pending_review'` in Firestore and surface in the **Form Leads** project workspace tab (`/api/projects/[id]/submissions`) with search, status filters (`pending_review`, `reviewed`, `archived`), pagination, and RFC-4180 formula-safe CSV export.
8. **Zero-Blaze Storage Priority (MinIO S3 / GCS / Firestore Blob Store) & 8-State Async Worker**
   - Supports optional **MinIO S3-compatible object storage** (`S3BlobBucket` signed via AWS SigV4), GCS when provisioned, and automatic ₹0-budget **Firestore Blob Store fallback** (`projects/{id}/blobs`, `deployments/{id}/blobs`, enforcing `700 KB/file` and `4 MB/project` caps).
   - Background `@cloudnest/worker` + Firestore `build_jobs` queue executes an 8-state build pipeline (`QUEUED -> PROCESSING -> BUILDING -> VALIDATING -> DEPLOYING -> PUBLISHED / FAILED / CANCELLED`) with `idempotencyKey` deduplication, cancellation, worker crash lease reclamation, isolated temporary workspace validation, **Compare Versions** file diffs, and Nginx hosting (`http://localhost:8080/s/<slug>`).
   - General-purpose **AI Website Generator** supports 12 website categories (`portfolio`, `restaurant`, `ecommerce`, `education`, `healthcare`, `travel`, `business`, `saas`, `event`, `photography`, `personal`, `general`), multi-page compilation, interactive ecommerce demo bag enquiry, Full-Page Preview modal, and single-section AI rewriting.
   - Users can issue SHA-256 hashed `cn_live_*` Personal API Keys (`read`, `deploy`, `full` scopes) in Settings to authenticate programmatic `Authorization: Bearer` / `x-api-key` requests.

---

## Detailed Guides & Architecture Diagrams

- [Architecture Overview & Mermaid Diagrams](docs/architecture.md)
- [Deployment & 8-State Build Workflow](docs/deployment-workflow.md)
- [Security Architecture & Hardening](docs/security.md)
- [Automated Testing & Verification Scenarios](docs/testing.md)
- [HTTP API Reference](docs/api-documentation.md)
- [Local Setup (Direct pnpm & Docker Compose + MinIO)](docs/local-setup.md)

---

## Screenshots

| Landing & Marketing Showcase                       | Dashboard Workspace Overview                           | Live Deployed Site (`Saffron & Ember`)                       |
| -------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| ![CloudNest Landing](docs/screenshots/landing.png) | ![CloudNest Dashboard](docs/screenshots/dashboard.png) | ![Saffron & Ember Live Site](docs/screenshots/live-site.png) |

---

## System Architecture

```mermaid
flowchart LR
  User["User Browser"] -->|"Dashboard / APIs"| AppOrigin["App Origin (NEXT_PUBLIC_APP_URL)"]
  Visitor["Site Visitor"] -->|"/s/slug, Custom Domain, or Subdomain"| SitesOrigin["Sites Origin (NEXT_PUBLIC_SITES_ORIGIN)"]

  AppOrigin -->|"Edge Auth & CSRF Check"| Mw["Next.js Middleware"]
  SitesOrigin -->|"Blocks /dashboard, /login, /api/* except /api/track & /api/health"| Mw

  Mw -->|"Authenticated Mutations"| API["Next.js Route Handlers"]
  Mw -->|"Static Asset Delivery"| SiteRoute["/s/[slug]/[[...path]] Route"]

  API -->|"Session Verify & Storage Sign"| FBAdmin["Firebase Admin SDK"]
  API -->|"Encrypted Secrets (AES-256-GCM)"| Firestore["Cloud Firestore"]
  API -->|"Validated Files & Snapshots"| Storage["Firebase Storage"]
  SiteRoute -->|"Serve HTML/Assets + Security Headers"| Storage

  User -->|"Files > 4 MB"| Storage
  API -->|"DNS / TLS Check"| DNS["dns.promises + HTTPS Probe"]
  API -->|"Failed Log Diagnosis"| Gemini["Google Gemini REST API"]
  Visitor -->|"Pageview Beacon (/api/track)"| API
```

---

## End-to-End Deployment Workflow

```mermaid
flowchart TD
  Start["1. Auth: /login or /register (Email, Google, GitHub)"] --> Session["POST /api/auth/session -> httpOnly cloudnest_session cookie"]
  Session --> Source{"2. Choose Site Source"}
  Source -->|"Template"| Clone["One-Click Clone (/api/templates/[id]/clone)"]
  Source -->|"ZIP / Files <= 3.75 MB"| Direct["Multipart Upload -> Server Extract & Validate"]
  Source -->|"ZIP / Files > 3.75 MB (up to 50 MB)"| Staged["Direct Upload to Storage staging/ -> POST upload ingest"]
  Source -->|"GitHub Repo"| GH["OAuth Archive Download + Safe Extract"]
  Clone --> Workspace["3. Workspace Ready in Storage + Firestore"]
  Direct --> Workspace
  Staged --> Workspace
  GH --> Workspace
  Workspace --> Deploy["4. POST /api/deploy (Requires root index.html)"]
  Deploy -->|"Success"| Live["Snapshot at sites/slug/vN -> Live URL + QR Code"]
  Deploy -->|"Failed"| Assist["5. AI Deployment Assistant -> Redacted Logs -> Gemini Fix Tips"]
```

---

## Tech Stack

| Layer                  | Technologies                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Framework & UI**     | Next.js `14.2.x` (App Router), React `18.3`, TypeScript, Tailwind CSS `3.4`, Radix UI, Framer Motion, Lucide Icons, Sonner       |
| **Editors & Charts**   | Monaco Editor (`@monaco-editor/react`), Recharts `2.15`, Zustand `5.0`, QRCode, Canvas Confetti                                  |
| **Backend & Database** | Next.js Route Handlers & Edge Middleware, `firebase` `11.1`, `firebase-admin` `13.0`, `jose` `5.9` (Edge JWT verify), Zod `3.24` |
| **Files & Security**   | `jszip` `3.10`, Node `crypto` (AES-256-GCM env/token encryption, SHA-256 visitor hashing, HMAC webhook verify), `dns.promises`   |
| **AI Integration**     | Google Gemini REST API (`gemini-2.5-flash-lite`, configurable via `GEMINI_MODEL`, server-only `GEMINI_API_KEY`)                  |
| **Testing & Tooling**  | Vitest `2.1`, Playwright `1.65`, ESLint, Prettier, Husky + lint-staged + commitlint                                              |

---

## API Reference

All mutation endpoints enforce CSRF origin verification (`verifyCsrfOrigin`), rate limiting, Zod validation, and `httpOnly` session authentication (except webhooks verifying `X-Hub-Signature-256` and `/api/track` / `/api/domains/resolve`).

| Group                   | Endpoints                                                                                                                                                                                                                              | Purpose                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Auth & Account**      | `POST/DELETE /api/auth/session`, `GET /api/auth/me`, `DELETE /api/account`, `GET/POST /api/settings/security`                                                                                                                          | Mint/clear `httpOnly` session cookie, Bearer API key auth fallback, revoke sessions, cascade delete account               |
| **Dashboard & Feed**    | `GET /api/dashboard/overview`, `GET /api/activity`, `GET/PATCH/DELETE /api/notifications`                                                                                                                                              | Live counters & feeds, audit trail, alert preferences and read/clear management                                           |
| **Projects**            | `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/[id]`, `POST /api/projects/[id]/duplicate`, `GET /api/projects/check-slug`                                                                                                   | CRUD projects, duplicate with quota & blob copy, slug availability                                                        |
| **Files & Staging**     | `GET /api/files`, `GET/POST /api/projects/[id]/files`, `POST /api/projects/[id]/files/upload`, `GET/PATCH/DELETE /api/projects/[id]/files/[fileId]`, `GET /api/projects/[id]/files/preview/[[...path]]`                                | Cross-project file listing, multipart + Storage/Firestore `.zip`/asset ingestion, Monaco save, rename/move, safe previews |
| **Builder, AI & Forms** | `PUT /api/projects/[id]/builder`, `POST /api/projects/[id]/builder/export`, `POST /api/ai/generate-site`, `POST /api/forms/submit`, `GET /api/projects/[id]/submissions`, `PATCH/DELETE /api/projects/[id]/submissions/[submissionId]` | Visual builder persistence/compile, AI site generator, signed anti-spam public form endpoint, owner lead triage + inbox   |
| **Environment Vars**    | `GET/POST /api/projects/[id]/env`, `GET/DELETE /api/projects/[id]/env/[varId]`                                                                                                                                                         | AES-256-GCM encrypted project secrets with masked listing & on-demand reveal                                              |
| **Deployments & AI**    | `GET /api/deployments`, `POST /api/deploy`, `GET/DELETE /api/deployments/[id]`, `POST /api/deployments/[id]/rollback`, `POST /api/deployments/[id]/assist`, `GET /s/[slug]/[[...path]]`                                                | Versioned snapshot deployment, rollback, sanitized Gemini failure diagnosis, live static site serving                     |
| **Templates**           | `GET /api/templates`, `POST /api/templates/[id]/clone`, `GET /api/templates/[id]/preview/[[...path]]`                                                                                                                                  | Built-in template listing, one-click deploy/clone, live preview                                                           |
| **GitHub**              | `GET /api/github/connect`, `GET /api/github/callback`, `GET /api/github/status`, `GET /api/github/repos`, `GET /api/github/branches`, `POST /api/github/import`, `POST /api/webhooks/github`                                           | OAuth repo access, static archive import, signed `push` webhook auto-deploy                                               |
| **Domains & Analytics** | `GET/POST /api/domains`, `PATCH/DELETE /api/domains/[domainId]`, `POST /api/domains/verify`, `GET /api/domains/resolve`, `GET /api/analytics`, `POST /api/track`                                                                       | DNS/TLS verification, primary toggle, Edge custom-host resolution, anonymized visit analytics                             |
| **Settings & Health**   | `PATCH /api/settings/profile`, `GET/POST /api/settings/api-keys`, `DELETE /api/settings/api-keys/[keyId]`, `GET /api/billing/usage`, `POST /api/billing/checkout`, `POST /api/billing/verify`, `GET /api/health`                       | User settings, scoped Personal API tokens (`cn_live_*`), quota & Stripe/Razorpay checkout/verify, readiness health check  |

---

## Local Setup & Verification

### 1. Prerequisites

- **Node.js 20+** and **pnpm 9+**
- A **Firebase project** with Authentication (Email/Password, Google, GitHub enabled), Cloud Firestore, Firebase Storage, and a downloaded Service Account JSON key.

### 2. Install & Configure Environment

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
```

Fill in `apps/web/.env.local` (never commit `.env.local`):

| Variable                           | Required   | Description                                                                                                                                              |
| ---------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`              | Yes        | Dashboard origin (`http://localhost:3000` locally)                                                                                                       |
| `NEXT_PUBLIC_ROOT_DOMAIN`          | Yes        | Root domain for wildcard subdomains (`cloudnest.app`)                                                                                                    |
| `NEXT_PUBLIC_SITES_ORIGIN`         | Prod / Opt | Dedicated origin solely for `/s/<slug>` user sites (e.g. `https://sites.yourdomain.com`)                                                                 |
| `CUSTOM_DOMAIN_CNAME_TARGET`       | Optional   | Expected CNAME target shown & verified for custom domains (default `cname.vercel-dns.com`)                                                               |
| `CUSTOM_DOMAIN_A_RECORD`           | Optional   | Expected apex A-record IP (default `76.76.21.21`)                                                                                                        |
| `NEXT_PUBLIC_FIREBASE_*`           | Yes        | Firebase Web SDK keys (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`)                                        |
| `FIREBASE_ADMIN_*`                 | Yes        | Service account credentials (`PROJECT_ID`, `CLIENT_EMAIL`, `PRIVATE_KEY` or `FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64`, optional `FIREBASE_STORAGE_BUCKET`) |
| `SESSION_COOKIE_*`                 | Optional   | `SESSION_COOKIE_NAME` (default `cloudnest_session`) and `SESSION_COOKIE_MAX_AGE_DAYS` (default `5`)                                                      |
| `ENV_ENCRYPTION_KEY`               | Yes (Prod) | Secret (`>= 16` chars, 64-char hex recommended) for AES-256-GCM env/OAuth encryption & form token signing                                                |
| `GEMINI_API_KEY`                   | Optional   | Google AI Studio free-tier API key for AI Website Generator & Deployment Assistant                                                                       |
| `GEMINI_MODEL`                     | Optional   | Gemini model ID (default: `gemini-2.5-flash-lite`)                                                                                                       |
| `GITHUB_TOKEN`                     | Optional   | Fallback GitHub PAT for public repository reads when OAuth is not used                                                                                   |
| `GITHUB_CLIENT_ID` / `SECRET`      | Optional   | GitHub OAuth App credentials for GitHub repository import                                                                                                |
| `GITHUB_WEBHOOK_SECRET`            | Optional   | HMAC secret for `/api/webhooks/github` push triggers                                                                                                     |
| `STRIPE_SECRET_KEY` / `RAZORPAY_*` | Optional   | Test-mode Stripe (`STRIPE_SECRET_KEY`) or Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) checkout credentials                                       |

### 3. Run Locally, Seed Demo Data & Verify

```bash
# Development server (http://localhost:3000)
pnpm --filter @cloudnest/web dev

# Seed realistic Firestore demo project + lead sample (works without Blaze Storage; pass --clean to remove)
pnpm --filter @cloudnest/web seed:demo

# Seed curated templates to Firestore/Storage when Firebase Storage bucket is enabled (run once)
pnpm --filter @cloudnest/web seed:templates

# Quality checks (run automatically in .github/workflows/ci.yml)
pnpm --filter @cloudnest/web lint
pnpm --filter @cloudnest/web typecheck
pnpm --filter @cloudnest/web test
pnpm --filter @cloudnest/web build
pnpm --filter @cloudnest/web test:e2e
```

**Live Demo Link:** Local demo verified at `http://localhost:3000` (example deployed site: `http://localhost:3000/s/saffron-ember-bistro`). Production Vercel deployment requires linking this repo to a Vercel project using [apps/web/vercel.json](apps/web/vercel.json) and your own Firebase + domain environment variables.

---

## Production Deployment Guide (Vercel + Firebase)

CloudNest is designed for **Option A**: **two Vercel domains pointing to the same Next.js project** (one for the CloudNest SaaS Dashboard & APIs, one exclusively for serving uploaded user sites) backed by Firebase.

### Step 1: Deploy Firebase Rules & Auth Providers

1. Install Firebase CLI if needed (`npm i -g firebase-tools`) and sign in (run from the **repository root**, where `firebase.json` resides):
   ```bash
   firebase login
   firebase use <your-firebase-project-id>
   firebase deploy --only firestore:rules,firestore:indexes
   # Include `,storage` above if Firebase Storage bucket is enabled on your project
   ```
2. In **Firebase Console -> Authentication -> Sign-in method**:
   - Ensure **Email/Password** and **Google** are enabled.
   - Under **Settings -> Authorized domains**, add both your app domain (e.g., `cloudnest.vercel.app`) and sites domain (if using Auth anywhere on custom domains — note `/login` is blocked on user-site domains).
   - Enable **GitHub** provider:
     1. Go to **GitHub -> Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
     2. Set **Homepage URL** to `https://<your-app-domain>`.
     3. Set **Authorization callback URL** to the Firebase callback shown in Firebase Console (`https://<your-project>.firebaseapp.com/__/auth/handler`).
     4. Copy Client ID + Client Secret into **Firebase Authentication -> GitHub**.
     5. If you also want **GitHub Repo Import**, add a second callback or separate OAuth App pointing to `https://<your-app-domain>/api/github/callback` and save its `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET` in Vercel environment variables.

### Step 2: Create a Free Gemini API Key

1. Open **Google AI Studio** (`https://aistudio.google.com/apikey`).
2. Click **Create API Key** for a free-tier Google Cloud project.
3. Add `GEMINI_API_KEY=<your-key>` and `GEMINI_MODEL=gemini-2.5-flash-lite` to **Vercel Environment Variables** (never prefix with `NEXT_PUBLIC_`).

### Step 3: Deploy to Vercel with Separated Origins

1. Import the repository into **Vercel** with Root Directory set to `apps/web` (or run `npx vercel` inside `apps/web`).
2. Configure **two domains** on that Vercel project:
   - **Dashboard Origin:** e.g. `https://app.yourdomain.com` (or `https://<project>.vercel.app`)
   - **Sites Origin:** e.g. `https://sites.yourdomain.com` (or a second domain/subdomain assigned in Vercel Domains)
3. Set Vercel Environment Variables:
   - `NEXT_PUBLIC_APP_URL=https://app.yourdomain.com`
   - `NEXT_PUBLIC_SITES_ORIGIN=https://sites.yourdomain.com`
   - `NEXT_PUBLIC_ROOT_DOMAIN=yourdomain.com`
   - `CUSTOM_DOMAIN_CNAME_TARGET=cname.vercel-dns.com`
   - `CUSTOM_DOMAIN_A_RECORD=76.76.21.21`
   - `ENV_ENCRYPTION_KEY=<output of: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">`
   - All `NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_ADMIN_*`, `GEMINI_API_KEY`, and optional `GITHUB_*` variables.
4. Set CORS on your **Firebase Storage bucket** (`gsutil cors set` or Google Cloud Console) so browser direct-to-Storage staging uploads succeed from `NEXT_PUBLIC_APP_URL`:
   ```json
   [
     {
       "origin": ["https://app.yourdomain.com", "http://localhost:3000"],
       "method": ["GET", "POST", "PUT", "HEAD"],
       "maxAgeSeconds": 3600,
       "responseHeader": ["Content-Type", "x-goog-resumable"]
     }
   ]
   ```

---

## Security Architecture & Known Limitations

- **Dashboard vs. Site Origin Isolation:** `src/middleware.ts` and `src/lib/security/origin-isolation.ts` block `/dashboard/*`, `/login`, `/register`, `/design-system`, and all private `/api/*` routes (returning `404`/`403`) whenever accessed via `NEXT_PUBLIC_SITES_ORIGIN`, `<slug>.<rootDomain>`, or custom domains. Analytics beacons cross cleanly to `${NEXT_PUBLIC_APP_URL}/api/track`.
- **Shared Sites-Origin Limitation (Explicit Disclosure):**
  > **Important Security Limitation:** User sites served under the same path-based sites origin (`https://sites.yourdomain.com/s/site-a` and `https://sites.yourdomain.com/s/site-b`) are isolated from the CloudNest dashboard origin (`app.yourdomain.com`), **but sites sharing one origin are NOT isolated from each other**. They share browser origin storage (`localStorage`, `IndexedDB`, service workers). Full tenant-to-tenant origin isolation requires attaching either a unique custom domain or a wildcard subdomain (`<slug>.yourdomain.com`) per project.
- **Static Builds Only:** GitHub import extracts static HTML/CSS/JS bundles (`root` / configured output folder) without running arbitrary shell commands (`npm build`) on Vercel serverless workers, preventing remote code execution (RCE) and timeout issues.
- **Rate Limits:** In-memory sliding-window rate limiter resets across cold serverless instances; global distributed rate limiting across multiple edge POPs requires Redis/Upstash in future scaling.

---

## Future Work

- Multi-region wildcard SSL automation using Vercel Domains API + per-tenant origin isolation by default.
- Sandboxed build runners (e.g., ephemeral Firecracker/Cloud Run jobs) to compile React, Vite, and Astro GitHub repositories safely.
- Distributed Redis-backed rate limiting (Upstash) and real Stripe webhook billing subscriptions.

---

## Demo Script

1. **Auth & Quota Foundation (`/login`, `/register`):** Open `/register`, show dark animated theme + Google/GitHub/Email/Password options, demonstrate `"Forgot password?"`, then sign in to reach `/dashboard`.
2. **Overview & Real Counters (`/dashboard`):** Point out live project/deployment counters, Free plan `5 projects / 500 MB` quota bar, and Recharts analytics.
3. **Upload Protection & Large Files (`/dashboard/projects` -> project Files tab or `/dashboard/files`):**
   - Upload a `.zip` missing `index.html` -> demonstrate crisp validation error rejection.
   - Upload a valid static `.zip` -> show live file tree, preview, and direct-to-Storage staged path message for larger archives.
4. **Live Deployment, Rollback & AI Assistant (`/dashboard/deployments/[id]`):**
   - Trigger **Deploy Live**, show real stage progression (`Queued -> Building -> Uploading -> Live`), live URL + QR code, and visit `/s/<slug>`.
   - Trigger or open a failed deployment (e.g., deleted `index.html` -> Deploy) and click **AI Deployment Assistant** -> show sanitized log explanation and actionable fix card.
   - Demonstrate one-click **Rollback** on an earlier version in Deployment History.
5. **Custom Domains & Templates (`/dashboard/domains`, `/dashboard/templates`):**
   - One-click deploy a built-in template.
   - Add a domain to display exact CNAME/TXT records and real DNS/SSL pending status (`Edge Pending` until DNS + HTTPS actually resolve).

---

## Mentor Q&A Pack

1. **Q: How do you prevent user-uploaded malicious HTML/JS from stealing other users' dashboard sessions?**
   - **A:** First, session auth uses `httpOnly`, `SameSite=Lax` cookies rather than readable `localStorage` tokens. Second, CloudNest supports separating the dashboard origin (`NEXT_PUBLIC_APP_URL`) from the site delivery origin (`NEXT_PUBLIC_SITES_ORIGIN`), and `middleware.ts` returns `404`/`403` for `/dashboard*`, `/login`, `/register`, and workspace `/api/*` routes on site/subdomain/custom-domain hosts. We also explicitly document that multiple `/s/<slug>` paths on one sites origin still share origin storage with each other unless each tenant uses a subdomain or custom domain.
2. **Q: How do you handle uploads larger than Vercel's 4.5 MB serverless body limit safely?**
   - **A:** `UploadDropzone` sends small batches (`<= 3.75 MB`) directly through the multipart API route, while files `> 3.75 MB` (up to `25 MB` assets or `50 MB` ZIPs) upload directly to owner-scoped Firebase Storage staging (`users/{uid}/staging/{projectId}/...`) governed by Storage Security Rules. The client then submits the staging object path to `/api/projects/[id]/files/upload`, where the server downloads, runs pre-decompression ZIP/extension/quota checks, copies valid files into workspace storage, and deletes the staged blob in `finally`.
3. **Q: How are `.zip` bombs and path traversal attacks blocked before crashing the Node server?**
   - **A:** `extractValidatedZipEntries` inspects every JSZip header's uncompressed metadata **before** calling `async('nodebuffer')`, rejecting single files over the cap, declared uncompressed totals over `100 MB`, or compression ratios exceeding `100:1`, while filtering traversal paths (`..`, null bytes, drive prefixes) and executable extensions early.
4. **Q: Why does the AI Deployment Assistant never leak environment secrets or API keys to Gemini?**
   - **A:** Before constructing the prompt in `src/lib/ai/gemini-deploy-assistant.ts`, `sanitizeLogTextForAi` strips PEM private keys, `AIza...` Google keys, `ghp_`/`github_pat_` tokens, `AKIA...` AWS keys, Stripe/Razorpay keys, Bearer tokens/JWTs, `KEY/SECRET/TOKEN/PASSWORD=...` pairs, and local filesystem user directories (`/Users/...`, `C:\Users\...`), verified by Vitest unit tests. Gemini is also invoked exclusively on the backend behind session, ownership, and sliding-window rate limits (`10/hr` per user).
5. **Q: Why don't you execute `npm run build` automatically for imported GitHub repositories?**
   - **A:** Executing arbitrary user `package.json` install/build scripts directly inside Next.js Vercel serverless functions creates severe remote code execution and secret-exfiltration risk alongside short serverless timeouts. CloudNest instead extracts verified static build directories securely and reserves container/Firecracker build runners for future sandboxed workers.

---

## Resume Bullets

- **Built and security-hardened a multi-tenant static hosting platform (Next.js 14, Firebase Auth/Firestore, TypeScript)** enforcing owner-scoped Firestore/Storage security rules, CSRF + Edge JWT guards, Personal API key Bearer scopes, origin separation between SaaS APIs and hosted sites, AES-256-GCM secret encryption, and automated project cleanup verified across `8` Vitest suites (`77` unit/integration tests) and GitHub Actions CI.
- **Engineered a resilient upload, Firestore Blob Store fallback, & versioned deployment pipeline** featuring pre-decompression zip-bomb (`>100:1` ratio) filtering, dual Storage/Firestore persistence (zero Blaze billing required), immutable deployment snapshots with rollback, DNS/HTTPS custom domain verification, CSV-exportable visit analytics, and signed anti-spam public form leads inbox.
- **Integrated server-side Google Gemini AI workflows (`gemini-2.5-flash-lite`)** powering both an end-to-end multi-section AI Website Generator and a redacted-log Deployment Assistant with per-user (`10/hr`) and IP (`15/hr`) sliding-window rate limiting.
