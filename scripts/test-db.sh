#!/usr/bin/env bash
# Runs the schema, migrations and RLS security tests against a throwaway
# Postgres. Uses $DATABASE_URL if set (CI), otherwise starts one in Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

cleanup() { [ -n "${CID:-}" ] && docker rm -f "$CID" >/dev/null; }
if [ -z "${DATABASE_URL:-}" ]; then
  CID=$(docker run -d --rm -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:16-alpine)
  trap cleanup EXIT
  DATABASE_URL=postgres://postgres:postgres@localhost:55432/postgres
  echo "Waiting for Postgres..."
  until docker exec "$CID" pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
  sleep 1
fi

PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q)
if ! command -v psql >/dev/null; then PSQL=(docker exec -i "$CID" psql -U postgres -v ON_ERROR_STOP=1 -q); fi

for f in supabase/tests/00_supabase_stub.sql supabase/schema.sql supabase/migrations/*.sql supabase/tests/10_rls_test.sql; do
  echo "→ $f"
  "${PSQL[@]}" < "$f"
done
