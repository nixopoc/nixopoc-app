-- ============ nixopoc curriculum: schema, RLS, RPCs ============
create extension if not exists pgcrypto;

create table if not exists public.levels (
  id text primary key,
  name text not null,
  sub text,
  position int not null default 0
);

create table if not exists public.subjects (
  id text primary key,
  name text not null,
  descr text,
  icon text,
  kind text not null default 'lessons',
  is_sample boolean not null default false,
  position int not null default 0
);

create table if not exists public.terms (
  id text primary key,
  name text not null,
  position int not null default 0
);

create table if not exists public.lessons (
  id text primary key,
  level text references public.levels(id) on delete cascade,
  subject text not null references public.subjects(id) on delete cascade,
  term text not null references public.terms(id) on delete cascade,
  title text not null,
  page text,
  sub_note text,
  body text[],
  published boolean not null default true,
  position int not null default 0
);

create table if not exists public.hymns (
  id text primary key,
  level text not null default 'l1' references public.levels(id) on delete cascade,
  term text not null references public.terms(id) on delete cascade,
  name text not null,
  dur text,
  secs int,
  page text,
  audio text,
  published boolean not null default true,
  position int not null default 0
);

create table if not exists public.hymn_rows (
  id bigserial primary key,
  hymn_id text not null references public.hymns(id) on delete cascade,
  position int not null default 0,
  arabic text,
  coptic_translit text,
  coptic text
);
create index if not exists hymn_rows_hymn_idx on public.hymn_rows (hymn_id, position);

create table if not exists public.extras (
  key text primary key,
  data jsonb not null,
  published boolean not null default true
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  code text not null unique,
  name text not null,
  level text references public.levels(id),
  created_at timestamptz not null default now()
);

create table if not exists public.servants (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  name text not null,
  email text unique,
  level text references public.levels(id),
  created_at timestamptz not null default now()
);

create table if not exists public.managers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  name text not null,
  email text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.progress (
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null check (kind in ('lesson','hymn')),
  item_id text not null,
  done boolean not null default true,
  points int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, kind, item_id)
);

create table if not exists public.covered (
  lesson_id text primary key references public.lessons(id) on delete cascade,
  servant_id uuid references public.servants(id) on delete set null,
  servant_name text,
  covered_at timestamptz not null default now()
);

-- ---------------- identity helpers ----------------
create or replace function public.current_student_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.students where auth_user_id = auth.uid()
$$;

create or replace function public.current_servant_level() returns text
language sql stable security definer set search_path = public as $$
  select level from public.servants where auth_user_id = auth.uid()
$$;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.managers where auth_user_id = auth.uid())
$$;

create or replace function public.whoami() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  select jsonb_build_object('role','manager','id',id,'name',name)
    into r from public.managers where auth_user_id = auth.uid();
  if r is not null then return r; end if;
  select jsonb_build_object('role','servant','id',id,'name',name,'level',level)
    into r from public.servants where auth_user_id = auth.uid();
  if r is not null then return r; end if;
  select jsonb_build_object('role','student','id',id,'name',name,'level',level,'code',code)
    into r from public.students where auth_user_id = auth.uid();
  return r;
end $$;

create or replace function public.ping() returns timestamptz
language sql stable as $$ select now() $$;

grant execute on function public.current_student_id() to authenticated;
grant execute on function public.current_servant_level() to authenticated;
grant execute on function public.is_manager() to authenticated;
grant execute on function public.whoami() to authenticated;
grant execute on function public.ping() to anon, authenticated;

-- ---------------- row level security ----------------
alter table public.levels      enable row level security;
alter table public.subjects    enable row level security;
alter table public.terms       enable row level security;
alter table public.lessons     enable row level security;
alter table public.hymns       enable row level security;
alter table public.hymn_rows   enable row level security;
alter table public.extras      enable row level security;
alter table public.students    enable row level security;
alter table public.servants    enable row level security;
alter table public.managers    enable row level security;
alter table public.progress    enable row level security;
alter table public.covered     enable row level security;

drop policy if exists levels_read on public.levels;
create policy levels_read on public.levels for select to authenticated using (true);
drop policy if exists subjects_read on public.subjects;
create policy subjects_read on public.subjects for select to authenticated using (true);
drop policy if exists terms_read on public.terms;
create policy terms_read on public.terms for select to authenticated using (true);
drop policy if exists extras_read on public.extras;
create policy extras_read on public.extras for select to authenticated using (published = true);

drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select to authenticated using (published = true);
drop policy if exists hymns_read on public.hymns;
create policy hymns_read on public.hymns for select to authenticated using (published = true);
drop policy if exists hymn_rows_read on public.hymn_rows;
create policy hymn_rows_read on public.hymn_rows for select to authenticated
  using (exists (select 1 from public.hymns h where h.id = hymn_rows.hymn_id and h.published = true));

drop policy if exists students_read on public.students;
create policy students_read on public.students for select to authenticated
  using (
    auth_user_id = auth.uid()
    or public.is_manager()
    or level = public.current_servant_level()
  );

drop policy if exists servants_read on public.servants;
create policy servants_read on public.servants for select to authenticated
  using (auth_user_id = auth.uid() or public.is_manager());

drop policy if exists managers_read on public.managers;
create policy managers_read on public.managers for select to authenticated
  using (auth_user_id = auth.uid() or public.is_manager());

drop policy if exists progress_read on public.progress;
create policy progress_read on public.progress for select to authenticated
  using (
    student_id = public.current_student_id()
    or public.is_manager()
    or exists (
      select 1 from public.students s
      where s.id = progress.student_id and s.level = public.current_servant_level()
    )
  );
drop policy if exists progress_insert on public.progress;
create policy progress_insert on public.progress for insert to authenticated
  with check (student_id = public.current_student_id());
drop policy if exists progress_update on public.progress;
create policy progress_update on public.progress for update to authenticated
  using (student_id = public.current_student_id())
  with check (student_id = public.current_student_id());

drop policy if exists covered_read on public.covered;
create policy covered_read on public.covered for select to authenticated
  using (public.current_servant_level() is not null or public.is_manager());
drop policy if exists covered_insert on public.covered;
create policy covered_insert on public.covered for insert to authenticated
  with check (public.current_servant_level() is not null or public.is_manager());
drop policy if exists covered_update on public.covered;
create policy covered_update on public.covered for update to authenticated
  using (public.current_servant_level() is not null or public.is_manager())
  with check (public.current_servant_level() is not null or public.is_manager());
drop policy if exists covered_delete on public.covered;
create policy covered_delete on public.covered for delete to authenticated
  using (public.current_servant_level() is not null or public.is_manager());

-- ---------------- manager RPCs ----------------
create or replace function public.create_auth_user(p_email text, p_password text)
returns uuid language plpgsql security definer set search_path = public, auth, extensions as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
          lower(p_email), crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
          '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, lower(p_email),
          jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true),
          'email', now(), now(), now());
  return uid;
end $$;
revoke all on function public.create_auth_user(text, text) from public, anon, authenticated;

create or replace function public.admin_add_servant(p_name text, p_email text, p_level text, p_password text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  if p_password is null or length(p_password) < 6 then raise exception 'password too short'; end if;
  uid := public.create_auth_user(lower(p_email), p_password);
  insert into public.servants (auth_user_id, name, email, level)
  values (uid, p_name, lower(p_email), p_level)
  on conflict (auth_user_id) do nothing;
  return jsonb_build_object('ok', true, 'auth_user_id', uid);
end $$;
grant execute on function public.admin_add_servant(text, text, text, text) to authenticated;

create or replace function public.admin_remove_servant(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  select auth_user_id into uid from public.servants where id = p_id;
  delete from public.servants where id = p_id;
  if uid is not null then delete from auth.users where id = uid; end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_remove_servant(uuid) to authenticated;

create or replace function public.admin_list_students()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'code', code, 'level', level) order by name), '[]'::jsonb)
  from public.students where public.is_manager()
$$;
grant execute on function public.admin_list_students() to authenticated;

create or replace function public.student_code_email(p_code text)
returns text language sql immutable as $$
  select lower(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')) || '@students.nixopoc.app'
$$;

create or replace function public.admin_reset_code(p_student uuid)
returns jsonb language plpgsql security definer set search_path = public, auth, extensions as $$
declare newcode text; uid uuid; em text;
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  loop
    newcode := 'NK-' || (1000 + floor(random() * 9000))::int;
    exit when not exists (select 1 from public.students where code = newcode);
  end loop;
  select auth_user_id into uid from public.students where id = p_student;
  em := public.student_code_email(newcode);
  update public.students set code = newcode where id = p_student;
  if uid is not null then
    update auth.users set email = em, encrypted_password = crypt(newcode, gen_salt('bf')), updated_at = now() where id = uid;
    update auth.identities set provider_id = em,
      identity_data = jsonb_set(identity_data, '{email}', to_jsonb(em)), updated_at = now()
      where user_id = uid and provider = 'email';
  end if;
  return jsonb_build_object('code', newcode);
end $$;
grant execute on function public.admin_reset_code(uuid) to authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant select on public.levels, public.subjects, public.terms, public.lessons, public.hymns,
      public.hymn_rows, public.extras, public.students, public.servants, public.managers,
      public.progress, public.covered to authenticated;
grant insert, update on public.progress to authenticated;
grant insert, update, delete on public.covered to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
