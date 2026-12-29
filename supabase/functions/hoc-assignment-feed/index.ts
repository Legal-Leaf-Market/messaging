import {handleAssignmentFeed} from './core.mjs';
// Deploy only after review into the existing Private Line backend, never HOC.
// Its service credential stays inside Private Line. JWT gateway verification
// must be disabled for this function only; the handler validates scoped HMAC.
Deno.serve((req: Request) => handleAssignmentFeed(req,{
 enabled:Deno.env.get('HOC_COURIER_BRIDGE_ENABLED')==='true',
 secret:Deno.env.get('HOC_COURIER_BRIDGE_SIGNING_KEY'),
 loadAssignments:async (driverId: string)=>{
  const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!key)throw Error();
  const r=await fetch(base.replace(/\/+$/,'')+'/rest/v1/rpc/cc_hoc_assignment_feed',{
   method:'POST',headers:{apikey:key,authorization:'Bearer '+key,'content-type':'application/json'},
   body:JSON.stringify({p_hoc_driver_id:driverId}),signal:AbortSignal.timeout(10000),redirect:'error'
  });
  if(!r.ok)throw Error();return r.json();
 }
}));
