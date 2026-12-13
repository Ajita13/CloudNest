# Local Setup & Zero-Budget Demonstration Guide

CloudNest supports two **₹0-budget** local execution modes:

## Mode 1: Direct Native Node / pnpm Development (Fastest Setup)

Runs `apps/web` and optionally `apps/worker` directly on Windows, macOS, or Linux using your free Firebase Auth + Firestore project and the built-in zero-Blaze **Firestore Blob Store fallback** (no Docker Desktop or paid bucket required).

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Configure `apps/web/.env.local` from `apps/web/.env.example` (Firebase Auth/Admin credentials, `ENV_ENCRYPTION_KEY`, optional `GEMINI_API_KEY`). Leave `FIREBASE_STORAGE_BUCKET` and `S3_*` empty to activate the automatic ₹0 Firestore Blob Store fallback.
3. Build shared workspace package & start web + worker:
   ```bash
   pnpm --filter @cloudnest/shared build
   pnpm --filter @cloudnest/web dev
   # Optional standalone worker terminal:
   pnpm --filter @cloudnest/worker dev
   ```
4. Open `http://localhost:3000`. Published sites are served at `http://localhost:3000/s/<slug>`.

## Mode 2: Full Local Cloud Simulation with Docker Compose + MinIO + Nginx

When **Docker Desktop** (or Docker Engine + Compose v2) is installed, run the full containerized stack with **MinIO S3 storage**, **@cloudnest/worker**, and **Nginx hosting proxy on port 8080**:

1. Ensure `apps/web/.env.local` exists (never commit secrets).
2. Start the entire stack:
   ```bash
   docker compose up --build -d
   ```
3. Service Endpoints:
   - **CloudNest Control Plane & Dashboard:** `http://localhost:3000`
   - **Dedicated Public Site Hosting Proxy:** `http://localhost:8080/s/<slug>`
   - **MinIO S3 Console / API:** `http://localhost:9001` / `http://localhost:9000`
4. Stop services (retaining data volumes):
   ```bash
   docker compose down
   ```

## Local Cloud Simulation vs Production Deployment

| Aspect                | Local Zero-Budget Setup                                                     | Production (Vercel / Cloud Run + Managed S3/GCS)                               |
| --------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Object Storage**    | MinIO (`localhost:9000`) or Firestore Blob Store fallback (`<=700 KB/file`) | Cloud Storage (GCS), Cloudflare R2, or AWS S3 with CDN caching                 |
| **Site Routing**      | Nginx `:8080/s/<slug>` or Next.js `/s/<slug>`                               | Edge wildcard subdomains (`https://<slug>.cloudnest.app`) & TLS custom domains |
| **Background Worker** | Non-blocking async runner or `@cloudnest/worker` container                  | Dedicated horizontally scaled Cloud Run / Worker containers                    |
| **AI Generation**     | Google Gemini Free Tier with deterministic multi-category fallback          | Gemini API with quota monitoring                                               |

## Troubleshooting

- **`Docker Desktop not found` on Windows**: Use **Mode 1** (`pnpm --filter @cloudnest/web dev`); all 12 AI website categories, preview, editing, deployments, rollback, comparison, and `/s/<slug>` serving work identically using Firestore Blob Store fallback.
- **Port 3000 / 8080 already in use**: Stop conflicting Node/dev processes before restarting `apps/web` or `docker compose up`.
