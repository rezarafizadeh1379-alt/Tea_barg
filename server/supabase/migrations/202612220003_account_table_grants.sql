begin;

-- RLS does not apply to TRUNCATE. Remove the historical blanket grants from
-- browser roles and grant only row-level operations that have owner policies.
revoke all on public.user_profiles, public.user_addresses from anon, authenticated;
grant select, insert, update on public.user_profiles to authenticated;
grant select, insert, update, delete on public.user_addresses to authenticated;

commit;
