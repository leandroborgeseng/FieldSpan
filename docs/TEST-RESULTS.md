# Verification — v0.1.0

The initial release was checked in an isolated Linux development environment using **Node 24, pnpm 11.25.0 and an ephemeral PostgreSQL 19.0 beta test cluster**. The SQL schema uses supported Prisma 6 PostgreSQL primitives; PostgreSQL 16/17/18 are recommended for real installations and still require environment-specific validation. No customer database or credentials were accessed.

| Check | Result |
|---|---|
| Install from the committed pnpm lockfile | Passed (online frozen lockfile) |
| Prisma client generation / initial SQL migration / demo seed | Passed |
| TypeScript typecheck, all three packages | Passed |
| Unit tests | 5 passed (money precision, transitions, validation, password hashing and authorization helpers) |
| Next.js production build | Passed |
| NestJS production compile and HTTP health | Passed |
| Integration smoke test with two separate tenants | Passed |
| Successful login, refresh rotation, logout | Passed |
| Tenant separation, worker access restrictions | Passed |
| Worker hourly rate override protection, submit/approve and locked approved entry | Passed |
| PO approval, order, partial receive and final receive | Passed |
| Weekly summary, JHA submission/sign-off, authenticated PDF/image attachment endpoint (PNG test), CSV, audit | Passed |
| Next.js same-origin API rewrite | Passed |
| Browser UI test in Chromium | Passed: login, executive dashboard, timesheet register, new hourly entry, logout and mobile worker sign-in |

The browser tests used fictional seed data only. These checks are evidence of initial functionality, not a penetration test or an exhaustive test of all 87 proposed concepts. Mobile offline synchronisation, MFA/SSO, Canadian legal compliance, load testing, and production infrastructure tests remain outside this release.
