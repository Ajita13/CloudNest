# Automated Testing & Verification Guide

CloudNest uses **Vitest** across both `@cloudnest/web` and `@cloudnest/worker`, plus TypeScript strict checks (`tsc --noEmit`), ESLint (`eslint src`), and Next.js production builds.

## Test Suites

| Suite                        | File                                                                                               | Scope Verified                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation & File Guardrails | `apps/web/src/app/page.spec.ts`                                                                    | Auth guards, project CRUD, ZIP bomb & traversal rejection, MIME checks                                                                               |
| AI Website Generator         | `apps/web/src/lib/ai/site-generator.spec.ts`                                                       | All 12 categories, `WebsiteBlueprint` Zod schema, multi-page output, ecommerce demo bag, section regeneration                                        |
| Blob Store Fallback          | `apps/web/src/lib/firebase/blob-store.spec.ts`                                                     | GCS unavailability probe caching, Firestore `<=700KB` blob encoding/decoding, quota enforcement                                                      |
| Deletion & Storage Races     | `apps/web/src/lib/firebase/deletion-guards.spec.ts`                                                | Concurrent deletion quiescence, lease drain timeouts, conflict `409` fencing, idempotent retry                                                       |
| Build Engine, S3 & Diff      | `apps/web/src/lib/jobs/build-engine.spec.ts`                                                       | AWS SigV4 MinIO requests, 8-state job transitions, idempotency, cancellation, crash lease recovery, isolated sandbox check, version diff & retention |
| Cross-User Isolation         | `apps/web/src/lib/security/cross-user-isolation.spec.ts`                                           | Cross-user `403` denial across projects/deployments/rollbacks/files/envs, `ownerId` spoofing prevention                                              |
| Live Site & Forms            | `apps/web/src/lib/deploy/live-html.spec.ts`, `forms.spec.ts`, `csv.spec.ts`, `audit-fixes.spec.ts` | Relative CSS/JS resolution, HMAC anti-spam form verification, formula-safe CSV exports                                                               |
| Worker Runner                | `apps/worker/src/worker.spec.ts`, `index.spec.ts`                                                  | Worker tick dispatch, unconfigured token skip, resilient HTTP error handling                                                                         |

## Running Tests Locally

```bash
# Full web suite (lint + typecheck + vitest + next build)
pnpm --filter @cloudnest/web lint
pnpm --filter @cloudnest/web typecheck
pnpm --filter @cloudnest/web test
pnpm --filter @cloudnest/web build

# Worker suite
pnpm --filter @cloudnest/worker typecheck
pnpm --filter @cloudnest/worker test
pnpm --filter @cloudnest/worker build
```

## Real Verification Scenarios

1. **Create -> Generate -> Preview -> Publish**: Register/login -> create project with explicit category & multi-page selection -> open Full Preview (Desktop/Tablet/Mobile) -> Deploy -> verify `/s/<slug>` serves HTML + CSS + interactive JS.
2. **Edit -> Deploy v2 -> Compare -> Rollback**: Modify section copy or run Section AI Rewrite -> Export & Deploy v2 -> click **Compare Versions** to verify `index.html` modified delta -> click **Rollback** on v1 and confirm `/s/<slug>` restores v1.
3. **Failed Build Preservation**: Trigger deployment missing `index.html` -> deployment enters `FAILED` state while active live deployment URL continues returning HTTP 200.
4. **Cross-User Isolation**: Attempt `GET /api/projects/[otherId]` or `POST /api/deployments/[otherDep]/cancel` as a second authenticated user -> receives HTTP `403 Forbidden`.
