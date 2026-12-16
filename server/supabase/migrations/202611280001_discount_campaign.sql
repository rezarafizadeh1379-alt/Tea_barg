-- One active percentage campaign. Product-specific selection takes precedence
-- over category selection when both apply to the same product.
begin;

create table if not exists public.discount_campaigns (
  id smallint primary key check (id = 1),
  percent smallint not null check (percent between 1 and 99),
  category_ids bigint[] not null default '{}',
  product_ids bigint[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.discount_campaigns enable row level security;
grant all on table public.discount_campaigns to service_role;

commit;
