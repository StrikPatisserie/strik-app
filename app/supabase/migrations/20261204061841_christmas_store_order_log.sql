-- Private order log; authenticated application routes enforce shop access.
create table public.christmas_store_orders (
  id uuid primary key,
  store text not null check (store in ('ziekerstraat','heyendaal','daalseweg','lent')),
  season integer not null check (season between 2000 and 2099),
  order_number text not null,
  fulfilment_date date not null,
  state text not null default 'open' check (state in ('open','collected','cancelled')),
  revision integer not null default 1,
  mail_revision integer not null default 1,
  data jsonb not null,
  events jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store,season,order_number),
  check (jsonb_typeof(data)='object' and jsonb_typeof(events)='array')
);
create index christmas_orders_store_date on public.christmas_store_orders(season,store,fulfilment_date,id);
create index christmas_orders_reminder_date on public.christmas_store_orders(fulfilment_date) where state='open';
create table public.christmas_store_mail (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.christmas_store_orders(id),
  revision integer not null,
  snapshot jsonb not null,
  status text not null default 'PENDING' check (status in ('PENDING','SENDING','SENT','FAILED','UNCERTAIN')),
  attempts integer not null default 0,
  last_attempt_at timestamptz,
  sent_at timestamptz,
  last_error text,
  unique(order_id,revision)
);
alter table public.christmas_store_orders enable row level security;
alter table public.christmas_store_mail enable row level security;
revoke all on public.christmas_store_orders,public.christmas_store_mail from public,anon,authenticated;
grant select,insert,update,delete on public.christmas_store_orders,public.christmas_store_mail to service_role;

create function public.save_christmas_store_order(p_id uuid,p_revision integer,p_action text,p_data jsonb,p_actor text)
returns public.christmas_store_orders language plpgsql security invoker set search_path='' as $$
declare r public.christmas_store_orders; next_state text; mail_changed boolean; stamp timestamptz:=now();
begin
  if length(trim(p_actor))=0 or p_action not in ('save','collect','reopen','cancel') then raise exception 'INVALID'; end if;
  select * into r from public.christmas_store_orders where id=p_id for update;
  if not found then
    if p_revision<>0 or p_action<>'save' then raise exception 'NOT_FOUND'; end if;
    insert into public.christmas_store_orders(id,store,season,order_number,fulfilment_date,data,events)
      values(p_id,p_data->>'store',extract(year from (p_data->>'date')::date)::integer,p_data->>'orderNumber',(p_data->>'date')::date,p_data,
        jsonb_build_array(jsonb_build_object('at',stamp,'actor',p_actor,'action','Aangemaakt')))
      returning * into r;
    return r;
  end if;
  -- Safe retry after a response was lost; creates never overwrite existing orders.
  if p_revision=0 and p_action='save' and r.data=p_data then return r; end if;
  if r.revision<>p_revision then raise exception 'CONFLICT'; end if;
  if exists(select 1 from public.christmas_store_mail where order_id=p_id and status='SENDING' and last_attempt_at>stamp-interval '10 minutes') then raise exception 'MAILING'; end if;
  if p_action='save' then
    if r.state='cancelled' then raise exception 'CANCELLED'; end if;
    mail_changed := (r.data - array['paid','amountCents','notes','enteredBy','phone']) is distinct from (p_data - array['paid','amountCents','notes','enteredBy','phone']);
    update public.christmas_store_orders set
      store=p_data->>'store',season=extract(year from (p_data->>'date')::date)::integer,order_number=p_data->>'orderNumber',fulfilment_date=(p_data->>'date')::date,
      data=p_data,revision=r.revision+1,mail_revision=r.mail_revision+case when mail_changed then 1 else 0 end,updated_at=stamp,
      events=r.events||jsonb_build_array(jsonb_build_object('at',stamp,'actor',p_actor,'action','Gegevens gewijzigd'))
      where id=p_id returning * into r;
  else
    next_state:=case p_action when 'collect' then 'collected' when 'cancel' then 'cancelled' else 'open' end;
    if r.state=next_state then return r; end if;
    if p_action='collect' and r.state<>'open' then raise exception 'CANCELLED'; end if;
    update public.christmas_store_orders set state=next_state,revision=r.revision+1,updated_at=stamp,
      events=r.events||jsonb_build_array(jsonb_build_object('at',stamp,'actor',p_actor,'action',case p_action when 'collect' then 'Opgehaald / geleverd' when 'cancel' then 'Geannuleerd' else 'Weer opengezet' end))
      where id=p_id returning * into r;
  end if;
  return r;
end; $$;
revoke all on function public.save_christmas_store_order(uuid,integer,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.save_christmas_store_order(uuid,integer,text,jsonb,text) to service_role;

-- Locks the order and mail together, preventing concurrent cron jobs or edits from
-- sending an outdated snapshot. The existing transport deduplicates by mail UUID.
create function public.claim_christmas_store_reminders()
returns setof public.christmas_store_mail language plpgsql security invoker set search_path='' as $$
declare r public.christmas_store_orders; job public.christmas_store_mail; local_now timestamp:=now() at time zone 'Europe/Amsterdam';
begin
  if local_now::time < time '16:00' then return; end if;
  update public.christmas_store_mail set status='FAILED',last_error='Verzendpoging onderbroken; wordt opnieuw gecontroleerd.' where status='SENDING' and last_attempt_at<now()-interval '10 minutes';
  for r in select o.* from public.christmas_store_orders o
    where o.fulfilment_date=local_now::date+1 and o.state='open' and o.data->>'emailConsent'='true' and coalesce(o.data->>'email','')<>''
    and not exists(select 1 from public.christmas_store_mail m where m.order_id=o.id and m.revision=o.mail_revision
      and (m.status in ('SENT','SENDING','UNCERTAIN') or m.attempts>=8 or m.last_attempt_at>now()-interval '5 minutes'))
    order by o.created_at,o.id limit 20 for update of o skip locked
  loop
    insert into public.christmas_store_mail(order_id,revision,snapshot) values(r.id,r.mail_revision,r.data) on conflict(order_id,revision) do nothing;
    update public.christmas_store_mail set status='SENDING',attempts=attempts+1,last_attempt_at=now(),last_error=null
      where order_id=r.id and revision=r.mail_revision and status in ('PENDING','FAILED') and attempts<8 returning * into job;
    if found then return next job; end if;
  end loop;
end; $$;
revoke all on function public.claim_christmas_store_reminders() from public,anon,authenticated;
grant execute on function public.claim_christmas_store_reminders() to service_role;
