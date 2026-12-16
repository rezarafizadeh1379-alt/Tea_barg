-- Run once in the Supabase SQL editor before deploying the multi-category API.
-- Keep products.category_id temporarily for backwards compatibility.
begin;

create table if not exists public.product_categories (
  product_id bigint not null references public.products(id) on delete cascade,
  category_id bigint not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_id, category_id)
);

create index if not exists product_categories_category_id_idx
  on public.product_categories(category_id, product_id);

insert into public.product_categories (product_id, category_id)
select p.id, p.category_id
from public.products p
where p.category_id is not null
on conflict (product_id, category_id) do nothing;

alter table public.product_categories enable row level security;

commit;
