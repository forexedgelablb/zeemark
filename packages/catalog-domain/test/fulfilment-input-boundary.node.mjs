import test from 'node:test';
import assert from 'node:assert/strict';
import {canDispatchSupplierOrder,canReleaseSupplierSettlement} from '../src/order-workflow.ts';
const cases = [
 ['dispatch',canDispatchSupplierOrder,{paymentStatus:'captured',supplierStatus:'approved',paymentTermsStatus:'approved',shipsToCountry:true,supportsDropshipping:true,stockConfirmed:true}],
 ['settlement',canReleaseSupplierSettlement,{paymentStatus:'captured',supplierOrderStatus:'delivered',paymentTermsStatus:'approved',fundsCleared:true}],
];
for (const [name,gate,valid] of cases) {
 test(name+' valid own fields',()=>assert.equal(gate(valid),true));
 for (const input of [null,undefined,0,'',[],Object.create(valid),Object.assign([],valid)]) {
  test(name+' malformed or inherited input '+String(input),()=>assert.equal(gate(input),false));
 }
 for(const key of Object.keys(valid)) {
  const partial = Object.assign(Object.create({[key]:valid[key]}),valid); delete partial[key];
  test(name+' inherited '+key,()=>assert.equal(gate(partial),false));
 }
}
