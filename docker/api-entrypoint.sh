#!/bin/sh
set -eu
cd /app/apps/api

# The URL is assembled at runtime from a dedicated password (URI-escaped).
DATABASE_URL="$(node /app/docker/api-config.cjs)"
export DATABASE_URL
echo "Applying Fieldspan database migrations..."
node node_modules/prisma/build/index.js migrate deploy
node dist/prisma/bootstrap.js

# Do not pass initialisation credentials into the long-running application.
unset DB_PASSWORD SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD SEED_DEMO SEED_ORG_NAME SEED_WORKER_PASSWORD
exec node dist/src/main.js
