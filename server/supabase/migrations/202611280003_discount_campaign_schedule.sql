-- Homepage discount banner metadata and schedule.
begin;

alter table public.discount_campaigns
  add column if not exists title text not null default 'تخفیف ویژه',
  add column if not exists starts_at timestamptz,
  add column if not exists expires_at timestamptz;

alter table public.discount_campaigns
  drop constraint if exists discount_campaigns_schedule_check;

alter table public.discount_campaigns
  add constraint discount_campaigns_schedule_check
  check (starts_at is null or expires_at is null or expires_at > starts_at);

commit;
