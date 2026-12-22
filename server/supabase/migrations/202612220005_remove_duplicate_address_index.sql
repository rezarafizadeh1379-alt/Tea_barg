begin;

-- The existing account migration already has user_addresses_one_default_idx.
drop index if exists public.user_addresses_one_default_per_user_idx;

commit;
