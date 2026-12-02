-- Transactional smoke test: no orders, allocations, mail, or test batches survive.
-- Run during an active Sint season with a future pickup date.
-- May run after the migration, or inside its transaction as a release check.
do $$
declare
  v_key uuid := gen_random_uuid();
  v_product uuid;
  v_order uuid;
  v_batch uuid;
  v_lines jsonb;
  v_before jsonb;
  v_after jsonb;
  v_total integer;
  v_year integer;
  v_date date;
  v_production_date date;
begin
  begin
    select year into strict v_year from public.holiday_seasons where season = 'sint' and state = 'active';
    v_date := make_date(v_year, 12, 5);
    if extract(dow from v_date) = 0 then v_date := v_date - 1; end if;
    select id into strict v_product from public.letter_products
      where code = 'SPUIT-PUUR-GROOT-S' and active = true;
    select day::date into strict v_production_date
    from generate_series(v_date - 30, v_date - 1, interval '1 day') day
    where not exists (select 1 from public.letter_production_batches b where b.season = v_year and b.production_date = day::date)
    order by day desc limit 1;
    insert into public.letter_production_batches (season, production_date, minimum_lead_days, order_deadline_at)
      values (v_year, v_production_date, 1, now() + interval '1 day') returning id into v_batch;
    v_lines := jsonb_build_array(
      jsonb_build_object('product_id', v_product, 'quantity', 4, 'logo', false),
      jsonb_build_object('product_id', v_product, 'quantity', 2, 'logo', false, 'special_requests', jsonb_build_array('vegan')),
      jsonb_build_object('product_id', v_product, 'quantity', 3, 'logo', false, 'special_requests', jsonb_build_array('glutenvrij')),
      jsonb_build_object('product_id', v_product, 'quantity', 1, 'logo', true, 'logo_path', v_key::text || '/3.png', 'special_requests', jsonb_build_array('vegan', 'glutenvrij')),
      jsonb_build_object('product_id', v_product, 'quantity', 2, 'logo', false, 'special_requests', jsonb_build_array('lactosevrij', 'notenvrij')),
      jsonb_build_object('product_id', v_product, 'quantity', 1, 'logo', true, 'logo_path', v_key::text || '/5.jpg')
    );
    v_order := public.letter_create_online_checkout(v_key, 'Test bijzondere wensen', 'test@example.invalid', '0612345678', v_date, 'lent', v_lines, 'Afhalen na 14:00', true);

    if (select count(*) from public.letter_order_items where order_id = v_order) <> 6
      or (select sum(quantity) from public.letter_order_items where order_id = v_order) <> 13
      then raise exception 'Regels samengevoegd of verkeerde aantallen'; end if;
    if not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 4 and notes = '' and not logo)
      or not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 2 and notes = 'vegan' and not logo)
      or not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 3 and notes = 'glutenvrij' and not logo)
      or not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 1 and notes = 'glutenvrij · vegan' and logo_storage_path = v_key::text || '/3.png')
      or not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 2 and notes = 'notenvrij · lactosevrij')
      or not exists (select 1 from public.letter_order_items where order_id = v_order and quantity = 1 and notes = '' and logo_storage_path = v_key::text || '/5.jpg')
      then raise exception 'Wens, foto of aantal ontbreekt op individuele regel'; end if;
    if (select sum(a.planned_quantity) from public.letter_production_allocations a join public.letter_order_items i on i.id = a.order_item_id where i.order_id = v_order) is distinct from 13
      then raise exception 'Productieplanning mist regels'; end if;
    select sum(quantity * (unit_price_cents + logo_price_cents)) + 13 * 25 into v_total
      from public.letter_order_items where order_id = v_order;
    if (select count(*) from public.letter_mail_outbox m where m.order_id = v_order
      and (m.payload ->> 'total_cents')::integer = v_total
      and exists (select 1 from jsonb_array_elements(m.payload -> 'items') item where item ->> 'notes' = 'glutenvrij · vegan' and item ->> 'logo_storage_path' = v_key::text || '/3.png')
      and m.payload ->> 'gift_wrap' = 'true') <> 2
      then raise exception 'Mailkopieën missen wensen, foto of prijs'; end if;

    select jsonb_agg(payload order by template) into v_before from public.letter_mail_outbox where order_id = v_order;
    if public.letter_create_online_checkout(v_key, 'Andere naam', 'test@example.invalid', '0612345678', v_date, 'lent', '[]', 'Anders', false) <> v_order
      then raise exception 'Herhaalverzoek maakt een nieuwe order'; end if;
    if public.letter_create_online_checkout(v_key, 'Andere naam', 'test@example.invalid', '0612345678', v_date, 'lent', '[]', 'Anders') <> v_order
      then raise exception 'Oude aanroep maakt een nieuwe order'; end if;
    select jsonb_agg(payload order by template) into v_after from public.letter_mail_outbox where order_id = v_order;
    if v_before is distinct from v_after then raise exception 'Herhaalverzoek wijzigt mailkopie'; end if;

    begin
      perform public.letter_create_online_checkout(gen_random_uuid(), 'Test ongeldig', 'test@example.invalid', '0612345678', v_date, 'lent',
        jsonb_build_array(jsonb_build_object('product_id', v_product, 'quantity', 1, 'special_requests', jsonb_build_array('onbekend'))), '');
      raise exception 'Ongeldige wens werd geaccepteerd';
    exception when raise_exception then
      if sqlerrm <> 'Ongeldige bijzondere wensen' then raise; end if;
    end;
    -- Roll back the nested block, including outbox rows, before any worker can see it.
    raise exception using errcode = 'PZ001', message = 'Smoke test passed; discard fixtures';
  exception when sqlstate 'PZ001' then null;
  end;
  if exists (select 1 from public.letter_orders where request_key = v_key) then
    raise exception 'Testbestelling bleef achter';
  end if;
end;
$$;
