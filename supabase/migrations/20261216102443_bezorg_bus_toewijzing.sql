-- Publish both dated rounds with their existing optimistic versions in one transaction.
create function public.bezorg_bus_toewijzen(p_dag date, p_rondes jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  vorige integer;
  aantal integer;
begin
  if jsonb_array_length(p_rondes) <> 2 then
    raise exception 'Twee rondes nodig';
  end if;
  for item in select value from jsonb_array_elements(p_rondes) order by value->>'bus' loop
    vorige := (item->>'rev')::integer - 1;
    if vorige = 0 then
      insert into public.bezorg_ritten(dag,ronde,bezorger,versie,rit)
      values (p_dag,item->>'bus',(item#>>'{state,driver}')::uuid,1,item)
      on conflict (dag,ronde) do nothing;
    else
      update public.bezorg_ritten set bezorger=(item#>>'{state,driver}')::uuid,
        versie=vorige+1, rit=item
      where dag=p_dag and ronde=item->>'bus' and versie=vorige;
    end if;
    get diagnostics aantal = row_count;
    if aantal <> 1 then
      raise exception using errcode='40001', message='De rondes zijn gewijzigd';
    end if;
  end loop;
end;
$$;
revoke all on function public.bezorg_bus_toewijzen(date,jsonb) from public, anon, authenticated;
grant execute on function public.bezorg_bus_toewijzen(date,jsonb) to service_role;
