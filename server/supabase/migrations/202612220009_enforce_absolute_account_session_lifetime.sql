begin;

create table if not exists public.account_auth_sessions (
  session_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create index if not exists account_auth_sessions_user_expires_idx
  on public.account_auth_sessions (user_id, expires_at)
  where revoked_at is null;

alter table public.account_auth_sessions enable row level security;
revoke all on public.account_auth_sessions from public, anon, authenticated;
grant all on public.account_auth_sessions to service_role;

create or replace function public.account_session_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.account_auth_sessions s
    where s.session_id = (select auth.jwt() ->> 'session_id')
      and s.user_id = (select auth.uid())
      and s.revoked_at is null
      and s.expires_at > statement_timestamp()
  );
$function$;

revoke all on function public.account_session_is_active() from public, anon;
grant execute on function public.account_session_is_active() to authenticated, service_role;

drop policy if exists "Users read own profile" on public.user_profiles;
create policy "Users read own profile" on public.user_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users insert own profile" on public.user_profiles;
create policy "Users insert own profile" on public.user_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users update own profile" on public.user_profiles;
create policy "Users update own profile" on public.user_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()))
  with check (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users manage own addresses" on public.user_addresses;
create policy "Users manage own addresses" on public.user_addresses
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()))
  with check (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users manage own favorites" on public.user_favorites;
create policy "Users manage own favorites" on public.user_favorites
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()))
  with check (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users manage own cart items" on public.user_cart_items;
create policy "Users manage own cart items" on public.user_cart_items
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()))
  with check (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.account_session_is_active()));

drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items
  for select to authenticated
  using ((select public.account_session_is_active()) and exists (
    select 1 from public.orders
    where orders.id = order_items.order_id
      and orders.user_id = (select auth.uid())
  ));

drop policy if exists "Users read own profile avatars" on storage.objects;
create policy "Users read own profile avatars" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_session_is_active())
  );

drop policy if exists "Users upload own profile avatars" on storage.objects;
create policy "Users upload own profile avatars" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_session_is_active())
  );

drop policy if exists "Users update own profile avatars" on storage.objects;
create policy "Users update own profile avatars" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_session_is_active())
  )
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_session_is_active())
  );

drop policy if exists "Users delete own profile avatars" on storage.objects;
create policy "Users delete own profile avatars" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_session_is_active())
  );

commit;
