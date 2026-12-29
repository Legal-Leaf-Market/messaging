// No dependencies; Web Crypto works in Deno and Node. Scope the HMAC to this
// read-only endpoint, a 60-second time window and the verified HOC UUID.
const encoder=new TextEncoder();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hex=/^[0-9a-f]{64}$/;
const bytes=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
export const canonical=(id,timestamp)=>'hoc-assignment-feed:v1\n'+timestamp+'\n'+id;
const response=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function handleAssignmentFeed(req,{secret,enabled,loadAssignments,now=Date.now}){
 if(!enabled||typeof secret!=='string'||!hex.test(secret))return response({error:'Unavailable'},503);
 if(req.method!=='POST')return response({error:'Method not allowed'},405);
 try{
  const stamp=req.headers.get('x-hoc-timestamp'),sig=req.headers.get('x-hoc-signature');
  if(!stamp||!/^\d{10}$/.test(stamp)||Math.abs(Math.floor(now()/1000)-Number(stamp))>60||!sig||!hex.test(sig))return response({error:'Unauthorized'},401);
  const body=await req.text();if(body.length>200)return response({error:'Invalid request'},400);
  const data=JSON.parse(body);if(!data||Object.keys(data).length!==1||typeof data.driverId!=='string'||!uuid.test(data.driverId))return response({error:'Invalid request'},400);
  const key=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',key,bytes(sig),encoder.encode(canonical(data.driverId,stamp))))return response({error:'Unauthorized'},401);
  const rows=await loadAssignments(data.driverId);
  if(!Array.isArray(rows)||rows.length>100)throw Error();
  // SQL already returns a minimized projection. Explicitly reconstruct it
  // at the network boundary too, so an accidental upstream expansion cannot leak.
  const assignments=rows.map(x=>{
   if(!x||!uuid.test(x.sourceId)||x.sourceRef!=='private-line:courier:'+x.sourceId||x.serviceLine!=='confidential_courier'||!['assigned','in_progress'].includes(x.status)||!(x.needBy===null||typeof x.needBy==='string'&&Number.isFinite(Date.parse(x.needBy)))||!Number.isSafeInteger(x.stopsTotal)||!Number.isSafeInteger(x.stopsDone)||x.stopsDone<0||x.stopsTotal<x.stopsDone)throw Error();
   return {sourceRef:x.sourceRef,sourceId:x.sourceId,serviceLine:x.serviceLine,status:x.status,needBy:x.needBy,stopsTotal:x.stopsTotal,stopsDone:x.stopsDone};
  });
  return response({assignments});
 }catch{return response({error:'Unavailable'},503)}
}
