#!/usr/bin/env bash
set -Eeuo pipefail

: "${SQL_PASSWORD:?Set a password for the application SQL role}"
export SQL_HOST=/var/run/postgresql SQL_PORT=5432 SQL_USER=gehad_app
export SQL_DB_NAME="$POSTGRES_DB"

postgres_pid=
api_pid=
cleanup() {
  trap - EXIT TERM INT
  if [[ -n "$api_pid" ]]; then
    kill -TERM "$api_pid" 2>/dev/null || true
    wait "$api_pid" || true
  fi
  if [[ -n "$postgres_pid" ]]; then
    kill -INT "$postgres_pid" 2>/dev/null || true
    wait "$postgres_pid" || true
  fi
}
trap cleanup EXIT
trap 'exit 0' TERM INT

install -d -m 0770 -o postgres -g postgres "$SQL_HOST"
docker-entrypoint.sh postgres \
  -c listen_addresses= \
  -c hba_file=/opt/gehad/pg_hba.conf \
  -c "unix_socket_directories=$SQL_HOST" \
  -c unix_socket_permissions=0770 &
postgres_pid=$!
for (( attempt=0; attempt<120; attempt++ )); do
  kill -0 "$postgres_pid"
  if [[ $(< "/proc/$postgres_pid/comm") == postgres ]] && gosu postgres pg_isready -q -h "$SQL_HOST" -U postgres -d postgres; then break; fi
  sleep 1
done
gosu postgres pg_isready -q -h "$SQL_HOST" -U postgres -d postgres

psql_owner=(gosu postgres psql --no-psqlrc --set=ON_ERROR_STOP=1 --host "$SQL_HOST" --username "$POSTGRES_USER")
"${psql_owner[@]}" --dbname postgres --set=target_db="$POSTGRES_DB" -q <<'SQL'
SELECT format('CREATE DATABASE %I', :'target_db')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'target_db')\gexec
SQL
psql_admin=("${psql_owner[@]}" --dbname "$POSTGRES_DB")
"${psql_admin[@]}" -q <<'SQL'
\getenv app_password SQL_PASSWORD
SELECT format('CREATE ROLE gehad_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gehad_app')\gexec
SELECT format('ALTER ROLE gehad_app PASSWORD %L', :'app_password')\gexec
CREATE SCHEMA IF NOT EXISTS deployment;
CREATE TABLE IF NOT EXISTS deployment.migrations (filename text PRIMARY KEY);
SQL

for migration in /opt/gehad/migrations/*.sql; do
  version=${migration##*/}
  if [[ -z "$("${psql_admin[@]}" -Atq --variable=version="$version" <<'SQL'
SELECT 1 FROM deployment.migrations WHERE filename = :'version';
SQL
)" ]]; then
    "${psql_admin[@]}" -q -1 --variable=version="$version" --file="$migration" --file=- <<'SQL'
INSERT INTO deployment.migrations (filename) VALUES (:'version');
SQL
  fi
done

"${psql_admin[@]}" -q <<'SQL'
GRANT USAGE ON SCHEMA public TO gehad_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gehad_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gehad_app;
SQL

install -d -m 0750 -o gehad -g gehad "$UPLOAD_ROOT"
gosu gehad bun server.ts &
api_pid=$!
wait -n "$postgres_pid" "$api_pid"
