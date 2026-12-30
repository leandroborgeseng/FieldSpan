#!/bin/sh
set -eu

# The official postgres image runs this once on an empty data directory.
# psql's :'variable' interpolation quotes the supplied password as a SQL literal.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=app_password="$FIELDSPAN_DB_PASSWORD" <<'SQL'
CREATE ROLE fieldspan LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
ALTER DATABASE fieldspan OWNER TO fieldspan;
ALTER SCHEMA public OWNER TO fieldspan;
SQL
