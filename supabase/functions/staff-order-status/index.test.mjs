import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// Exercise the real handler with only the Supabase wrapper and Deno listener mocked.
// This is a local contract test, not a substitute for Supabase integration tests.
const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const stubbed = source.replace('import { withSupabase } from "npm:@supabase/server";',
  'const withSupabase = (_options, handler) => handler; const Deno = { serve() {} };');
const js = stripTypeScriptTypes(stubbed + '\nexport { handleStaffRequest };');
const { handleStaffRequest } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const id = '10000000-0000-4000-8000-000000000001';
const actor = '10000000-0000-4000-8000-000000000002';
const valid = { orderId: id, status: 'accepted', note: 'Confirmed availability' };
function harness(role = 'catalog_admin') {
  const calls = [];
  const ctx = { jwtClaims: { sub: actor, app_metadata: { role, country_code: 'LB' } },
    supabaseAdmin: { rpc: async (...args) => { calls.push(args); return { data: { ok: true }, error: null }; } } };
  const call = raw => handleStaffRequest(new Request('https://example.invalid/staff-order-status', {
    method: 'POST', body: raw, headers: { 'Content-Type': 'application/json' },
  }), ctx);
  return { calls, call };
}
for (const raw of ['null', '[]', '"text"', '42', 'true', '{']) {
  test(`reject invalid JSON object: ${raw}`, async () => {
    const { calls, call } = harness();
    const response = await call(raw);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Invalid request body' });
    assert.equal(calls.length, 0);
  });
}
test('valid request forwards trusted staff and country, ignoring untrusted overrides', async () => {
  const { calls, call } = harness();
  const response = await call(JSON.stringify({ ...valid, country_code: 'EG', actor_id: id }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [['record_staff_order_status', {
    p_country_code: 'LB', p_order_id: id, p_actor_id: actor,
    p_new_status: 'accepted', p_note: valid.note,
  }]]);
});
test('non-staff cannot reach RPC', async () => {
  const { calls, call } = harness('customer');
  assert.equal((await call(JSON.stringify(valid))).status, 403);
  assert.equal(calls.length, 0);
});
