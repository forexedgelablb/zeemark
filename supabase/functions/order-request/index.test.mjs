import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// Exercise the real Edge handler with the Deno listener and RPC mocked.
// No network, real credentials, or Supabase data is used.
const source = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const stubbed = source
  .replace('import "jsr:@supabase/functions-js/edge-runtime.d.ts";', '')
  .replace('import { createClient } from "npm:@supabase/supabase-js@2";', `
let handle, mockResult, calls;
const Deno = { serve(handler) { handle = handler; }, env: { get() { return "synthetic"; } } };
const createClient = () => ({ rpc: async (...args) => { calls.push(args); return mockResult; } });
export function configure(result) { mockResult = result; calls = []; return calls; }
export function invoke(request) { return handle(request); }`);
const js = stripTypeScriptTypes(stubbed);
const { configure, invoke } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const key = 'synthetic-order-key-12345';
const productId = '10000000-0000-4000-8000-000000000001';
const payload = {
  countryCode: 'LB',
  customer: { name: 'Fixture Customer', email: 'fixture@example.com', phone: '+961000000' },
  shippingAddress: { line1: 'Fixture Street', city: 'Beirut' },
  lines: [{ productId, quantity: 1 }],
};
const conflict = 'Request key already used for a different order request';
const safeMessage = 'This request key was already used for a different order. Check your earlier request before submitting another.';
const call = () => invoke(new Request('https://example.invalid/order-request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'idempotency-key': key },
  body: JSON.stringify(payload),
}));

test('maps the specific database idempotency conflict to HTTP 409 and a safe customer message', async () => {
  const calls = configure({ data: null, error: { code: '22023', message: conflict } });
  const response = await call();
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: safeMessage, code: 'ORDER_REQUEST_CONFLICT' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'create_guest_order_request');
  assert.equal(calls[0][1].p_country_code, 'LB');
  assert.equal(calls[0][1].p_idempotency_key, key);
});
for (const error of [
  { code: '22023', message: 'Synthetic unrelated database failure' },
  { code: 'P0001', message: conflict },
]) {
  test('does not misclassify unrelated database failures as an idempotency conflict: ' + error.code, async () => {
    configure({ data: null, error });
    const response = await call();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'We could not save your request. Please try again.' });
  });
}
test('keeps the existing inventory conflict response distinct', async () => {
  configure({ data: null, error: { code: 'P0001', message: 'One or more products are no longer available' } });
  const response = await call();
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'A product in your cart is no longer available. Please refresh the catalogue.' });
});
test('preserves the existing successful request response and reference', async () => {
  const order = { id: '10000000-0000-4000-8000-000000000002', order_reference: 'ZM-LB-SYNTHETIC', total_minor: 150 };
  configure({ data: order, error: null });
  const response = await call();
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { order });
});

test('maps the real database country guard to a controlled client error', async () => {
  const calls = configure({ data: null, error: { code: 'P0001', message: 'Marketplace country does not match this database' } });
  const response = await invoke(new Request('https://example.invalid/order-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'idempotency-key': key },
    body: JSON.stringify({ ...payload, countryCode: 'EG' }),
  }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'This order cannot be placed in the selected marketplace.', code: 'MARKETPLACE_COUNTRY_MISMATCH' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].p_country_code, 'EG');
});
test('does not misclassify a different error code with similar country text', async () => {
  configure({ data: null, error: { code: 'XX000', message: 'Marketplace country does not match this database' } });
  const response = await call();
  assert.equal(response.status, 500);
});
