begin;
drop function public.favelt_finish(uuid);
create function public.favelt_finish(p_event uuid, p_close_now boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e favelt_private.events%rowtype;
begin
  select * into e from favelt_private.events where id=p_event for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if e.closed_at is null and e.ends_at > clock_timestamp() and p_close_now is not true then
    raise exception 'EVENT_STILL_OPEN';
  end if;
  update favelt_private.events set closed_at=coalesce(closed_at,clock_timestamp()) where id=p_event;
  return (select coalesce(jsonb_agg(details || jsonb_build_object('activity',activity,'createdAt',created_at)
    order by activity, created_at,id),'[]'::jsonb) from favelt_private.cards where event_id=p_event);
end $$;
revoke all on function public.favelt_finish(uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.favelt_finish(uuid,boolean) to service_role;

notify pgrst, 'reload schema';
commit;
