#!/usr/bin/env bash
# Runs only as the last acceptance step on the fresh, unseeded LB CI stack.
# Concurrency mode commits ONLY synthetic rows in this disposable stack; the
# workflow always destroys it without a backup. No hosted endpoints are accepted.
set -euo pipefail
: "${REHEARSAL_DIR:?Expected local rehearsal}"
: "${GITHUB_WORKSPACE:?Expected checked-out repository}"
cd "$REHEARSAL_DIR"
test ! -e supabase/.temp/project-ref
test -z "${DOCKER_HOST:-}" && test -z "${DOCKER_CONTEXT:-}"
test "$(docker context show)" = default
grep -Eq '^project_id[[:space:]]*=[[:space:]]*"zeemark_full_schema_ci"' supabase/config.toml
db=supabase_db_zeemark_full_schema_ci
test "$(docker inspect --format '{{.State.Running}}' "$db")" = true
docker exec "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -A -t \
 -c 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY version' > eligibility-current-versions.txt
diff -u expected-versions.txt eligibility-current-versions.txt
sql="$GITHUB_WORKSPACE/database/tests/settlement_eligibility_rehearsal.sql"
# Sequential assertions, all DDL and rows rolled back.
docker exec -i -e PGAPPNAME=zeemark_disposable_eligibility "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v concurrency=false < "$sql"
# Reinstall candidate + commit only test fixture on the same disposable stack.
docker exec -i -e PGAPPNAME=zeemark_disposable_eligibility "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v concurrency=true < "$sql"
worker() {
 local which=$1 hold=$2
 docker exec -i -e PGAPPNAME="zm_disposable_worker_$which" "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v supplier="$which" -v hold="$hold" <<'SQL'
\set VERBOSITY verbose
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout='12s';
SET LOCAL statement_timeout='20s';
SET LOCAL ROLE service_role;
INSERT INTO public.supplier_settlements(country_code,supplier_order_id,supplier_id,status,currency,amount_minor)
SELECT 'LB',id,supplier_id,'eligible','USD',600 FROM public.supplier_orders WHERE supplier_order_reference=:'supplier';
\if :hold
DO $$ BEGIN RAISE NOTICE 'A_RESERVED'; END $$;
SELECT pg_sleep(8);
\endif
COMMIT;
SQL
}
a='' b=''
cleanup() {
 if [[ -n "$a" ]]; then kill "$a" 2>/dev/null || true; fi
 if [[ -n "$b" ]]; then kill "$b" 2>/dev/null || true; fi
}
trap cleanup EXIT
worker A true > worker-a.log 2>&1 & a=$!
for i in {1..50}; do
 if grep -q 'A_RESERVED' worker-a.log; then break; fi
 kill -0 "$a" 2>/dev/null || { cat worker-a.log; exit 1; }
 sleep 0.1
done
grep -q 'A_RESERVED' worker-a.log
worker B false > worker-b.log 2>&1 & b=$!
# Observe actual PostgreSQL lock wait, not merely sequential execution.
blocked=false
for i in {1..30}; do
 if [[ "$(docker exec "$db" psql -X -w -U postgres -d postgres -A -t -c "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='zm_disposable_worker_B' AND wait_event_type='Lock')")" == t ]]; then
  blocked=true; break
 fi
 sleep 0.1
done
test "$blocked" = true
echo 'PASS concurrent worker B observed waiting on PostgreSQL lock'
wait "$a"; a=''
set +e
wait "$b"; rc=$?
set -e
b=''
cat worker-a.log worker-b.log
test "$rc" -ne 0
grep -q '23514' worker-b.log
grep -q 'zm_clearance_budget' worker-b.log
docker exec -i "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.supplier_settlements WHERE status='eligible') <> 1
 OR (SELECT sum(amount_minor) FROM public.supplier_settlements) IS DISTINCT FROM 600::numeric
 OR (SELECT reservation_epoch FROM private.zm_rehearsal_clearance) IS DISTINCT FROM 1::bigint
 OR EXISTS(SELECT FROM public.financial_ledger_entries) THEN
  RAISE EXCEPTION 'Concurrent assertion: exactly one reservation and no payout required';
 END IF;
 RAISE NOTICE 'PASS concurrency exactly one 600 reservation; second rejected against 1000 clearance; no ledger event';
END $verify$;
SQL
# No cleanup mutation to financial history. Disposable CI shutdown follows.
