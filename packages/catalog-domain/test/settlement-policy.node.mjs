import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canReleaseSupplierSettlement as gate } from '../src/order-workflow.ts';
const statuses=['pending_confirmation','accepted','rejected','processing','shipped','delivered','cancelled','exception'];
const payments=['pending','authorized','captured','failed','voided'];
const terms=['approved','pending_review','suspended','rejected'];
for (const supplierOrderStatus of statuses) for (const paymentStatus of payments) for (const paymentTermsStatus of terms) for(const fundsCleared of [false,true]) {
  const input={supplierOrderStatus,paymentStatus,paymentTermsStatus,fundsCleared};
  const expected=supplierOrderStatus==='delivered' && paymentStatus==='captured' && paymentTermsStatus==='approved' && fundsCleared===true;
  test(JSON.stringify(input),()=>assert.equal(gate(input),expected));
}
for(const fundsCleared of [undefined,null,0,1,'true','false',{}]) test(`invalid cleared funds ${JSON.stringify(fundsCleared)}`,()=>assert.equal(gate({supplierOrderStatus:'delivered',paymentStatus:'captured',paymentTermsStatus:'approved',fundsCleared}),false));
for(const paymentStatus of ['refunded','chargeback']) test(paymentStatus,()=>assert.equal(gate({supplierOrderStatus:'delivered',paymentStatus,paymentTermsStatus:'approved',fundsCleared:true}),false));
