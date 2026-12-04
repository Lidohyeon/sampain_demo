begin;

create function public.card_snapshot(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from favelt_private.events where id = p_event) then
    raise exception 'EVENT_NOT_FOUND';
  end if;

  return (
    select coalesce(jsonb_agg(
      details || jsonb_build_object('activity', activity, 'createdAt', created_at)
      order by activity, created_at, id
    ), '[]'::jsonb)
    from favelt_private.cards where event_id = p_event
  );
end $$;

revoke all on function public.card_snapshot(uuid) from public, anon, authenticated, service_role;
grant execute on function public.card_snapshot(uuid) to service_role;
notify pgrst, 'reload schema';
commit;
