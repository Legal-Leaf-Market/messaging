import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {canonical,handleAssignmentFeed} from '../supabase/functions/hoc-assignment-feed/core.mjs';
const driver='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',source='00000000-0000-4000-8000-000000000003';
const secret='ab'.repeat(32),now=()=>1767000000000,ts=String(now()/1000);
function request({id=driver,signFor=id,stamp=ts,method='POST',extra={}}={}){
 const signature=createHmac('sha256',Buffer.from(secret,'hex')).update(canonical(signFor,stamp)).digest('hex');
 return new Request('https://courier.example.test/functions/v1/hoc-assignment-feed',{method,headers:{'x-hoc-timestamp':stamp,'x-hoc-signature':signature},...(method==='POST'?{body:JSON.stringify({driverId:id,...extra})}:{})});
}
const row={sourceId:source,sourceRef:'private-line:courier:'+source,serviceLine:'confidential_courier',status:'assigned',needBy:null,stopsTotal:2,stopsDone:0};
test('scoped signature passes and projection drops all private fields',async()=>{
 const r=await handleAssignmentFeed(request(),{secret,enabled:true,now,loadAssignments:async id=>{assert.equal(id,driver);return [{...row,address:'private',title:'private',track_token:'private'}]}});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{assignments:[row]});
});
test('disabled, stale, tampered identity, extra request and wrong method never read database',async()=>{
 const cases=[[request(),false,503],[request({stamp:String(now()/1000-61)}),true,401],[request({id:other,signFor:driver}),true,401],[request({extra:{orgId:other}}),true,400],[request({method:'GET'}),true,405]];
 for(const [req,enabled,status] of cases){const r=await handleAssignmentFeed(req,{secret,enabled,now,loadAssignments:async()=>assert.fail('must not read')});assert.equal(r.status,status);}
});
test('invalid upstream projection fails safely',async()=>{
 const r=await handleAssignmentFeed(request(),{secret,enabled:true,now,loadAssignments:async()=>[{...row,status:'dispatching'}]});
 assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'Unavailable'});
});
