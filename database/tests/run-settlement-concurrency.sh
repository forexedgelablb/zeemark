#!/usr/bin/env bash
# Runs only as the last acceptance step on the fresh, unseeded LB CI stack.
# Concurrency mode commits ONLY synthetic rows in this disposable stack; the
# workflow always destroys it without a backup. No hosted endpoints are accepted.
set -euo pipefail
: "${REHEARSAL_DIR:?Expected local rehearsal}"
: "${GITHUB_WORKSPACE:?Expected checked-out repository}"
cd "$REHEARSAL_DIR"
test ! -e supabase/.temp/project-ref
test -z "${DOCKER_HOST:-}"
test -z "${DOCKER_CONTEXT:-}"
test "$(docker context show)" = default
grep -Eq '^project_id[[:space:]]*=[[:space:]]*"zeemark_full_schema_ci"' supabase/config.toml
db=supabase_db_zeemark_full_schema_ci
test "$(docker inspect --format '{{.State.Running}}' "$db")" = true
docker exec "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -A -t \
 -c 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY version' > eligibility-current-versions.txt
diff -u expected-versions.txt eligibility-current-versions.txt
sql="$GITHUB_WORKSPACE/database/tests/settlement_eligibility_rehearsal.sql"
# Test installed migration. Roll back sequential fixtures.
docker exec -i -e PGAPPNAME=zeemark_disposable_eligibility "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v concurrency=false < "$sql"
# Commit only the disposable contention fixture.
docker exec -i -e PGAPPNAME=zeemark_disposable_eligibility "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v concurrency=true < "$sql"
worker() {
 local which=$1 hold=$2 isolation=$3
 docker exec -i -e PGAPPNAME="zm_disposable_worker_$which" "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 -v supplier="$which" -v isolation="$isolation" -v hold="$hold" <<'SQL'
\set VERBOSITY verbose
BEGIN ISOLATION LEVEL :isolation;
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
a='' b='' c='' d=''
cleanup() {
 if [[ -n "$a" ]]; then kill "$a" 2>/dev/null || true; fi
 for pid in "$b" "$c" "$d"; do
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
 done
}
trap cleanup EXIT
worker A true 'READ COMMITTED' > worker-a.log 2>&1 & a=$!
for i in {1..50}; do
 if grep -q 'A_RESERVED' worker-a.log; then break; fi
 kill -0 "$a" 2>/dev/null || { cat worker-a.log; exit 1; }
 sleep 0.1
done
grep -q 'A_RESERVED' worker-a.log
# Two stale snapshots must also fail closed on the epoch write.
worker C false 'REPEATABLE READ' > worker-c.log 2>&1 & c=$!
worker D false 'SERIALIZABLE' > worker-d.log 2>&1 & d=$!
worker B false 'READ COMMITTED' > worker-b.log 2>&1 & b=$!
# Observe actual PostgreSQL lock wait, not merely sequential execution.
blocked=false
for i in {1..30}; do
 if [[ "$(docker exec "$db" psql -X -w -U postgres -d postgres -A -t -c "SELECT count(DISTINCT application_name)=3 FROM pg_stat_activity WHERE application_name IN ('zm_disposable_worker_B','zm_disposable_worker_C','zm_disposable_worker_D') AND wait_event_type='Lock'")" == t ]]; then
  blocked=true; break
 fi
 sleep 0.1
done
test "$blocked" = true
echo 'PASS concurrent workers B, C and D observed waiting on PostgreSQL locks'
wait "$a"; a=''
set +e
wait "$b"; rc=$?
wait "$c"; rc_c=$?
wait "$d"; rc_d=$?
set -e
b='' c='' d=''
cat worker-a.log worker-b.log worker-c.log worker-d.log
test "$rc_c" -ne 0
test "$rc_d" -ne 0
grep -q '40001' worker-c.log
grep -q '40001' worker-d.log
test "$rc" -ne 0
grep -q '23514' worker-b.log
grep -q 'zm_clearance_budget' worker-b.log
docker exec -i "$db" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.supplier_settlements WHERE status='eligible') <> 1
 OR (SELECT sum(amount_minor) FROM public.supplier_settlements) IS DISTINCT FROM 600::numeric
 OR (SELECT reservation_epoch FROM private.zm_settlement_clearance) IS DISTINCT FROM 1::bigint
 OR (SELECT count(*) FROM private.zm_settlement_reservations) <> 1
 OR EXISTS(SELECT FROM public.financial_ledger_entries) THEN
  RAISE EXCEPTION 'Concurrent assertion: exactly one reservation and no payout required';
 END IF;
 RAISE NOTICE 'PASS concurrency exactly one 600 reservation; three contenders rejected against 1000 clearance; no ledger event';
END $verify$;
SQL
# No cleanup mutation to financial history. Disposable CI shutdown follows.
