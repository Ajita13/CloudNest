# CloudNest — Personal Cloud Website Builder & Deployment Platform

CloudNest is a production-grade personal cloud website builder and deployment platform. Users sign in, create websites via a visual drag-and-drop builder or code mode, click **Deploy**, watch build logs stream in real time, and monitor traffic, uptime, and deployments from a unified dashboard.

## Monorepo Architecture

```text
cloudnest/
├── apps/
│   ├── web/              # Next.js 15 (App Router, Tailwind, shadcn/ui, GrapesJS, Monaco)
│   ├── api/              # NestJS (REST + Swagger /docs + Socket.IO + Prisma)
│   └── worker/           # BullMQ workers (Docker build sandbox, uptime, DNS)
├── packages/
│   ├── shared/           # Typed Zod env validation, shared types, WS event contracts
│   └── ui/               # Shared CloudNest design system components
├── infra/
│   └── caddy/            # Edge reverse proxy (wildcard subdomains & auto TLS)
├── docs/
│   └── DECISIONS.md      # Architecture Decision Records
└── docker-compose.yml    # PostgreSQL, Redis, MinIO, Mailpit, Caddy
```

## Prerequisites

- **Node.js** `>= 20` (tested with `v22.19.0`)
- **pnpm** `>= 9` (`pnpm 9.15.4`)
- **Docker & Docker Compose** (required for Postgres, Redis, MinIO, Mailpit, Caddy, and isolated build containers)
- **Git** `>= 2.x`

## Local Setup (Phase 0)

1. **Copy environment configuration:**
   ```bash
   cp .env.example .env
   ```
2. **Start local backing infrastructure:**
   ```bash
   docker compose up -d
   ```
3. **Install dependencies and build workspace packages:**
   ```bash
   pnpm install
   ```
4. **Run all apps in development mode (`web`, `api`, `worker`):**
   ```bash
   pnpm dev
   ```
   - Web App: `http://localhost:3000`
   - API Health: `http://localhost:4000/health`
   - MinIO Console: `http://localhost:9001`
   - Mailpit Web UI: `http://localhost:8025`

## Available Root Scripts

| Script            | Description                                               |
| ----------------- | --------------------------------------------------------- |
| `pnpm dev`        | Run `web`, `api`, and `worker` concurrently via Turborepo |
| `pnpm build`      | Build all packages and apps in topological order          |
| `pnpm lint`       | Run ESLint across the monorepo                            |
| `pnpm typecheck`  | Run TypeScript `tsc --noEmit` across all workspaces       |
| `pnpm test`       | Run unit and integration test suites across workspaces    |
| `pnpm format`     | Format files with Prettier                                |
| `pnpm db:migrate` | Run Prisma database migrations (Phase 1+)                 |
| `pnpm db:seed`    | Seed demo data, templates, and plans (Phase 1+)           |
