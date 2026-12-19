create extension if not exists pgcrypto;

create table if not exists public.coach_public_links (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  display_name text not null default 'Coach',
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.coach_public_slots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  unique (owner_id, starts_at)
);

create table if not exists public.coach_public_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slot_id uuid not null references public.coach_public_slots(id) on delete cascade,
  client_name text not null check (length(trim(client_name)) between 1 and 100),
  contact text not null check (length(trim(contact)) between 3 and 200),
  notes text not null default '' check (length(notes) <= 2000),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now()
);

alter table public.coach_public_links enable row level security;
alter table public.coach_public_slots enable row level security;
alter table public.coach_public_requests enable row level security;
revoke all on public.coach_public_links, public.coach_public_slots, public.coach_public_requests
  from public, anon, authenticated;
grant select on public.coach_public_requests to authenticated;
grant select, insert, update, delete on public.coach_public_links to authenticated;
grant select, insert, update, delete on public.coach_public_slots to authenticated;

create policy "Coach manages own public link" on public.coach_public_links
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Coach manages own public slots" on public.coach_public_slots
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Coach reads own public requests" on public.coach_public_requests
  for select to authenticated using (owner_id = auth.uid());

create or replace function public.rotate_public_booking_link(p_display_name text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare v_token text; v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.coach_public_links(owner_id, token_hash, display_name, revoked_at)
  values (v_owner, encode(digest(v_token, 'sha256'), 'hex'), left(coalesce(trim(p_display_name), 'Coach'), 100), null)
  on conflict (owner_id) do update
    set token_hash = excluded.token_hash,
        display_name = excluded.display_name,
        created_at = now(),
        revoked_at = null;
  return v_token;
end;
$$;

create or replace function public.publish_public_booking_slots(p_slots jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare v_owner uuid := auth.uid(); v_count integer;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) > 500 then
    raise exception 'Invalid slots';
  end if;
  insert into public.coach_public_slots(owner_id, starts_at, ends_at)
  select
    v_owner,
    (value->>'startsAt')::timestamptz,
    (value->>'endsAt')::timestamptz
  from jsonb_array_elements(p_slots)
  where (value->>'startsAt')::timestamptz > now()
    and (value->>'endsAt')::timestamptz > (value->>'startsAt')::timestamptz
  on conflict (owner_id, starts_at) do update set ends_at = excluded.ends_at;
  get diagnostics v_count = row_count;
  delete from public.coach_public_slots s
    where s.owner_id = v_owner
      and s.starts_at > now()
      and not exists (
        select 1 from jsonb_array_elements(p_slots) value
        where (value->>'startsAt')::timestamptz = s.starts_at
      )
      and not exists (
        select 1 from public.coach_public_requests r where r.slot_id = s.id
      );
  return v_count;
end;
$$;

create or replace function public.list_public_booking_slots(p_token text)
returns table(id uuid, coach text, starts_at timestamptz, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare v_hash text := encode(digest(left(coalesce(p_token,''), 200), 'sha256'), 'hex'); v_owner uuid;
begin
  select l.owner_id into v_owner from public.coach_public_links l
    where l.token_hash = v_hash and l.revoked_at is null;
  if v_owner is null then raise exception 'Booking link is invalid'; end if;
  return query
    select s.id, l.display_name, s.starts_at, s.ends_at
    from public.coach_public_slots s
    join public.coach_public_links l on l.owner_id = s.owner_id
    where s.owner_id = v_owner
      and s.starts_at > now() + interval '15 minutes'
      and s.starts_at < now() + interval '60 days'
      and not exists (
        select 1 from public.coach_public_requests r
        where r.slot_id = s.id and r.status in ('pending', 'accepted')
      )
    order by s.starts_at
    limit 300;
end;
$$;

create or replace function public.request_public_booking(
  p_token text,
  p_slot_id uuid,
  p_client_name text,
  p_contact text,
  p_notes text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_owner uuid; v_id uuid; v_hash text;
begin
  v_hash := encode(digest(left(coalesce(p_token,''), 200), 'sha256'), 'hex');
  select l.owner_id into v_owner from public.coach_public_links l
    where l.token_hash = v_hash and l.revoked_at is null for share;
  if v_owner is null then raise exception 'Booking link is invalid'; end if;
  if (
    select count(*) from public.coach_public_requests
    where owner_id = v_owner
      and lower(contact) = lower(trim(p_contact))
      and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Too many booking requests. Please try again later';
  end if;
  perform 1 from public.coach_public_slots s
    where s.id = p_slot_id and s.owner_id = v_owner
      and s.starts_at > now() + interval '15 minutes'
    for update;
  if not found then raise exception 'This time is no longer available'; end if;
  perform 1 from public.coach_public_requests r
    where r.slot_id = p_slot_id and r.status in ('pending', 'accepted');
  if found then raise exception 'This time is no longer available'; end if;
  insert into public.coach_public_requests(owner_id, slot_id, client_name, contact, notes)
  values (v_owner, p_slot_id, left(trim(p_client_name),100), left(trim(p_contact),200), left(coalesce(p_notes,''),2000))
  on conflict do nothing
  returning id into v_id;
  if v_id is null then raise exception 'This time is no longer available'; end if;
  return v_id;
end;
$$;

create or replace function public.review_public_booking_request(p_request_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('accepted','declined') then raise exception 'Invalid request status'; end if;
  update public.coach_public_requests
    set status = p_status
    where id = p_request_id and owner_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Request was not found or already reviewed'; end if;
end;
$$;

create unique index if not exists one_active_public_request_per_slot
  on public.coach_public_requests(slot_id)
  where status = 'pending';

revoke all on function public.rotate_public_booking_link(text) from public, anon;
grant execute on function public.rotate_public_booking_link(text) to authenticated;
revoke all on function public.publish_public_booking_slots(jsonb) from public, anon;
grant execute on function public.publish_public_booking_slots(jsonb) to authenticated;
revoke all on function public.list_public_booking_slots(text) from public, authenticated;
grant execute on function public.list_public_booking_slots(text) to anon, authenticated;
revoke all on function public.request_public_booking(text,uuid,text,text,text) from public, authenticated;
grant execute on function public.request_public_booking(text,uuid,text,text,text) to anon, authenticated;
revoke all on function public.review_public_booking_request(uuid,text) from public, anon;
grant execute on function public.review_public_booking_request(uuid,text) to authenticated;

grant usage on schema public to anon;
