import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canDispatchSupplierOrder as gate } from '../src/order-workflow.ts';
const valid = {paymentStatus:'captured',supplierStatus:'approved',paymentTermsStatus:'approved',shipsToCountry:true,supportsDropshipping:true,stockConfirmed:true};
const flags=['shipsToCountry','supportsDropshipping','stockConfirmed'];
for(const paymentStatus of ['pending','authorized','captured','failed','voided']) for(const supplierStatus of ['approved','pending_review','paused','rejected']) for(const paymentTermsStatus of ['approved','pending_review','suspended','rejected']) for(const shipsToCountry of [true,false]) for(const supportsDropshipping of [true,false]) for(const stockConfirmed of [true,false]) {
  const input={paymentStatus,supplierStatus,paymentTermsStatus,shipsToCountry,supportsDropshipping,stockConfirmed};
  const expected=paymentStatus==='captured'&&supplierStatus==='approved'&&paymentTermsStatus==='approved'&&shipsToCountry&&supportsDropshipping&&stockConfirmed;
  test(JSON.stringify(input),()=>assert.equal(gate(input),expected));
}
for(const key of flags) for(const value of [undefined,null,0,1,'true','false','',{},[]]) test(`${key} invalid ${JSON.stringify(value)}`,()=>assert.equal(gate({...valid,[key]:value}),false));
for(const key of flags) test(`${key} missing`,()=>{const input={...valid};delete input[key];assert.equal(gate(input),false);});
for(const paymentStatus of ['refunded','partially_refunded','chargeback']) test(paymentStatus,()=>assert.equal(gate({...valid,paymentStatus}),false));
