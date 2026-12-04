begin;

alter table favelt_private.cards add column view_count bigint not null default 0;

create or replace function public.favelt_room(p_event uuid, p_activity text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare deadline timestamptz;
begin
  deadline := favelt_private.open_event(p_event);
  return (
    with member as (
      select (select activity from favelt_private.memberships
              where event_id = p_event and owner_id = auth.uid()) as activity
    )
    select jsonb_build_object(
      'endsAt', deadline, 'serverNow', clock_timestamp(), 'ownActivity', member.activity,
      'rooms', (select coalesce(jsonb_object_agg(activity, stats), '{}'::jsonb) from (
        select c.activity, jsonb_build_object('count', count(*), 'mine',
          max(c.id::text) filter (where c.owner_id = auth.uid())) as stats
        from favelt_private.cards c where c.event_id = p_event
          and c.activity = member.activity
        group by c.activity) grouped),
      'cards', (select coalesce(jsonb_agg(c.details || jsonb_build_object(
        'id', c.id, 'color', c.color, 'activity', c.activity, 'createdAt', c.created_at)
        order by c.created_at, c.id), '[]'::jsonb)
        from favelt_private.cards c where c.event_id = p_event and c.activity = p_activity
          and c.activity = member.activity)
    ) from member
  );
end $$;

-- A deliberate detail open uses this endpoint. Background refreshes use favelt_room.
create function public.card_visit(p_event uuid, p_activity text, p_card uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare snapshot jsonb;
begin
  snapshot := public.favelt_room(p_event, p_activity);
  if snapshot->>'ownActivity' = p_activity then
    update favelt_private.cards
    set view_count = view_count + 1
    where event_id = p_event and activity = p_activity and id = p_card and owner_id <> auth.uid();
  end if;
  return snapshot;
end $$;
revoke all on function public.card_visit(uuid,text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.card_visit(uuid,text,uuid) to authenticated;

create or replace function public.card_snapshot(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from favelt_private.events where id = p_event) then
    raise exception 'EVENT_NOT_FOUND';
  end if;

  return (
    select coalesce(jsonb_agg(
      details || jsonb_build_object('activity', activity, 'createdAt', created_at, 'viewCount', view_count)
      order by activity, created_at, id
    ), '[]'::jsonb)
    from favelt_private.cards where event_id = p_event
  );
end $$;

create or replace function public.favelt_finish(p_event uuid, p_close_now boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e favelt_private.events%rowtype;
begin
  select * into e from favelt_private.events where id=p_event for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if e.closed_at is null and e.ends_at > clock_timestamp() and p_close_now is not true then
    raise exception 'EVENT_STILL_OPEN';
  end if;
  update favelt_private.events set closed_at=coalesce(closed_at,clock_timestamp()) where id=p_event;
  return public.card_snapshot(p_event);
end $$;

notify pgrst, 'reload schema';
commit;
