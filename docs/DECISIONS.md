# CloudNest Architecture Decision Records (ADRs)

## ADR-001: pnpm Workspaces + Turborepo Monorepo

- **Date:** 2026-11-30
- **Decision:** Structure CloudNest as a `pnpm` workspace orchestrated by Turborepo (`apps/web`, `apps/api`, `apps/worker`, `packages/shared`, `packages/ui`).
- **Rationale:** Enables strict TypeScript type sharing across frontend, API, and build workers, single-command orchestration (`pnpm dev`, `pnpm build`, `pnpm test`), and deterministic lockfile installs.

## ADR-002: Preserve Existing `.git` Repository

- **Date:** 2026-11-30
- **Decision:** Keep the pre-existing `.git` repository and `origin` remote (`https://github.com/Ajita13/cloudnest.git`) instead of running `git init`.
- **Rationale:** Ensures continuity with the user's remote GitHub repository while replacing the earlier exploratory scaffold cleanly.

## ADR-003: Centralized Zod Environment Validation in `@cloudnest/shared`

- **Date:** 2026-11-30
- **Decision:** Define typed Zod schemas (`parseServerEnv`, `parseWebEnv`) inside `packages/shared` and validate at startup across `apps/api`, `apps/worker`, and `apps/web`.
- **Rationale:** Fails fast on misconfigured secrets or missing service URLs and prevents client bundles from ever reading server-only environment variables.

## ADR-004: Mock Isolation Behind Interfaces

- **Date:** 2026-11-30
- **Decision:** Isolate paid or external third-party capabilities (Billing, Transactional Email, AI copy generation, OAuth mock fallback) behind clean TypeScript provider interfaces.
- **Rationale:** Allows full local end-to-end testing (via Mailpit, MinIO, and mock billing/OAuth modes) while remaining immediately swappable to Stripe, SES/Resend, and live OAuth credentials in production.
