import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransitionCustomerOrder } from '../src/order-workflow.ts';
const rules = { awaiting_payment: [], payment_pending: [], paid: [], awaiting_supplier_confirmation: ['partially_accepted','accepted','cancelled'], partially_accepted: ['accepted','cancelled','refund_required'], accepted: ['fulfilling','cancelled'], fulfilling: ['fulfilled','refund_required'], fulfilled: ['refund_required','partially_refunded'], cancelled: [], refund_required: [], partially_refunded: [], refunded: [] };
for (const [current, allowed] of Object.entries(rules)) for (const next of Object.keys(rules)) test(`${current} -> ${next}`, () => assert.equal(canTransitionCustomerOrder(current,next),allowed.includes(next)));
const invalid = ['constructor','__proto__','toString','hasOwnProperty','valueOf','unknown','',null,undefined,0,true,[],['accepted'],{toString(){return 'accepted'}},{toString(){throw new Error('must not coerce')}},Object.create(null),Symbol('accepted')];
for (const [i,current] of invalid.entries()) test(`invalid current ${i}`, () => assert.equal(canTransitionCustomerOrder(current,'fulfilling'),false));
for (const [i,next] of invalid.entries()) test(`invalid next ${i}`, () => assert.equal(canTransitionCustomerOrder('accepted',next),false));
