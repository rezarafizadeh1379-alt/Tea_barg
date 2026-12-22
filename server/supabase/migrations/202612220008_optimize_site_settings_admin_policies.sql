begin;

-- Public read access already covers SELECT. Separate admin writes from that
-- policy so authenticated readers do not evaluate two permissive SELECT rules.
drop policy if exists "Admins can manage site settings" on public.site_settings;

create policy "Admins can insert site settings" on public.site_settings
  for insert to authenticated
  with check (exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.role = 'admin' and a.active = true
  ));

create policy "Admins can update site settings" on public.site_settings
  for update to authenticated
  using (exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.role = 'admin' and a.active = true
  ))
  with check (exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.role = 'admin' and a.active = true
  ));

create policy "Admins can delete site settings" on public.site_settings
  for delete to authenticated
  using (exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid()) and a.role = 'admin' and a.active = true
  ));

commit;
