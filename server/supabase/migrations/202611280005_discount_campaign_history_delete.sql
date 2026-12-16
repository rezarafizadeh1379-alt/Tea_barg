begin;

create or replace function public.delete_discount_campaign_history_entry(
  p_history_id bigint
) returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  entry_saved_at timestamptz;
  active_campaign_removed boolean := false;
begin
  select saved_at into entry_saved_at
  from public.discount_campaign_history
  where id = p_history_id
  for update;

  if not found then
    return false;
  end if;

  delete from public.discount_campaigns
  where id = 1 and updated_at = entry_saved_at;
  active_campaign_removed := found;

  delete from public.discount_campaign_history
  where id = p_history_id;

  return active_campaign_removed;
end;
$$;

revoke all on function public.delete_discount_campaign_history_entry(bigint) from public, anon, authenticated;
grant execute on function public.delete_discount_campaign_history_entry(bigint) to service_role;

notify pgrst, 'reload schema';

commit;
