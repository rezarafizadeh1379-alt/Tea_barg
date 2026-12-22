begin;

-- RLS does not protect TRUNCATE, REFERENCES, or TRIGGER privileges.
-- Browser roles only need owner-scoped row operations on these tables.
revoke truncate, references, trigger on public.user_favorites, public.user_cart_items
  from anon, authenticated;
grant select, insert, update, delete on public.user_favorites, public.user_cart_items
  to authenticated;

commit;
