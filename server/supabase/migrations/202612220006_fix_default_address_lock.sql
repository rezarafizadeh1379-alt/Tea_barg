begin;

create or replace function public.set_user_default_address(
  p_user_id uuid,
  p_address_id bigint
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if p_user_id is null or p_address_id is null then
    raise exception 'user and address are required' using errcode = '22023';
  end if;
  perform 1 from public.user_addresses
  where user_id = p_user_id
  order by id
  for update;
  if not exists (
    select 1 from public.user_addresses
    where id = p_address_id and user_id = p_user_id
  ) then
    return false;
  end if;
  update public.user_addresses
  set is_default = (id = p_address_id), updated_at = now()
  where user_id = p_user_id;
  return true;
end;
$function$;

commit;
