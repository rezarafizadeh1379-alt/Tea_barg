begin;

-- Add durable per-account product lists. Existing account and order data is untouched.
create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index if not exists user_favorites_product_id_idx
  on public.user_favorites (product_id);

create table if not exists public.user_cart_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 50),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.user_favorites enable row level security;
alter table public.user_cart_items enable row level security;

drop policy if exists "Users manage own favorites" on public.user_favorites;
create policy "Users manage own favorites" on public.user_favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users manage own cart items" on public.user_cart_items;
create policy "Users manage own cart items" on public.user_cart_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.user_favorites, public.user_cart_items from anon;
grant select, insert, update, delete on public.user_favorites, public.user_cart_items to authenticated;
grant all on public.user_favorites, public.user_cart_items to service_role;

-- Remove anonymous SQL privileges from account data; the API uses the service role
-- after validating the caller's Supabase access token and owner ID.
revoke all on public.user_profiles, public.user_addresses from anon;

-- Keep user-owned policies while avoiding repeated auth.uid() evaluation per row.
drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items
  for select to authenticated using (exists (
    select 1 from public.orders
    where orders.id = order_items.order_id
      and orders.user_id = (select auth.uid())
  ));

drop policy if exists "Users manage own addresses" on public.user_addresses;
create policy "Users manage own addresses" on public.user_addresses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile" on public.user_profiles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Users insert own profile" on public.user_profiles;
create policy "Users insert own profile" on public.user_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile" on public.user_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A secure, idempotent transaction inserts the order and every line together.
alter table public.orders add column if not exists idempotency_key uuid;
create unique index if not exists orders_user_idempotency_key_idx
  on public.orders (user_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.create_account_order(
  p_user_id uuid,
  p_address_id bigint,
  p_idempotency_key uuid,
  p_items jsonb,
  p_subtotal numeric,
  p_discount numeric,
  p_shipping_cost numeric default 0
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_address jsonb;
  v_order public.orders%rowtype;
  v_order_id bigint;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_product_id bigint;
  v_quantity integer;
  v_unit_price numeric(12,2);
  v_product_name text;
  v_items jsonb := '[]'::jsonb;
begin
  if p_user_id is null or p_address_id is null or p_idempotency_key is null then
    raise exception 'order identity and address are required' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception 'invalid order items' using errcode = '22023';
  end if;
  if p_subtotal < 0 or p_discount < 0 or p_shipping_cost < 0 then
    raise exception 'invalid order totals' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'full_name', a.full_name, 'mobile', a.mobile, 'address', a.address,
    'province', a.province, 'city', a.city, 'postal_code', a.postal_code
  ) into v_address
  from public.user_addresses a
  where a.id = p_address_id and a.user_id = p_user_id;
  if v_address is null then
    raise exception 'address not found' using errcode = '22023';
  end if;

  -- Resolve product identity and availability in the same transaction. Prices are
  -- calculated by the trusted API's active-discount service and passed in p_items.
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::bigint;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric(12,2);
    if v_quantity < 1 or v_quantity > 50 or v_unit_price < 0 then
      raise exception 'invalid order line' using errcode = '22023';
    end if;
    select p.name into v_product_name
    from public.products p
    where p.id = v_product_id and p.active = true and p.stock >= v_quantity
    for update;
    if v_product_name is null then
      raise exception 'product unavailable or stock insufficient' using errcode = '22023';
    end if;
    v_total := v_total + v_unit_price * v_quantity;
  end loop;

  insert into public.orders (
    user_id, status, payment_status, subtotal, discount, shipping_cost,
    total, shipping_address, idempotency_key
  ) values (
    p_user_id, 'pending', 'unpaid', p_subtotal, p_discount,
    p_shipping_cost, v_total + p_shipping_cost, v_address, p_idempotency_key
  ) on conflict (user_id, idempotency_key) where idempotency_key is not null do nothing
  returning * into v_order;

  if v_order.id is null then
    select * into v_order from public.orders
    where user_id = p_user_id and idempotency_key = p_idempotency_key;
    if v_order.id is null then
      raise exception 'order retry conflict' using errcode = '40001';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', oi.product_id, 'name', oi.product_name, 'unit_price', oi.unit_price,
      'quantity', oi.quantity, 'line_total', oi.line_total
    ) order by oi.id), '[]'::jsonb) into v_items
    from public.order_items oi where oi.order_id = v_order.id;
    return jsonb_build_object(
      'id', v_order.id, 'status', v_order.status, 'total', v_order.total,
      'total_amount', v_order.total, 'shipping_address', v_order.shipping_address,
      'created_at', v_order.created_at, 'items', v_items, 'replayed', true
    );
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::bigint;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric(12,2);
    select p.name into v_product_name from public.products p where p.id = v_product_id;
    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
    values (v_order.id, v_product_id, v_product_name, v_unit_price, v_quantity);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', oi.product_id, 'name', oi.product_name, 'unit_price', oi.unit_price,
    'quantity', oi.quantity, 'line_total', oi.line_total
  ) order by oi.id), '[]'::jsonb) into v_items
  from public.order_items oi where oi.order_id = v_order.id;
  return jsonb_build_object(
    'id', v_order.id, 'status', v_order.status, 'total', v_order.total,
    'total_amount', v_order.total, 'shipping_address', v_order.shipping_address,
    'created_at', v_order.created_at, 'items', v_items, 'replayed', false
  );
end;
$function$;

revoke all on function public.create_account_order(uuid, bigint, uuid, jsonb, numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.create_account_order(uuid, bigint, uuid, jsonb, numeric, numeric, numeric) to service_role;

-- This trigger only reads/writes NEW.updated_at; an empty search path is safe.
alter function public.set_updated_at() set search_path = '';

commit;
