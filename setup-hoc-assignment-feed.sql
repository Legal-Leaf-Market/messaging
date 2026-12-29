-- Additive, disabled pending explicit per-driver and per-order grants.
-- This is a disposable-test migration until reviewed. No live grants or writes.
begin;
create table public.cc_hoc_driver_links (
 hoc_driver_id uuid primary key,
 courier_user_id uuid unique not null references public.cc_members(user_id) on delete cascade,
 enabled boolean not null default false,
 linked_at timestamptz not null default now()
);
create table public.cc_hoc_order_links (
 order_id uuid primary key references public.cc_orders(id) on delete cascade,
 org_id uuid not null references public.cc_orgs(id) on delete cascade,
 enabled boolean not null default false,
 linked_at timestamptz not null default now()
);
alter table public.cc_hoc_driver_links enable row level security;
alter table public.cc_hoc_order_links enable row level security;
revoke all on public.cc_hoc_driver_links,public.cc_hoc_order_links from public,anon,authenticated,service_role;

-- Service boundary. Explicitly linked active driver, current NDA, named
-- assignment and opted-in order/organization. No unclaimed offer, cargo,
-- addresses, notes, recipient, tracking token, identity or payment data.
create function public.cc_hoc_assignment_feed(p_hoc_driver_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x order by x->>'needBy' nulls last,x->>'sourceId'),'[]'::jsonb)
 from (
  select jsonb_build_object(
   'sourceRef','private-line:courier:'||o.id::text,'sourceId',o.id,
   'serviceLine','confidential_courier','status',o.status,'needBy',o.need_by,
   'stopsTotal',(select count(*) from public.cc_stops s where s.order_id=o.id),
   'stopsDone',(select count(*) from public.cc_stops s where s.order_id=o.id and s.status='done')
  ) x
  from public.cc_hoc_driver_links l
  join public.cc_members m on m.user_id=l.courier_user_id and m.active
  join public.cc_orders o on o.driver_id=m.user_id
  join public.cc_hoc_order_links g on g.order_id=o.id and g.org_id=o.org_id and g.enabled
  join public.cc_orgs org on org.id=g.org_id and org.active and org.kind='client'
  where l.hoc_driver_id=p_hoc_driver_id and l.enabled
    and m.role in ('driver','dispatcher','owner') and public.cc_nda_ok(m.user_id)
    and o.kind='courier' and o.status in ('assigned','in_progress')
  order by o.need_by nulls last,o.id limit 100
 ) q;
$$;
revoke all on function public.cc_hoc_assignment_feed(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cc_hoc_assignment_feed(uuid) to service_role;
commit;
