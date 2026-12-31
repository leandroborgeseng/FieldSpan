# syntax=docker/dockerfile:1
# Build from the repository root. No production credentials are needed at build time.
FROM node:24-bookworm-slim AS node-base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@11.25.0 --no-audit --no-fund

FROM node-base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY packages/i18n/package.json packages/i18n/package.json
COPY apps/api/prisma/schema.prisma apps/api/prisma/schema.prisma
RUN pnpm install --frozen-lockfile

FROM dependencies AS source
COPY apps/api/ apps/api/
COPY apps/web/ apps/web/
COPY packages/domain/ packages/domain/
COPY packages/i18n/ packages/i18n/
RUN pnpm build:domain

FROM source AS api-build
RUN pnpm --filter @fieldspan/api build

FROM source AS web-build
# Next.js rewrites are compiled into its routes manifest. Never use a public URL here.
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL FIELDSPAN_STANDALONE=true NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @fieldspan/web build

FROM node-base AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000 COOKIE_SECURE=true
WORKDIR /app
# Retain the pinned Prisma migration CLI along with the generated client.
COPY --from=api-build --chown=node:node /app/node_modules ./node_modules
COPY --from=api-build --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=api-build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=api-build --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --from=api-build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=api-build --chown=node:node /app/apps/api/assets ./apps/api/assets
COPY --from=api-build --chown=node:node /app/packages/domain ./packages/domain
COPY --from=api-build --chown=node:node /app/packages/i18n ./packages/i18n
COPY --chown=node:node --chmod=755 docker/api-entrypoint.sh /usr/local/bin/fieldspan-api
COPY --chown=node:node docker/api-config.cjs /app/docker/api-config.cjs
USER node
WORKDIR /app/apps/api
EXPOSE 4000
ENTRYPOINT ["/usr/local/bin/fieldspan-api"]

FROM node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

# Bootstrap a dedicated non-superuser application role on a new PostgreSQL volume.
FROM postgres:17-bookworm AS db
COPY --chmod=755 docker/db-init.sh /docker-entrypoint-initdb.d/10-fieldspan.sh
