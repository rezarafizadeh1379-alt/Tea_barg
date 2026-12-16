begin;

alter table public.order_items enable row level security;

drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items
  for select to authenticated
  using (exists (
    select 1 from public.orders
    where orders.id = order_items.order_id
      and orders.user_id = auth.uid()
  ));

grant select on public.order_items to authenticated;
grant all on public.order_items to service_role;

commit;
