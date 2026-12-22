begin;

create unique index if not exists user_addresses_one_default_per_user_idx
  on public.user_addresses (user_id)
  where is_default = true;

create or replace function public.set_user_default_address(
  p_user_id uuid,
  p_address_id bigint
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if p_user_id is null or p_address_id is null then
    raise exception 'user and address are required' using errcode = '22023';
  end if;
  perform 1 from public.user_addresses
  where user_id = p_user_id
  order by id
  for update;
  if not exists (
    select 1 from public.user_addresses
    where id = p_address_id and user_id = p_user_id
  ) then
    return false;
  end if;
  update public.user_addresses
  set is_default = (id = p_address_id), updated_at = now()
  where user_id = p_user_id;
  return true;
end;
$function$;

create or replace function public.replace_account_cart(
  p_user_id uuid,
  p_items jsonb
) returns integer
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_item jsonb;
  v_product_id bigint;
  v_quantity integer;
  v_saved integer := 0;
begin
  if p_user_id is null or p_items is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 100 then
    raise exception 'invalid cart' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::bigint;
    v_quantity := (v_item->>'quantity')::integer;
    if v_product_id < 1 or v_quantity < 1 or v_quantity > 50 then
      raise exception 'invalid cart line' using errcode = '22023';
    end if;
    if (
      select count(*) from jsonb_array_elements(p_items) as entries(value)
      where entries.value->>'product_id' = v_item->>'product_id'
    ) > 1 then
      raise exception 'duplicate products in cart' using errcode = '22023';
    end if;
    perform 1 from public.products p
    where p.id = v_product_id and p.active = true and p.stock >= v_quantity
    for update;
    if not found then
      raise exception 'product unavailable or stock insufficient' using errcode = '22023';
    end if;
  end loop;
  delete from public.user_cart_items where user_id = p_user_id;
  insert into public.user_cart_items (user_id, product_id, quantity)
  select p_user_id, (item->>'product_id')::bigint, (item->>'quantity')::integer
  from jsonb_array_elements(p_items) item;
  get diagnostics v_saved = row_count;
  return v_saved;
end;
$function$;

revoke all on function public.set_user_default_address(uuid, bigint) from public, anon, authenticated;
grant execute on function public.set_user_default_address(uuid, bigint) to service_role;
revoke all on function public.replace_account_cart(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_account_cart(uuid, jsonb) to service_role;

commit;
