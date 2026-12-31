# Fieldspan

**Construction operations, connected.** A multi-tenant construction operations platform for Canadian specialty trade contractors, developed from the Fieldspan visual product catalogue.

> Release 0.1.0 — an operational foundation for commercial validation. The 87-screen catalogue is the product roadmap, not a claim that every proposed screen is finished. The implemented capabilities, simplified workflows and remaining work are recorded in [the screen coverage matrix](docs/SCREEN-COVERAGE.md).

## What works

- Organisation-scoped workspaces, role-based access (administrator, manager, worker), secure session cookies, refresh rotation and bulk-independent audit records.
- Executive and site dashboards built from stored records, not hardcoded KPI numbers.
- Projects, clients, building/floor/unit hierarchy, crews, workers, project assignments, qualifications.
- Hourly and piecework timesheets with server-side rate selection for workers, deterministic CAD-cent rounding, submission, approval, returned decisions and version checks.
- Assigned tasks, work orders, status board, measured progress, materials and actual usage.
- Supplier directory and single-line purchase orders: authorisation, ordering and partial/full receipt.
- Daily JHA assessment, acknowledgement, recorded sign-off, review, incident/corrective-action register.
- Document and evidence records, authenticated attachment upload and download (PDF/JPEG/PNG/WebP, 5 MB).
- Period-filtered approved labour and material reports, payroll preparation CSV, and rule-based operational insights (not an LLM).
- Daily site logs (one per project and day) with weather (manual or Open-Meteo), labour from timesheets, activities, deliveries, delays, visitors, photos, supervisor close/signature, approval workflow and PDF export.
- Responsive desktop and mobile field workflows. Offline PWA queue supports creating timesheets, daily JHAs and daily logs (with photos) for later sync.

All user-facing copy is in English (Canada). CAD calculations do not calculate payroll taxes, overtime or legal deductions.

## Technology

| Layer | Stack |
| --- | --- |
| Web | Next.js 15, React 19, TypeScript, Tailwind CSS, Radix/shadcn-style reusable component primitives |
| API | NestJS 11, TypeScript, REST, Zod validation, JWT and opaque rotating refresh sessions |
| Database | PostgreSQL, Prisma 6, committed SQL migration and seed |
| Workspace | pnpm monorepo with shared domain types, field definitions, validations and workflow rules |
| Checks | Node test runner, TypeScript, production build, integration smoke test |

## Deploy to Coolify — Docker Compose

The repository includes a production-style Compose stack for the pilot: Next.js standalone, NestJS and PostgreSQL 17, with persistent storage, automatic migrations, one-time first-admin/demo bootstrap and health checks. Docker is required only on the deployment host, not on the local Windows development machine.

See the **[step-by-step Coolify deployment guide](docs/COOLIFY.md)**. Use a fresh test database, unique secrets and a valid HTTPS domain; only the web service should be assigned a public domain.

## Local development — no Docker

Prerequisites: Node.js 22 or 24, pnpm 11.25.0, PostgreSQL 16/17/18 installed and running. The service uses ports 3000 (web) and 4000 (API) locally.

### 1. Install dependencies

```sh
npm install -g pnpm@11.25.0
pnpm install --frozen-lockfile
```

### 2. Create a database and dedicated database role

In pgAdmin or the `psql` tool, sign in to your **local** PostgreSQL server using your own administrator credentials. Create an application role with a unique password and a new database owned by that role.

```sql
CREATE ROLE fieldspan LOGIN PASSWORD 'REPLACE_WITH_A_UNIQUE_PASSWORD';
CREATE DATABASE fieldspan OWNER fieldspan;
```

Do not use a production database for testing. Never put passwords in Git. For a password containing URI-reserved characters, percent-encode the password only in the connection URL.

### 3. Set local environment variables

Windows PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

macOS/Linux:

```sh
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Edit **apps/api/.env** locally:
- Set `DATABASE_URL` to your dedicated PostgreSQL role and database.
- Set `JWT_SECRET` to the generated random secret.
- Set `SEED_ADMIN_EMAIL` and a unique `SEED_ADMIN_PASSWORD` of at least 12 characters.
- Set `SEED_DEMO=true` only for an isolated demonstration database. Set `SEED_ORG_NAME` to your workspace name. Optional: set a distinct `SEED_WORKER_PASSWORD` to provision the fictional demo account `worker1@demo.example`.
- Keep `COOKIE_SECURE=false` only for local HTTP development, and `APP_ORIGIN=http://localhost:3000`. Use the exact origin in your browser.
- Never share or commit the `.env` file. All sample values are placeholders.

### 4. Apply migrations and provision a workspace

```sh
pnpm build:domain
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

Seeding creates one organisation and an initial admin; an existing seed email is left unchanged. Run with a different admin email and organisation name to provision another tenant. Change credentials only through secure account flows. To create a new developer migration, use `pnpm db:migrate` against a dedicated development database; Prisma may require a shadow database.

### 5. Run the applications

```sh
pnpm dev
```

Open http://localhost:3000. Sign in using your chosen seed administrator credentials. The API health check is http://127.0.0.1:4000/api/health.

### Checks

```sh
pnpm typecheck
pnpm test
pnpm build
```

`scripts/smoke.mjs` provides live integration checks against a fresh demo database with **two distinct tenants**, a seeded admin, and the optional field worker. It changes records, so never run it against production. Supply the test credentials using environment variables (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_WORKER_PASSWORD`, `TEST_OUTSIDE_EMAIL`, `TEST_OUTSIDE_PASSWORD`) and optionally `TEST_API_URL`.

## Architecture

```
apps/
  api/                    NestJS HTTP and PostgreSQL persistence
    prisma/               schema, migrations, isolated demo seed
    src/                  auth, records, workspace reporting, controllers
  web/                    Next.js responsive web application
    app/                  shell, routing and styling
    components/           reusable UI, register, editor and workflow screens
packages/domain/          types, fields, validation and workflow calculations
scripts/                  integration checks
docs/                     feature coverage, security and release decisions
```

The frontend uses same-origin `/api` requests through a Next.js rewrite. Set `API_INTERNAL_URL` at web build/development time to the API's internal address. For production, use HTTPS, `COOKIE_SECURE=true`, a private API endpoint, restricted database network access, verified backups, secure secret storage, deployment-appropriate rate limits, monitoring and a formal security review.

## Release limitations

This is an MVP, not a certified Canadian payroll, safety or regulatory-compliance system. The next release milestones include multi-line purchase orders and receipts, actual time intervals and break calculation, provincial rules, document revision history and malware scanning, online invitations / password reset, MFA / SSO, configurable permissions, mobile offline sync, advanced scheduling and production analytics, external accounting/payroll integrations, platform subscriptions/billing, and AI features. See [scope and security notes](docs/RELEASE-NOTES.md).

No real customer details or credentials are included. Public repository visibility does not grant a software licence; a commercial licence policy has not yet been selected by the product owner.
