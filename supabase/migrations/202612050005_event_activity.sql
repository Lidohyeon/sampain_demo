begin;

-- Block inserts during backfill and trigger installation so every card has a membership.
lock table favelt_private.cards in share row exclusive mode;
create table favelt_private.memberships (
  event_id uuid not null references favelt_private.events(id) on delete cascade,
  owner_id uuid not null references auth.users(id),
  activity text not null check (activity in ('board','esports','gallery')),
  primary key (event_id, owner_id)
);
alter table favelt_private.memberships enable row level security;
revoke all on favelt_private.memberships from public, anon, authenticated, service_role;

insert into favelt_private.memberships (event_id, owner_id, activity)
select distinct on (event_id, owner_id) event_id, owner_id, activity
from favelt_private.cards
order by event_id, owner_id, created_at, id;

create function favelt_private.assign_activity()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into favelt_private.memberships (event_id, owner_id, activity)
  values (new.event_id, new.owner_id, new.activity)
  on conflict (event_id, owner_id) do nothing;

  if not exists (select 1 from favelt_private.memberships
                 where event_id = new.event_id and owner_id = new.owner_id and activity = new.activity) then
    raise exception 'ACTIVITY_LOCKED';
  end if;
  return new;
end $$;
revoke all on function favelt_private.assign_activity() from public, anon, authenticated, service_role;
create trigger assign_activity before insert on favelt_private.cards
for each row execute function favelt_private.assign_activity();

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
          and (member.activity is null or c.activity = member.activity)
        group by c.activity) grouped),
      'cards', (select coalesce(jsonb_agg(c.details || jsonb_build_object(
        'id', c.id, 'color', c.color, 'activity', c.activity, 'createdAt', c.created_at)
        order by c.created_at, c.id), '[]'::jsonb)
        from favelt_private.cards c where c.event_id = p_event and c.activity = p_activity
          and (member.activity is null or c.activity = member.activity))
    ) from member
  );
end $$;
notify pgrst, 'reload schema';
commit;
