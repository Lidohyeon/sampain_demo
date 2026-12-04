create or replace function public.favelt_room(p_event uuid, p_activity text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare deadline timestamptz;
begin
  deadline := favelt_private.open_event(p_event);
  return jsonb_build_object('endsAt',deadline,'serverNow',clock_timestamp(),
    'rooms',(select coalesce(jsonb_object_agg(activity,stats),'{}'::jsonb) from (
        select activity, jsonb_build_object('count',count(*),'mine',
          max(id::text) filter (where owner_id=auth.uid())) stats
        from favelt_private.cards where event_id=p_event group by activity) r),
    'cards',(select coalesce(jsonb_agg(details || jsonb_build_object(
      'id',id,'color',color,'activity',activity,'createdAt',created_at) order by created_at,id),'[]'::jsonb)
      from favelt_private.cards where event_id=p_event and activity=p_activity));
end $$;
