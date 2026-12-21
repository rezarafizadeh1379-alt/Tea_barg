begin;

alter table public.product_brewing_profiles
  add column if not exists brewing_method text;

commit;
