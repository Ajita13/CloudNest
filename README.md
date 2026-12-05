# CloudNest — Personal Cloud Website Builder & Edge Deployment Platform

CloudNest is a full-stack website builder, cloud file workspace, and instant deployment platform powered by **Next.js 14 (App Router)**, **Firebase (Auth, Firestore, Storage)**, **Monaco Editor**, **Recharts**, and **Tailwind CSS**.

Create sites visually with a drag-and-drop builder, pick from 12+ starter templates, import repositories directly from GitHub with auto-deploy webhooks, upload static ZIP bundles, connect custom domains with DNS verification, and monitor cookie-free analytics.

---

## Core Features

- **Authentication & Sessions**: Google Sign-In popup + email/password fallback via Firebase Auth, synced into `httpOnly` session cookies verified on every `/dashboard/*` request in Edge Middleware (`jose`) and Node APIs (`firebase-admin`).
- **Projects & Creation Wizard**: 3-step creation flow (Templates, Blank, ZIP Upload, GitHub Import), unique slug reservation in Firestore (`slugs/{slug}`), grid/list views, search, status filtering, duplicate, and type-to-confirm deletion.
- **File Manager & Monaco Code Editor**: Drag-and-drop multi-file & folder uploads, automatic server-side ZIP extraction with security filtering, interactive file tree, tabbed Monaco editor (`Ctrl/Cmd+S` save), sandboxed split live preview, and plan storage quota enforcement (**Free 500 MB**, **Pro 10 GB**, **Team 50 GB**).
- **Visual Website Builder**: Webflow/Framer-style workspace with 12 responsive section blocks (`Navbar`, `Hero`, `Features`, `Pricing`, `Gallery`, `Testimonials`, `Contact Form`, `Footer`, `Text`, `Image`, `Button`, `Section`), desktop/tablet/mobile viewport switcher, inline editing, undo/redo, multi-page SEO metadata, and clean HTML/CSS compiler export.
- **Templates Gallery**: 12+ responsive templates (Portfolio, Landing Page, Blog, Restaurant, Agency, E-commerce, Resume, Startup, Photography, Docs, etc.) with device preview modal and one-click cloning.
- **Deployment Engine**: Immutable versioned snapshots (`sites/{slug}/v{n}/`), HTML/CSS/JS optimization, live Firestore build terminal logs, confetti + QR share launch modal, one-click rollbacks, AES-256-GCM encrypted project environment variables, and custom 404 edge handling at `/s/<slug>` and `<slug>.localhost`.
- **GitHub Integration & Webhooks**: GitHub OAuth connection, repository & branch selector, root build folder archive extraction, and HMAC-SHA256 verified auto-deploy on push (`/api/webhooks/github`).
- **Custom Domains**: Per-project custom domain binding with copyable `TXT`/`CNAME`/`A` DNS setup guides, live `node:dns` verification, SSL status badges, primary domain selection, and Edge hostname resolution.
- **Privacy-First Analytics**: Auto-injected cookie-free `sendBeacon` tracker (`/api/track`) with daily salted SHA-256 visitor hashing, Recharts area/bar/pie dashboards, `24h` / `7d` / `30d` filters, countries/browsers/devices/referrers, and live 5-minute visitor counts.
- **Settings, Billing & Onboarding**: Tabbed `/dashboard/settings` (`Profile`, `Appearance` with custom accent colors, `Security` + session revocation + audit `Activity Log` + `DELETE` confirmation, `API Keys`, `Notifications` preferences + live header `Notification Center`, and `Billing` with Free/Pro/Team usage meters & Razorpay/Stripe test-mode checkout), plus a 3-step Onboarding Tour.

---

## Screenshots & Key Routes

| Surface                | Route                                  | Highlights                                                                                                            |
| ---------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Landing & Showcase** | `/`                                    | Midnight Navy & glassmorphic hero, bento features, interactive preview, pricing & FAQ                                 |
| **Authentication**     | `/login`                               | Split layout with Google popup sign-in & email/password secondary auth                                                |
| **Dashboard Overview** | `/dashboard`                           | KPI cards, storage ring, Recharts usage graph, quick actions, `Cmd+K` palette, 3-step Onboarding Tour                 |
| **Visual Builder**     | `/dashboard/projects/[id]?tab=builder` | Drag-and-drop 12-block canvas, inspector, multi-page manager, HTML/CSS export                                         |
| **Files & IDE**        | `/dashboard/projects/[id]?tab=files`   | Tree explorer, ZIP extractor, Monaco editor (`Ctrl+S`), CSP-isolated preview iframe                                   |
| **Live Deployment**    | `/dashboard/deployments/[id]`          | Animated build stages, real-time Firestore logs, rollback controls, QR share modal                                    |
| **Analytics**          | `/dashboard/analytics`                 | Gradient Recharts Area/Bar/Pie views, live visitor pulse, top paths & referrers                                       |
| **Settings & Billing** | `/dashboard/settings`                  | Profile, Theme/Accent swatches, Security & Activity Log, API Keys, Notification Center, Razorpay/Stripe test checkout |

---

## Architecture Diagram

```mermaid
flowchart LR
  User["Creator Browser"] -->|"HTTPS / Cookies"| Edge["Next.js Edge Middleware\n(Auth JWT + CSRF + Rate Limit + Host Rewrite)"]
  Edge -->|"/dashboard/*"| App["Next.js App Router UI\n(Builder, Monaco, Recharts, Settings)"]
  Edge -->|"/s/slug & Custom Domains"| Serve["Site Serving Route\n(CSP Isolation + Cookie-Free Beacon)"]
  Edge -->|"/api/*"| API["Node.js Route Handlers\n(Zod Validation + firebase-admin)"]
  API --> Firestore[("Cloud Firestore\nusers, projects, deployments,\ndomains, analytics, api_keys,\nnotifications, activity_logs")]
  API --> Storage[("Firebase Storage\nusers/{uid}/projects/*\nsites/{slug}/v{n}/*")]
  GitHub["GitHub OAuth & Push Webhooks"] -->|"HMAC-SHA256"| API
  Visitors["End-User Visitors"] -->|"GET /s/slug"| Serve
  Visitors -->|"POST /api/track (no cookies)"| API
```

---

## Security & Performance Hardening

- **Firestore & Storage Rules** ([`apps/web/firestore.rules`](apps/web/firestore.rules), [`apps/web/storage.rules`](apps/web/storage.rules)): Enforces strict owner scoping, prevents client spoofing of `plan`, `storageUsed`, `limits`, or `ownerId`, locks server-only collections (`api_keys`, `github_connections`, `projectEnvVars`), and blocks executable extensions (`.exe`, `.sh`, `.bat`, `.ps1`, `.php`, etc.) with per-object size caps.
- **API Rate Limiting** ([`rate-limit.ts`](apps/web/src/lib/security/rate-limit.ts)): Per-IP sliding-window quotas with `X-RateLimit-*` and `429 Retry-After` headers in Edge Middleware.
- **CSRF & Site Preview Isolation** ([`csrf.ts`](apps/web/src/lib/security/csrf.ts), [`headers.ts`](apps/web/src/lib/security/headers.ts)): Enforces same-origin `Origin`/`Sec-Fetch-Site` validation on state-changing routes, blocks API requests originating from `/s/*` or `/files/preview/*` referers, and serves HTML previews with restrictive `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `Referrer-Policy: no-referrer`.
- **Secrets Management**: Environment variables are parsed and validated through Zod in [`env.ts`](apps/web/src/lib/env.ts). Project environment variables are encrypted at rest with **AES-256-GCM** using `ENV_ENCRYPTION_KEY`.
- **Custom Error Pages & Optimization**: Includes custom [`not-found.tsx`](apps/web/src/app/not-found.tsx) (`404`), [`error.tsx`](apps/web/src/app/error.tsx) & [`global-error.tsx`](apps/web/src/app/global-error.tsx) (`500`), dynamic imports for Monaco Editor, Gzip/Brotli compression, AVIF/WebP image optimization, and immutable asset cache headers.

---

## Local Setup

### Prerequisites

- **Node.js** `>= 20`
- **pnpm** `>= 9`
- A **Firebase project** with Authentication (Google + Email/Password enabled), Firestore Database, and Cloud Storage.

### Installation & Running

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Configure environment variables** in `apps/web/.env.local` (see table below).
3. **(Optional) Seed built-in website templates into Firestore/Storage:**
   ```bash
   pnpm --filter @cloudnest/web seed:templates
   ```
4. **Start the development server:**
   ```bash
   pnpm --filter @cloudnest/web dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Environment Variables (`apps/web/.env.local`)

| Variable                              | Required | Description                                                                       |
| ------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                 | Yes      | Base URL of the web app (e.g. `http://localhost:3000`)                            |
| `NEXT_PUBLIC_ROOT_DOMAIN`             | Yes      | Root wildcard hosting domain (e.g. `cloudnest.app`)                               |
| `NEXT_PUBLIC_FIREBASE_API_KEY`        | Yes      | Firebase Web SDK API key                                                          |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`    | Yes      | Firebase Auth domain                                                              |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`     | Yes      | Firebase Project ID (also used in Edge JWT verification)                          |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes      | Firebase Storage bucket name                                                      |
| `NEXT_PUBLIC_FIREBASE_APP_ID`         | Yes      | Firebase Web App ID                                                               |
| `FIREBASE_ADMIN_PROJECT_ID`           | Yes      | Service account project ID                                                        |
| `FIREBASE_ADMIN_CLIENT_EMAIL`         | Yes      | Service account client email                                                      |
| `FIREBASE_ADMIN_PRIVATE_KEY`          | Yes      | Service account PEM private key (`\n` escaped)                                    |
| `FIREBASE_STORAGE_BUCKET`             | Yes      | Server Storage bucket name                                                        |
| `SESSION_COOKIE_NAME`                 | No       | Session cookie name (default: `cloudnest_session`)                                |
| `SESSION_COOKIE_MAX_AGE_DAYS`         | No       | Session duration 1–14 days (default: `5`)                                         |
| `ENV_ENCRYPTION_KEY`                  | Prod     | 64-char hex key (32 bytes) for AES-256-GCM env var encryption                     |
| `GITHUB_CLIENT_ID`                    | Optional | GitHub OAuth App Client ID for repo import                                        |
| `GITHUB_CLIENT_SECRET`                | Optional | GitHub OAuth App Client Secret                                                    |
| `GITHUB_WEBHOOK_SECRET`               | Optional | Secret for verifying GitHub push webhook HMAC signatures                          |
| `STRIPE_SECRET_KEY`                   | Optional | Stripe test secret (`sk_test_...`) for hosted Checkout                            |
| `RAZORPAY_KEY_ID`                     | Optional | Razorpay test Key ID (`rzp_test_...`); falls back to built-in test modal if unset |
| `RAZORPAY_KEY_SECRET`                 | Optional | Razorpay test Key Secret for order signature verification                         |

---

## Testing & Quality Checks

```bash
# Lint, typecheck, and Vitest unit tests
pnpm --filter @cloudnest/web lint
pnpm --filter @cloudnest/web typecheck
pnpm --filter @cloudnest/web test

# Production build
pnpm --filter @cloudnest/web build

# Playwright E2E suite (install browser once with: pnpm --filter @cloudnest/web exec playwright install chromium)
pnpm --filter @cloudnest/web test:e2e
```

---

## Production Deployment Guide

1. **Deploy Firebase Security Rules & Indexes:**
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
2. **Deploy Next.js Web App** (Vercel, Cloud Run, or Node server):
   - Set all required `NEXT_PUBLIC_*` and server secrets (`FIREBASE_ADMIN_*`, `ENV_ENCRYPTION_KEY`, OAuth & Billing test/live keys).
   - Point a wildcard DNS record (`*.yourdomain.com`) and root CNAME target (`cname.yourdomain.com`) to your hosting deployment so `<slug>.yourdomain.com` and verified custom domains route cleanly through `middleware.ts`.
3. **Configure GitHub Webhook** (optional):
   - Point repository webhooks to `https://yourdomain.com/api/webhooks/github` (`application/json`, `push` events) using `GITHUB_WEBHOOK_SECRET`.
