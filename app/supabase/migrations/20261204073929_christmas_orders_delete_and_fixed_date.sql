-- Keep the audit trail and mail receipts; hide removed orders and stop reminders.
-- Release the number so a deleted test does not block a real order.
alter table public.christmas_store_orders drop constraint christmas_store_orders_state_check;
alter table public.christmas_store_orders add constraint christmas_store_orders_state_check check (state in ('open','collected','cancelled','deleted'));
alter table public.christmas_store_orders drop constraint christmas_store_orders_store_season_order_number_key;
create unique index christmas_orders_active_number on public.christmas_store_orders(store,season,order_number) where state<>'deleted';

create or replace function public.save_christmas_store_order(p_id uuid,p_revision integer,p_action text,p_data jsonb,p_actor text)
returns public.christmas_store_orders language plpgsql security invoker set search_path='' as $$
declare r public.christmas_store_orders; next_state text; mail_changed boolean; stamp timestamptz:=now();
begin
  if length(trim(p_actor))=0 or p_action not in ('save','collect','reopen','cancel','delete') then raise exception 'INVALID'; end if;
  if p_action='save' and (p_data->>'date') !~ '^20[0-9]{2}-12-24$' then raise exception 'INVALID_DATE'; end if;
  select * into r from public.christmas_store_orders where id=p_id for update;
  if not found then
    if p_revision<>0 or p_action<>'save' then raise exception 'NOT_FOUND'; end if;
    insert into public.christmas_store_orders(id,store,season,order_number,fulfilment_date,data,events)
      values(p_id,p_data->>'store',extract(year from (p_data->>'date')::date)::integer,p_data->>'orderNumber',(p_data->>'date')::date,p_data,
        jsonb_build_array(jsonb_build_object('at',stamp,'actor',p_actor,'action','Aangemaakt')))
      returning * into r;
    return r;
  end if;
  if r.state='deleted' then
    if p_action='delete' and p_data->>'confirmOrderNumber'=r.order_number then return r; end if;
    raise exception 'DELETED';
  end if;
  if p_action='delete' and (p_data->>'confirmOrderNumber') is distinct from r.order_number then raise exception 'CONFIRM_DELETE'; end if;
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
    next_state:=case p_action when 'collect' then 'collected' when 'cancel' then 'cancelled' when 'delete' then 'deleted' else 'open' end;
    if r.state=next_state then return r; end if;
    if p_action='collect' and r.state<>'open' then raise exception 'CANCELLED'; end if;
    update public.christmas_store_orders set state=next_state,revision=r.revision+1,updated_at=stamp,
      events=r.events||jsonb_build_array(jsonb_build_object('at',stamp,'actor',p_actor,'action',case p_action when 'collect' then 'Opgehaald / geleverd' when 'cancel' then 'Geannuleerd' when 'delete' then 'Verwijderd uit bestellijst' else 'Weer opengezet' end))
      where id=p_id returning * into r;
  end if;
  return r;
end; $$;
revoke all on function public.save_christmas_store_order(uuid,integer,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.save_christmas_store_order(uuid,integer,text,jsonb,text) to service_role;

