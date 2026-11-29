#!/usr/bin/env bash
# Proves database rules on a throwaway LOCAL Postgres: loads a Supabase stub, every core migration, then a test.
#
#   supabase/tests/run.sh stays-boundary.sql        (needs Postgres 17 on 127.0.0.1; PGPORT, default 54329)
#
# It refuses any host other than 127.0.0.1 or localhost, and drops and rebuilds its own database
# (myconet_boundary) each time. Never point it at a community's Supabase project.
set -euo pipefail
cd "$(dirname "$0")/../.."

HOST="${PGHOST:-127.0.0.1}"; PORT="${PGPORT:-54329}"; USER="${PGUSER:-postgres}"; DB=myconet_boundary
case "$HOST" in 127.0.0.1|localhost) ;; *) echo "Refusing: $HOST is not a local database" >&2; exit 1 ;; esac
TEST="supabase/tests/${1:?which test? e.g. stays-boundary.sql}"
PSQL=(psql -h "$HOST" -p "$PORT" -U "$USER" -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB"
"${PSQL[@]}" -d "$DB" -f supabase/tests/supabase-stub.sql
for f in supabase/migrations/*.sql; do
  # pg_cron and pg_net aren't in a plain Postgres: the stub stands in for them, so their "create extension" goes
  sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$f" | "${PSQL[@]}" -d "$DB" -f - >/dev/null 2>&1 \
    || { echo "Migration failed: $f" >&2; sed -E '/create extension if not exists (pg_net|pg_cron)/d' "$f" | "${PSQL[@]}" -d "$DB" -f - 2>&1 | grep -m3 ERROR; exit 1; }
done
"${PSQL[@]}" -d "$DB" -At -f "$TEST"
