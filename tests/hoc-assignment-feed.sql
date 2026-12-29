-- Run ONLY against fresh disposable tests/pg.sh DB after setup-hoc-assignment-feed.sql.
begin;
insert into public.cc_orgs(id,name) values ('20000000-0000-4000-8000-000000000001','Synthetic office'),('20000000-0000-4000-8000-000000000002','Unrelated office');
insert into public.cc_nda_acceptances(user_id,version,body_sha256,typed_name)
 select m.user_id,v.version,repeat('a',64),'Synthetic Operator' from public.cc_members m join public.profiles p on p.id=m.user_id cross join public.cc_nda_versions v where p.username='jake' and v.is_current;
insert into public.cc_hoc_driver_links(hoc_driver_id,courier_user_id,enabled)
 select '10000000-0000-4000-8000-000000000001',id,true from public.profiles where username='jake';
insert into public.cc_orders(id,org_id,driver_id,status,title,notes)
 select '30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',id,'assigned','SENSITIVE TITLE','SENSITIVE NOTES' from public.profiles where username='jake';
insert into public.cc_orders(id,org_id,driver_id,status,title)
 select '30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',id,'assigned','UNLINKED' from public.profiles where username='jake';
insert into public.cc_orders(id,org_id,driver_id,status,title)
 select '30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001',id,'assigned','OTHER DRIVER' from public.profiles where username='terry';
insert into public.cc_hoc_order_links(order_id,org_id,enabled) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',true),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001',true);
insert into public.cc_stops(order_id,seq,kind,place_name,address)
 values ('30000000-0000-4000-8000-000000000001',1,'pickup','SECRET PLACE','SECRET ADDRESS');
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.cc_hoc_assignment_feed('10000000-0000-4000-8000-000000000001');
 if jsonb_array_length(r)<>1 or r->0->>'sourceId'<>'30000000-0000-4000-8000-000000000001' or (r->0->>'stopsTotal')::int<>1 or r::text like '%SECRET%' or r::text like '%SENSITIVE%' then raise exception 'scope/minimization failed';end if;
 if public.cc_hoc_assignment_feed('10000000-0000-4000-8000-000000000002')<>'[]'::jsonb then raise exception 'unlinked identity failed';end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
 begin perform public.cc_hoc_assignment_feed('10000000-0000-4000-8000-000000000001');raise exception 'authenticated unexpectedly allowed';exception when insufficient_privilege then null;end;
 begin perform * from public.cc_hoc_driver_links;raise exception 'mapping unexpectedly readable';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.cc_hoc_driver_links set enabled=false;
set local role service_role;
do $$ begin if public.cc_hoc_assignment_feed('10000000-0000-4000-8000-000000000001')<>'[]'::jsonb then raise exception 'revoked driver failed';end if;end $$;
reset role;
update public.cc_hoc_driver_links set enabled=true;
update public.cc_nda_versions set is_current=false;
set local role service_role;
do $$ begin if public.cc_hoc_assignment_feed('10000000-0000-4000-8000-000000000001')<>'[]'::jsonb then raise exception 'expired NDA failed';end if;end $$;
reset role;
rollback;
