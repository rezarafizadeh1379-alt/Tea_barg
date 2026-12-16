-- Hero banner settings and public image storage.
begin;

create table if not exists public.site_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select to anon, authenticated using (true);

drop policy if exists "Admins can manage site settings" on public.site_settings;
create policy "Admins can manage site settings"
  on public.site_settings for all to authenticated
  using (exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.role = 'admin' and a.active = true
  ))
  with check (exists (
    select 1 from public.admin_users a
    where a.user_id = auth.uid() and a.role = 'admin' and a.active = true
  ));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view site assets" on storage.objects;
create policy "Public can view site assets" on storage.objects
  for select to anon, authenticated using (bucket_id = 'site-assets');

drop policy if exists "Admins can upload site assets" on storage.objects;
create policy "Admins can upload site assets" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'site-assets' and exists (
      select 1 from public.admin_users a
      where a.user_id = auth.uid() and a.role = 'admin' and a.active = true
    )
  );

drop policy if exists "Admins can update site assets" on storage.objects;
create policy "Admins can update site assets" on storage.objects
  for update to authenticated using (
    bucket_id = 'site-assets' and exists (
      select 1 from public.admin_users a
      where a.user_id = auth.uid() and a.role = 'admin' and a.active = true
    )
  ) with check (
    bucket_id = 'site-assets' and exists (
      select 1 from public.admin_users a
      where a.user_id = auth.uid() and a.role = 'admin' and a.active = true
    )
  );

commit;
