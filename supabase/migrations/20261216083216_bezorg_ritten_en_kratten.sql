-- A dated round has one versioned snapshot. Every saved crate exchange remains
-- in its immutable event history, including after a later driver handover.
create table public.bezorg_ritten (
  dag date not null,
  ronde text not null,
  bezorger uuid references public.profiles(id) on delete set null,
  versie integer not null check (versie >= 1),
  rit jsonb not null check (jsonb_typeof(rit->'events') = 'array'),
  primary key (dag, ronde)
);
create index bezorg_ritten_bezorger_dag on public.bezorg_ritten(bezorger, dag);
alter table public.bezorg_ritten enable row level security;
revoke all on public.bezorg_ritten from public, anon, authenticated;
grant select,insert,update on public.bezorg_ritten to service_role;

create view public.bezorg_kratboek with (security_invoker=true) as
select r.dag, r.ronde, e->>'id' as id, (e->>'at')::bigint as tijd,
       e->>'name' as bezorger, e->>'locationKey' as plek,
       e->>'locationName' as naam, e->>'address' as adres,
       e->'delivered' as geleverd, e->'returned' as retour
from public.bezorg_ritten r cross join lateral jsonb_array_elements(r.rit->'events') e
where e->>'kind' = 'crates';

create view public.bezorg_kratsaldi with (security_invoker=true) as
select plek, (array_agg(naam order by tijd desc,id))[1] as naam,
       (array_agg(adres order by tijd desc,id))[1] as adres,
       array[sum((geleverd->>0)::int-(retour->>0)::int),
             sum((geleverd->>1)::int-(retour->>1)::int),
             sum((geleverd->>2)::int-(retour->>2)::int),
             sum((geleverd->>3)::int-(retour->>3)::int)] as saldo
from public.bezorg_kratboek group by plek;
revoke all on public.bezorg_kratboek,public.bezorg_kratsaldi from public, anon, authenticated;
grant select on public.bezorg_kratboek,public.bezorg_kratsaldi to service_role;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  requested_store text := new.raw_user_meta_data ->> 'store';
begin
  insert into public.profiles (
    id, email, full_name, role, store, permissions, active, avatar_url
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    case when requested_role in ('winkel', 'ijs', 'bakkerij', 'bezorger') then requested_role else 'medewerker' end,
    case
      when requested_role = 'winkel' and requested_store in ('ziekerstraat', 'heyendaal', 'daalseweg', 'lent') then requested_store
      when requested_role = 'winkel' then 'winkel'
      when requested_role = 'bezorger' then 'logistiek'
      when requested_role = 'ijs' then 'ijs'
      when requested_role = 'bakkerij' then 'bakkerij'
      else null
    end,
    '{}'::jsonb,
    false,
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = coalesce(nullif(excluded.full_name, ''), public.profiles.full_name),
    role = excluded.role,
    store = excluded.store,
    permissions = excluded.permissions,
    avatar_url = excluded.avatar_url;

  return new;
end;
$$;
