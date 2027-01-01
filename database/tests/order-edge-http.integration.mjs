// Real Edge/Auth/PostgREST integration on the CI-only, disposable LB stack.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.RUNNER_OS, 'Linux');
assert.ok(!existsSync('supabase/.temp/project-ref'));
assert.match(readFileSync('supabase/config.toml','utf8'), /^project_id\s*=\s*"zeemark_full_schema_ci"$/m);
assert.ok(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT);
const cmd = (name, args, input) => execFileSync(name,args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe']});
assert.equal(cmd('docker',['context','show']).trim(),'default');
const db='supabase_db_zeemark_full_schema_ci';
const sql = source => cmd('docker',['exec','-i','-e','PGAPPNAME=zeemark_disposable_edge',db,'psql','-X','-w','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],source);
assert.equal(sql('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;'),readFileSync('expected-versions.txt','utf8'));
sql(`DO $$ BEGIN
 IF current_database() <> 'postgres' OR current_user <> 'postgres'
 OR inet_server_addr() IS NOT NULL OR private.zeemarkt_marketplace_country() IS DISTINCT FROM 'LB'
 OR EXISTS(SELECT FROM auth.users) OR EXISTS(SELECT FROM public.suppliers)
 OR EXISTS(SELECT FROM public.products) OR EXISTS(SELECT FROM public.orders)
 OR EXISTS(SELECT FROM public.payments) OR EXISTS(SELECT FROM public.financial_ledger_entries)
 THEN RAISE EXCEPTION 'Requires empty disposable LB database'; END IF;
 END $$;
 INSERT INTO public.suppliers(id,country_code,name,status) VALUES('10000000-0000-4000-8000-000000000001','LB','Synthetic supplier','approved');
 INSERT INTO public.categories(id,country_code,slug,name) VALUES('10000000-0000-4000-8000-000000000002','LB','ci-edge','Synthetic category');
 INSERT INTO public.products(id,country_code,supplier_id,supplier_product_ref,category_id,title,currency,supplier_cost_minor,review_status,availability,published_at,pricing_ready_at)
 VALUES('10000000-0000-4000-8000-000000000003','LB','10000000-0000-4000-8000-000000000001','ci-edge','10000000-0000-4000-8000-000000000002','Synthetic product','USD',1000,'approved','in_stock',now(),now());
 INSERT INTO public.product_price_rules(country_code,product_id,markup_basis_points,platform_fee_basis_points,customer_price_minor,currency)
 VALUES('LB','10000000-0000-4000-8000-000000000003',8500,0,1850,'USD');`);
const env = Object.fromEntries(cmd('supabase',['status','-o','env']).split('\n').map(s => s.match(/^([A-Z_]+)="?([^"\r\n]*)"?$/)).filter(Boolean).map(m=>[m[1],m[2]]));
const origin='http://127.0.0.1:54321';
assert.ok([origin,'http://localhost:54321'].includes(env.API_URL));
assert.ok(env.ANON_KEY && env.SERVICE_ROLE_KEY,'Missing local CLI test credentials');
// Local generated credentials remain in memory only; no response bodies or tokens logged.
async function request(path,body,token=env.ANON_KEY,key=env.ANON_KEY,extra={}) {
 assert.match(path,/^\/(auth|functions|rest)\/v1\//);
 const response=await fetch(origin+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{apikey:key,authorization:'Bearer '+token,'content-type':'application/json',...extra},body:JSON.stringify(body)});
 return {status:response.status,data:await response.json().catch(()=>null)};
}
function expectStatus(r,status,label) { assert.equal(r.status,status,label); }
async function user(role,country) {
 const email=randomUUID()+'@example.invalid', password=randomUUID()+'Aa1!';
 const created=await request('/auth/v1/admin/users',{email,password,email_confirm:true,app_metadata:{role,country_code:country}},env.SERVICE_ROLE_KEY,env.SERVICE_ROLE_KEY);
 expectStatus(created,200,'local admin create');
 assert.match(created.data?.id??'',/^[0-9a-f-]{36}$/);
 const login=await request('/auth/v1/token?grant_type=password',{email,password});
 expectStatus(login,200,'real Auth login');
 assert.ok(typeof login.data?.access_token==='string');
 return {id:created.data.id,token:login.data.access_token};
}
const admin=await user('catalog_admin','LB'), customer=await user('customer','LB'), foreign=await user('catalog_admin','EG'), revoked=await user('supplier_manager','LB');
const productId='10000000-0000-4000-8000-000000000003';
const payload={countryCode:'LB',customer:{name:'Synthetic Customer',email:'guest@example.invalid',phone:'+961000000'},shippingAddress:{line1:'Fixture Street',city:'Beirut'},lines:[{productId,quantity:1}]};
const idempotency='ci-edge-'+randomUUID();
const guest=(body=payload,key=idempotency)=>request('/functions/v1/order-request',body,env.ANON_KEY,env.ANON_KEY,{'idempotency-key':key});
const first=await guest();
expectStatus(first,201,'real guest order');
const order=first.data?.order;
assert.match(order?.id??'',/^[0-9a-f-]{36}$/);
assert.equal(Number(order.total_minor),1850);
assert.equal(order.status,'awaiting_supplier_confirmation');
const retry=await guest(); expectStatus(retry,201,'identical retry'); assert.equal(retry.data?.order?.id,order.id);
const conflict=await guest({...payload,lines:[{productId,quantity:2}]}); expectStatus(conflict,409,'conflicting retry'); assert.equal(conflict.data?.code,'ORDER_REQUEST_CONFLICT');
const wrong=await guest({...payload,countryCode:'EG'},'ci-eg-'+randomUUID());
expectStatus(wrong,400,'cross-country guest request must be rejected');
assert.equal(wrong.data?.code,'MARKETPLACE_COUNTRY_MISMATCH');
console.log('PASS real guest Edge order, retry and country boundary');
const staff=(token,status,extra={})=>request('/functions/v1/staff-order-status',{orderId:order.id,status,note:'Synthetic staff audit',...extra},token);
expectStatus(await staff(customer.token,'accepted'),403,'customer denied');
const cross=await staff(foreign.token,'accepted'); assert.ok([400,403,404].includes(cross.status),'foreign staff denied');
sql("UPDATE auth.users SET raw_app_meta_data = jsonb_set(raw_app_meta_data,'{role}',to_jsonb('customer'::text)) WHERE id = '"+revoked.id+"';");
const stale=await staff(revoked.token,'accepted'); assert.ok([400,403].includes(stale.status),'revoked staff JWT denied');
expectStatus(await staff(admin.token,'fulfilled'),400,'illegal transition denied');
for(const status of ['partially_accepted','accepted','fulfilling','fulfilled']){
 const result=await staff(admin.token,status,{countryCode:'EG',actorId:customer.id});
 expectStatus(result,200,'staff '+status);
 assert.equal(result.data?.result?.new_status,status);
}
const final=await guest(); expectStatus(final,201,'retry after fulfilment'); assert.equal(final.data?.order?.id,order.id); assert.equal(final.data?.order?.status,'fulfilled');
assert.equal(sql(`SELECT (
 (SELECT count(*) FROM public.orders)=1
 AND (SELECT count(*) FROM public.orders WHERE country_code='LB' AND status='fulfilled' AND total_minor=1850)=1
 AND (SELECT count(*) FROM public.order_items WHERE country_code='LB' AND quantity=1 AND retail_unit_price_minor=1850 AND supplier_unit_cost_minor=1000)=1
 AND (SELECT count(*) FROM public.order_status_events WHERE country_code='LB' AND actor_id='${admin.id}')=4
 AND (SELECT count(*) FROM public.order_status_events)=4
 AND NOT EXISTS(SELECT FROM public.payments)
 AND NOT EXISTS(SELECT FROM public.supplier_settlements)
 AND NOT EXISTS(SELECT FROM public.financial_ledger_entries)
 )::text;`).trim(),'true');
console.log('PASS real Auth, staff Edge authorization, audit chain and no financial effects');
