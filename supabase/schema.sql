-- Church register: database setup for Supabase.
-- Paste all of this into the SQL Editor of a NEW project and press Run, once.
-- Every record carries its church's id, and the database itself refuses to show or change another church's records.

create table public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

-- Who works for which church. owner and admin: everything. helper: everything except giving and settings.
create table public.staff (
  church_id uuid not null references public.churches on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'admin', 'helper')),
  primary key (church_id, user_id)
);
create index staff_user on public.staff (user_id);

-- One row per person, group, service, gift or settings page: the same shapes the app already uses.
create table public.records (
  church_id uuid not null references public.churches on delete cascade,
  collection text not null check (collection in ('members', 'groups', 'services', 'giving', 'settings')),
  id text not null check (id ~ '^[A-Za-z0-9]{1,40}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (church_id, collection, id)
);

-- The signed-in person's role in a church, or null if they have none.
create function public.my_role(church uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff where church_id = church and user_id = (select auth.uid())
$$;

create function public.may_read(church uuid, coll text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role(church) in ('owner', 'admin')
    or (public.my_role(church) = 'helper' and coll <> 'giving'), false)
$$;

create function public.may_write(church uuid, coll text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role(church) in ('owner', 'admin')
    or (public.my_role(church) = 'helper' and coll not in ('giving', 'settings')), false)
$$;

alter table public.churches enable row level security;
alter table public.staff enable row level security;
alter table public.records enable row level security;

create policy "see my church" on public.churches for select to authenticated using (public.my_role(id) is not null);
create policy "see my colleagues" on public.staff for select to authenticated using (public.my_role(church_id) is not null);
create policy "read" on public.records for select to authenticated using (public.may_read(church_id, collection));
create policy "add" on public.records for insert to authenticated with check (public.may_write(church_id, collection));
create policy "change" on public.records for update to authenticated
  using (public.may_write(church_id, collection)) with check (public.may_write(church_id, collection));
create policy "delete" on public.records for delete to authenticated using (public.may_write(church_id, collection));

-- Sign up a church: creates it and makes the signed-in person its owner.
create function public.create_church(church_name text, details jsonb default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.staff where user_id = auth.uid() and role = 'owner') then
    raise exception 'You have already signed up a church';
  end if;
  insert into public.churches (name) values (trim(church_name)) returning id into new_id;
  insert into public.staff values (new_id, auth.uid(), 'owner');
  insert into public.records (church_id, collection, id, data)
    values (new_id, 'settings', 'church', details || jsonb_build_object('name', trim(church_name)));
  return new_id;
end $$;

-- Merge a change into a record, so two ushers marking the same service don't undo each other.
create function public.merge_json(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select a || coalesce(jsonb_object_agg(key,
    case when jsonb_typeof(value) = 'object' and jsonb_typeof(a -> key) = 'object'
      then public.merge_json(a -> key, value) else value end), '{}')
  from jsonb_each(b)
$$;

create function public.patch_record(church uuid, coll text, record_id text, patch jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  update public.records set data = public.merge_json(data, patch), updated_at = now()
    where church_id = church and collection = coll and id = record_id;
  if not found then raise exception 'Record not found'; end if;
end $$;

-- Signed-in people may use these; visitors who are not signed in get nothing.
revoke all on public.churches, public.staff, public.records from anon, authenticated;
grant select on public.churches, public.staff to authenticated;
grant select, insert, update, delete on public.records to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_role, public.may_read, public.may_write, public.create_church,
  public.merge_json, public.patch_record to authenticated;

-- Send changes live to everyone in the church who has the app open.
alter publication supabase_realtime add table public.records;
