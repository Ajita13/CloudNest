# CloudNest HTTP API Documentation

All dashboard & mutation endpoints require either an authenticated `cloudnest_session` `httpOnly` cookie or a scoped `Authorization: Bearer cn_live_*` Personal API Key.

## Authentication & Profile

- `POST /api/auth/session` — Mints `httpOnly` session cookie from Firebase ID token.
- `DELETE /api/auth/session` — Revokes session cookie on logout.
- `GET /api/auth/me` — Returns current authenticated user profile (`uid`, `email`, `plan`, storage usage).

## Projects, Files & Visual Builder

- `GET /api/projects` — Lists authenticated user's projects (ownership-filtered).
- `POST /api/projects` — Creates project (manual, template, or AI-generated with `aiOptions` and validated `WebsiteBlueprint`).
- `GET /api/projects/[id]` / `PATCH /api/projects/[id]` / `DELETE /api/projects/[id]` — Owner-verified read, update, and quiescence-safe project deletion.
- `POST /api/projects/[id]/files/upload` — Uploads individual assets or validated `.zip` archives (`<= 4 MB` direct multipart).
- `PUT /api/projects/[id]/builder` — Persists draft `BuilderDocument` JSON.
- `POST /api/projects/[id]/builder/export` — Compiles multi-page HTML/CSS into workspace storage.

## AI Website Generation

- `POST /api/ai/generate-site`
  - **Full Site**: `{ projectId?, projectName, prompt, options?: { category, primaryColor, accentColor, mode, pages } }` -> returns validated `{ domain, blueprint, builderState, files }`.
  - **Single Section Rewrite**: `{ projectId?, projectName, prompt, targetSectionId, currentDocument }` -> returns `{ regeneratedBlock, sectionId }`.

## Build Engine, Deployments, Diff & Rollback

- `POST /api/deploy` — Body `{ projectId, commitMessage?, async?, idempotencyKey? }`. Creates immutable deployment & `build_jobs` entry; supports deduplication & non-blocking `async` dispatch.
- `GET /api/deployments/[id]` — Polls deployment metadata, `jobState`, logs, and `liveUrl`.
- `POST /api/deployments/[id]/cancel` — Cancels queued or in-flight builds cleanly without impacting any live release.
- `POST /api/deployments/[id]/rollback` — Atomically restores a previous non-failed release as active live deployment.
- `GET /api/deployments/compare?left=<depId>&right=<depId>` — Returns file-level manifest diff (`added`, `modified`, `removed`, `unchanged`, byte deltas) across two owner-verified releases of the same project.
- `POST /api/deployments/[id]/assist` — Gemini-powered secret-redacted failure diagnosis.

## Public Hosting, Forms & Analytics

- `GET /s/[slug]/[[...path]]` — Public static site router serving `index.html`, nested pages (`/about` -> `about.html`), `styles.css`, and images with security headers.
- `POST /api/forms/submit` — Public anti-spam lead capture storing `pending_review` submissions.
- `GET /api/projects/[id]/submissions` — Paginated leads inbox + CSV export support.

## Worker Control Plane

- `POST /api/internal/worker/tick` — Authenticated via constant-time `x-worker-token` (`BUILD_WORKER_TOKEN`); reclaims expired crashed leases and advances queued background jobs.
