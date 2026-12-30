# Deploy Fieldspan to Coolify (pilot)

The root `docker-compose.yml` builds three services from this repository:
- `web`: lean Next.js standalone Node runtime listening on port 3000.
- `api`: NestJS, Prisma migration CLI, schema and compiled seed, listening internally on port 4000.
- `db`: PostgreSQL 17 with a persistent named volume (`fieldspan-db`). A dedicated non-superuser role owns the application database.

No service publishes a host port. Only the web service should receive a public Coolify domain; requests to `/api/*` pass through the web server to the API over the resource's private Docker network. Do not attach the stack to a shared/predefined network for the pilot.

## 1. Create the resource

In your Coolify project and environment:
1. Add a **Public Repository** resource and use `https://github.com/leandroborgeseng/FieldSpan`.
2. Choose the `main` branch, **Docker Compose** build pack, base directory `/` and Compose location `/docker-compose.yml`.
3. Load the Compose configuration. Assign your HTTPS domain to the **web** service only (internal port **3000**). Point the domain's DNS to your server and allow Coolify's proxy to issue a certificate.
4. Do not create a separate database resource for this Compose stack. PostgreSQL is included. Leave the API and database services without domains or exposed host ports.

## 2. Configure Environment Variables

Generate three independent random secrets, for example by running `openssl rand -hex 32` **three times** on a trusted terminal (or use a password manager). Use random hexadecimal values for simple Compose interpolation. Set them in Coolify; never commit any secret.

| Variable | Required value |
|---|---|
| `POSTGRES_PASSWORD` | Unique PostgreSQL superuser password (administration only). |
| `DB_PASSWORD` | Different application database password, minimum 16 characters. |
| `JWT_SECRET` | Different random secret, minimum 32 characters. |
| `APP_ORIGIN` | Exact public HTTPS origin, e.g. `https://fieldspan.example.com` **without trailing slash or path**. |
| `SEED_ADMIN_EMAIL` | Your chosen administrator email, required on the first deploy only. |
| `SEED_ADMIN_PASSWORD` | Unique administrator password, 12–256 characters, required on the first deploy only. |
| `SEED_DEMO` | Set `true` for a fictional demo workspace; default `false` for an empty workspace. |
| `SEED_ORG_NAME` | Optional organisation name; demo defaults to Harbourline Interiors Ltd. |
| `SEED_WORKER_PASSWORD` | Optional distinct demo worker password of at least 12 characters; login: `worker1@demo.example`. |

For commercial demonstration, set `SEED_DEMO=true` **before the first deploy**. Changing it later does not populate an existing workspace. No preset shared login is shipped.

## 3. Deploy and test

Click **Deploy**. On the first start, PostgreSQL creates the database and its restricted application role. The API waits for a healthy database, applies the committed Prisma migrations, and creates the first workspace/admin only if no users exist. Subsequent deployments apply new pending migrations but do not recreate or reset users or demo data. Web starts after API readiness.

Expected API log messages: `Applying Fieldspan database migrations...`, then `Workspace and administrator created.` or `Existing workspace detected; skipping initial seed.`. All three services should become healthy.

- Visit your HTTPS domain; sign in with the administrator credentials you entered.
- Visit `https://YOUR_DOMAIN/api/health`. Expected: `{"status":"ok","service":"fieldspan-api"}`.
- With demo seed enabled, open Dashboard, Projects, Timesheets and Safety to explore fictional Canadian records.
- After verifying sign-in, remove the seed email/password and optional worker password from Coolify and redeploy. They are no longer needed; the first account stays in the database. The admin can change their password in the app.
- Test a redeploy and confirm the records survive. Enable automatic deployments after reviewing the first deployment.

The public repository is not automatically linked to a push trigger by URL alone. Configure a GitHub App integration or a repository webhook with Coolify's **Deploy on push** option. See [Coolify's instructions for public repositories](https://coolify.io/docs/applications/sources/public-repositories) and [Docker Compose](https://coolify.io/docs/applications/builds/docker-compose).

## Maintenance and data safety

The PostgreSQL volume keeps customer records, sessions and uploaded attachments across restarts and deploys. Do not delete the volume, change the Compose resource, or run `docker compose down -v` unless you intend to destroy test data. Keep regular encrypted, off-host PostgreSQL backups and test restore before using real data. The application's DB and admin passwords are database state: merely changing the corresponding seed or PostgreSQL environment variable does **not** rotate an existing account/password. Rotate the database role securely and update its Coolify configuration together.

Use a dedicated pilot domain, restrict access to invited testers, and keep HTTPS enabled. The MVP does not include a production security audit, advanced login throttling behind multiple proxies, automated off-host backup management, malware scanning, or Canadian legal/payroll certification.

## Troubleshooting

| Symptom | Check |
|---|---|
| Database does not become healthy | Database logs, disk space and persistent volume; credentials must match initialisation. |
| API restarts | API logs: missing/short secrets, exact HTTPS origin, migrations or first-admin variables. |
| API is healthy but site is unreachable | Web's domain and port 3000, DNS, TLS certificate and proxy configuration. |
| Login returns "Origin not allowed" | `APP_ORIGIN` must exactly match the browser's HTTPS origin; remove the final slash. |
| Login succeeds but session is not retained | Confirm valid HTTPS and that the web domain, not an API domain or direct HTTP connection, is used. |
| Demo data missing | The seed runs once on an empty user table; do not delete an existing volume to populate it without a backup. |

## Optional local Docker testing

Docker is **not required** for normal local development; the existing pnpm + local PostgreSQL instructions in [README](../README.md) are unchanged. On a Docker host, copy `.env.example` to `.env`, set secrets, then run `docker compose config --quiet` and `docker compose up -d --build --wait`. This production Compose intentionally publishes no host ports. A TLS reverse proxy is required for browser access. For plain HTTP desktop development, use the pnpm workflow instead.

GitHub Actions includes a separate disposable Compose smoke-test job with generated test-only secrets. It tests the real container build, migrations, demo bootstrap, proxy, login/secure cookies and redeployment without seed credentials. This does not replace a real HTTPS test on the Coolify server.
