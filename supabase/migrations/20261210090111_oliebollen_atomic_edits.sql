-- Commit the order, optional move and durable mail consent/receipt together.
-- Only the authenticated application server may call this function.
create or replace function public.oliebollen_save_edit(p_documents jsonb, p_actor uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare doc jsonb; current_value jsonb; expected bigint; document_key text;
begin
  if jsonb_typeof(p_documents) is distinct from 'array' or jsonb_array_length(p_documents) not between 2 and 3 then
    raise exception 'Invalid edit documents' using errcode = '22023';
  end if;
  if (select count(distinct value->>'key') from jsonb_array_elements(p_documents)) <> jsonb_array_length(p_documents) then
    raise exception 'Duplicate edit documents' using errcode = '22023';
  end if;
  for doc in select value from jsonb_array_elements(p_documents) order by value->>'key' loop
    document_key := doc->>'key'; expected := (doc->>'expected')::bigint;
    if document_key is null or document_key !~ '^oliebollen:(orders:20[0-9]{2}:(lent|heyendaal|daalseweg|ziekerstraat)|edit:20[0-9]{2}:[0-9a-f-]{36})$'
       or expected is null or expected < 0 or jsonb_typeof(doc->'value') is distinct from 'object'
       or (doc->'value'->>'revision')::bigint is distinct from expected + 1 then
      raise exception 'Invalid edit document' using errcode = '22023';
    end if;
    select value into current_value from public.app_settings where key = document_key for update;
    if found then
      if coalesce((current_value->>'revision')::bigint, 0) <> expected then
        raise exception 'Edit revision conflict' using errcode = '40001';
      end if;
      update public.app_settings set value = doc->'value', updated_at = now(), updated_by = p_actor where key = document_key;
    else
      if expected <> 0 then raise exception 'Missing edit document' using errcode = '40001'; end if;
      insert into public.app_settings(key, value, updated_at, updated_by) values (document_key, doc->'value', now(), p_actor);
    end if;
  end loop;
end;
$$;
revoke all on function public.oliebollen_save_edit(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.oliebollen_save_edit(jsonb, uuid) to service_role;
