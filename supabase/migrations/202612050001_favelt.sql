begin;
create schema favelt_private;
revoke all on schema favelt_private from public, anon, authenticated, service_role;

create table favelt_private.events (
  id uuid primary key default gen_random_uuid(),
  ends_at timestamptz not null,
  closed_at timestamptz
);
create table favelt_private.cards (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references favelt_private.events(id) on delete cascade,
  activity text not null check (activity in ('board','esports','gallery')),
  owner_id uuid not null references auth.users(id),
  details jsonb not null,
  color text not null default (array['mint','peach','sky','butter','lilac'])[1+floor(random()*5)::int],
  created_at timestamptz not null default now(),
  consent_version text not null default 'export-7-days-v1',
  unique(event_id, activity, owner_id)
);
alter table favelt_private.events enable row level security;
alter table favelt_private.cards enable row level security;

create function favelt_private.valid_text(v jsonb, n integer)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v) = 'string' and char_length(trim(v #>> '{}')) between 1 and n, false)
$$;
create function favelt_private.valid_details(d jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare f jsonb;
begin
  if jsonb_typeof(d) is distinct from 'object' then return false; end if;
  if not (d ?& array['nickname','talk','question','answer','favorites','instagram'])
    or (d - array['nickname','talk','question','answer','favorites','instagram']) <> '{}'
    or not favelt_private.valid_text(d->'nickname',12)
    or not favelt_private.valid_text(d->'talk',56)
    or not favelt_private.valid_text(d->'answer',48)
    or not coalesce(d->>'question' in ('요즘 푹 빠진 것','나랑 친해지는 방법','자신 있게 추천할 수 있는 것','주말엔 주로 이걸 해요'),false)
    or jsonb_typeof(d->'instagram') is distinct from 'string'
    or (d->>'instagram') !~ '^[A-Za-z0-9._]{0,30}$'
    or jsonb_typeof(d->'favorites') is distinct from 'array' then return false; end if;
  if jsonb_array_length(d->'favorites') <> 3 then return false; end if;
  for f in select value from jsonb_array_elements(d->'favorites') loop
    if jsonb_typeof(f) is distinct from 'object' then return false; end if;
    if (f - array['category','text']) <> '{}' or not favelt_private.valid_text(f->'text',24)
      or not coalesce(f->>'category' in ('음악','영화','책','여행','음식','운동','게임','덕질'),false)
      then return false; end if;
  end loop;
  return true;
end $$;
alter table favelt_private.cards add check (favelt_private.valid_details(details));

-- The unlisted event UUID is the invitation. Both participant endpoints check it on every call.
create function favelt_private.open_event(e uuid)
returns timestamptz language plpgsql set search_path = '' as $$
declare deadline timestamptz;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select ends_at into deadline from favelt_private.events where id=e and closed_at is null for share;
  if deadline is null or deadline <= clock_timestamp() then raise exception 'EVENT_CLOSED'; end if;
  return deadline;
end $$;

create function public.favelt_room(p_event uuid, p_activity text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare deadline timestamptz;
begin
  deadline := favelt_private.open_event(p_event);
  return jsonb_build_object('endsAt',deadline,
    'rooms',(select coalesce(jsonb_object_agg(activity,stats),'{}'::jsonb) from (
        select activity, jsonb_build_object('count',count(*),'mine',
          max(id::text) filter (where owner_id=auth.uid())) stats
        from favelt_private.cards where event_id=p_event group by activity) r),
    'cards',(select coalesce(jsonb_agg(details || jsonb_build_object(
      'id',id,'color',color,'activity',activity,'createdAt',created_at) order by created_at,id),'[]'::jsonb)
      from favelt_private.cards where event_id=p_event and activity=p_activity));
end $$;

create function public.favelt_save(p_event uuid,p_activity text,p_details jsonb,p_consent boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  perform favelt_private.open_event(p_event);
  if p_consent is not true then raise exception 'CONSENT_REQUIRED'; end if;
  insert into favelt_private.cards(event_id,activity,owner_id,details)
    values (p_event,p_activity,auth.uid(),p_details)
    on conflict (event_id,activity,owner_id) do nothing returning id into result;
  if result is null then
    select id into strict result from favelt_private.cards
    where event_id=p_event and activity=p_activity and owner_id=auth.uid();
  end if;
  return result;
end $$;

create function public.favelt_open(p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if p_ends_at <= now() then raise exception 'END_IN_PAST'; end if;
  insert into favelt_private.events(ends_at) values(p_ends_at) returning id into result;
  return result;
end $$;
create function public.favelt_finish(p_event uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update favelt_private.events set closed_at=coalesce(closed_at,clock_timestamp()) where id=p_event;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  return (select coalesce(jsonb_agg(details || jsonb_build_object('activity',activity,'createdAt',created_at)
    order by activity, created_at,id),'[]'::jsonb) from favelt_private.cards where event_id=p_event);
end $$;
create function public.favelt_purge(p_event uuid,p_count int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from favelt_private.events where id=p_event and closed_at is not null for update)
    or p_count is distinct from (select count(*) from favelt_private.cards where event_id=p_event)
    then raise exception 'EXPORT_MISMATCH'; end if;
  delete from favelt_private.events where id=p_event;
end $$;

revoke all on all functions in schema favelt_private from public,anon,authenticated,service_role;
revoke all on function public.favelt_room(uuid,text),public.favelt_save(uuid,text,jsonb,boolean),
 public.favelt_open(timestamptz),public.favelt_finish(uuid),public.favelt_purge(uuid,int)
 from public,anon,authenticated,service_role;
grant execute on function public.favelt_room(uuid,text),public.favelt_save(uuid,text,jsonb,boolean) to authenticated;
grant execute on function public.favelt_open(timestamptz),public.favelt_finish(uuid),public.favelt_purge(uuid,int) to service_role;
notify pgrst,'reload schema';
commit;
