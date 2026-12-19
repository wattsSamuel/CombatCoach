-- Apply once to a new Supabase project using the SQL editor.
create table public.coach_sync_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (collection in ('records', 'combos', 'custom_techniques', 'combo_builder_drafts')),
  record_id text not null check (length(record_id) between 1 and 200),
  revision bigint not null check (revision > 0),
  document jsonb check (document is null or jsonb_typeof(document) = 'object'),
  primary key (owner_id, collection, record_id)
);

alter table public.coach_sync_records enable row level security;
revoke all on public.coach_sync_records from public, anon, authenticated;
grant select on public.coach_sync_records to authenticated;

create policy "Coaches can read their own sync records"
  on public.coach_sync_records for select to authenticated
  using (owner_id = (select auth.uid()));

create function public.write_coach_sync_record(
  p_collection text,
  p_record_id text,
  p_expected_revision bigint,
  p_document jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_record public.coach_sync_records%rowtype;
  v_applied boolean := false;
begin
  if v_owner is null then
    raise exception 'Authentication required';
  end if;
  if p_collection not in ('records', 'combos', 'custom_techniques', 'combo_builder_drafts')
    or p_collection is null or p_record_id is null
    or length(p_record_id) not between 1 and 200
    or p_expected_revision is null or p_expected_revision < 0
    or (p_document is not null and jsonb_typeof(p_document) <> 'object') then
    raise exception 'Invalid sync record';
  end if;

  if p_expected_revision = 0 then
    insert into public.coach_sync_records (owner_id, collection, record_id, revision, document)
    values (v_owner, p_collection, p_record_id, 1, p_document)
    on conflict do nothing
    returning * into v_record;
  else
    update public.coach_sync_records
      set revision = revision + 1, document = p_document
      where owner_id = v_owner and collection = p_collection
        and record_id = p_record_id and revision = p_expected_revision
      returning * into v_record;
  end if;
  v_applied := found;

  if not v_applied then
    select * into v_record from public.coach_sync_records
      where owner_id = v_owner and collection = p_collection and record_id = p_record_id;
  end if;

  return jsonb_build_object(
    'applied', v_applied,
    'revision', coalesce(v_record.revision, 0),
    'document', v_record.document
  );
end;
$$;

revoke all on function public.write_coach_sync_record(text, text, bigint, jsonb) from public, anon;
grant execute on function public.write_coach_sync_record(text, text, bigint, jsonb) to authenticated;

create function public.list_coach_sync_records(
  p_after_collection text default null,
  p_after_id text default null,
  p_limit integer default 100
)
returns table(collection text, record_id text, revision bigint, document jsonb)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.collection, r.record_id, r.revision, r.document
  from public.coach_sync_records r
  where r.owner_id = (select auth.uid())
    and (p_after_collection is null or (r.collection, r.record_id) > (p_after_collection, p_after_id))
  order by r.collection, r.record_id
  limit least(greatest(coalesce(p_limit, 100), 1), 100);
$$;

revoke all on function public.list_coach_sync_records(text, text, integer) from public, anon;
grant execute on function public.list_coach_sync_records(text, text, integer) to authenticated;

create or replace function public.delete_coach_cloud_data()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_owner uuid := auth.uid(); v_count integer;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if to_regclass('public.coach_public_requests') is not null then
    execute 'delete from public.coach_public_requests where owner_id = $1' using v_owner;
  end if;
  if to_regclass('public.coach_public_slots') is not null then
    execute 'delete from public.coach_public_slots where owner_id = $1' using v_owner;
  end if;
  if to_regclass('public.coach_public_links') is not null then
    execute 'delete from public.coach_public_links where owner_id = $1' using v_owner;
  end if;
  delete from public.coach_sync_records where owner_id = v_owner;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.delete_coach_cloud_data() from public, anon;
grant execute on function public.delete_coach_cloud_data() to authenticated;
