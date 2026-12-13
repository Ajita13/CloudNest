# CloudNest Architecture Overview

CloudNest is a multi-tenant, AI-powered personal cloud website builder and automated static hosting platform engineered around a strict **₹0 budget** runtime model.

## High-Level System Architecture

```mermaid
flowchart LR
  User["User / Creator Browser"] -->|HTTPS / Session Cookie| Web["Next.js 14 Web App (:3000)"]
  Visitor["Public Site Visitor"] -->|"http://localhost:8080/s/<slug>"| Proxy["Nginx / Edge Hosting Proxy (:8080)"]
  Proxy --> Web

  Web -->|"ID Tokens & Sessions"| Auth["Firebase Authentication"]
  Web -->|"Transactional Metadata & Queues"| Firestore["Cloud Firestore (cloudnest-c66f7)"]
  Web -->|"Structured Blueprints (Optional)"| Gemini["Google Gemini API (Free Tier)"]

  Web -->|"Object Storage (Priority 1)"| MinIO["MinIO S3 Storage (:9000)"]
  Web -->|"Fallback Object Blobs (₹0, <=700KB)"| Firestore

  Worker["Background Worker (@cloudnest/worker)"] -->|"x-worker-token Polling"| Web
  Worker -->|"Isolated Temp Workspace Validation"| Sandbox["Non-Privileged Temp Build Sandbox"]
```

## Core Subsystems

1. **Control Plane (`apps/web`)**
   - Next.js 14 App Router providing landing, authentication, dashboard workspace, Visual Builder + Monaco code editor, file manager, deployment monitor, version diff viewer, domains, analytics, and leads inbox.
   - Server-only `httpOnly` `cloudnest_session` cookie + optional SHA-256 hashed scoped Personal API Keys (`cn_live_*`).
2. **General-Purpose AI Generator & Visual Builder**
   - Supports 12 website categories (`portfolio`, `restaurant`, `ecommerce`, `education`, `healthcare`, `travel`, `business`, `saas`, `event`, `photography`, `personal`, `general`).
   - Validates structured `WebsiteBlueprint` schemas via Zod and compiles multi-page static HTML/CSS/JS bundles (`styles.css`, `index.html`, `/about/index.html`, etc.) with responsive layouts, interactive filters, lightboxes, demo bag enquiry (ecommerce), and anti-spam form capture.
3. **Storage Priority & Zero-Cost Fallback**
   - **MinIO S3 (`S3BlobBucket`)**: Signed AWS SigV4 requests via pure Node `crypto` + `fetch`.
   - **Google Cloud Storage (`gcs`)**: Supported when a provisioned bucket exists.
   - **Firestore Blob Store (`firestore`)**: Automatic ₹0 fallback (`projects/{id}/blobs`, `deployments/{id}/blobs`) enforcing `700 KB/file` and `4 MB/project` limits without requiring Firebase Blaze billing.
4. **Background Worker (`apps/worker`)**
   - Polls `/api/internal/worker/tick` authenticated via constant-time `BUILD_WORKER_TOKEN`.
   - Handles stale lease reclamation (`reclaimStaleBuildJobs`), retry up to `maxAttempts`, dead-letter handling, and graceful `SIGINT`/`SIGTERM` shutdown.
5. **Hosting Proxy (`infra/nginx/nginx.conf`)**
   - Exposes `http://localhost:8080/s/<slug>` for public website delivery isolated from dashboard authentication flows when `NEXT_PUBLIC_SITES_ORIGIN` is configured.
