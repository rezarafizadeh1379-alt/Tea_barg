begin;

alter table public.user_addresses
  add column if not exists title text not null default 'آدرس';

commit;
