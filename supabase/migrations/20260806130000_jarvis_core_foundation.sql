-- Jarvis Core: fundação multiempresa, autorização, agentes e auditoria.
-- Migration aditiva. Não remove tabelas nem dados existentes.

create extension if not exists pgcrypto;

create type public.organization_status as enum ('active', 'suspended', 'archived');
create type public.member_role as enum ('owner', 'admin', 'manager', 'operator', 'viewer');
create type public.member_status as enum ('invited', 'active', 'inactive');
create type public.agent_status as enum ('draft', 'active', 'inactive', 'archived');

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) <= 100),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Compatibilidade com projetos que já possuem profiles de outro módulo.
alter table public.profiles add column if not exists avatar_path text;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 3 and 48),
  logo_path text,
  segment text check (char_length(segment) <= 100),
  status public.organization_status not null default 'active',
  owner_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'viewer',
  status public.member_status not null default 'active',
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  description text check (char_length(description) <= 500),
  purpose text not null check (char_length(purpose) between 3 and 200),
  status public.agent_status not null default 'draft',
  provider text check (char_length(provider) <= 60),
  model text check (char_length(model) <= 100),
  system_instructions text check (char_length(system_instructions) <= 20000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  entity_type text not null check (char_length(entity_type) between 2 and 80),
  entity_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index organization_members_user_idx on public.organization_members (user_id, status);
create index organization_members_org_idx on public.organization_members (organization_id, status);
create index agents_org_status_idx on public.agents (organization_id, status, created_at desc);
create index activity_logs_org_created_idx on public.activity_logs (organization_id, created_at desc);
create index activity_logs_user_idx on public.activity_logs (user_id) where user_id is not null;

create or replace function public.set_jarvis_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_jarvis_updated_at();
create trigger organizations_set_updated_at before update on public.organizations for each row execute function public.set_jarvis_updated_at();
create trigger organization_members_set_updated_at before update on public.organization_members for each row execute function public.set_jarvis_updated_at();
create trigger agents_set_updated_at before update on public.agents for each row execute function public.set_jarvis_updated_at();

create or replace function public.handle_jarvis_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100))
  on conflict (id) do update
  set full_name = excluded.full_name;
  return new;
end;
$$;

create trigger on_jarvis_user_created after insert on auth.users for each row execute function public.handle_jarvis_new_user();

create or replace function public.is_org_member(target_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members membership
    join public.organizations organization on organization.id = membership.organization_id
    where membership.organization_id = target_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and organization.status = 'active'
  );
$$;

create or replace function public.has_org_role(target_organization_id uuid, allowed_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members membership
    join public.organizations organization on organization.id = membership.organization_id
    where membership.organization_id = target_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and membership.role = any(allowed_roles)
      and organization.status = 'active'
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.has_org_role(uuid, public.member_role[]) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, public.member_role[]) to authenticated;

create or replace function public.create_organization(organization_name text, organization_slug text, organization_segment text default null)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_organization public.organizations;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if char_length(trim(organization_name)) not between 2 and 120 then raise exception 'invalid organization name' using errcode = '22023'; end if;
  if organization_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or char_length(organization_slug) not between 3 and 48 then raise exception 'invalid organization slug' using errcode = '22023'; end if;

  insert into public.organizations (name, slug, segment, owner_id)
  values (trim(organization_name), organization_slug, nullif(trim(organization_segment), ''), current_user_id)
  returning * into created_organization;

  insert into public.organization_members (organization_id, user_id, role, status)
  values (created_organization.id, current_user_id, 'owner', 'active');

  return created_organization;
end;
$$;

revoke all on function public.create_organization(text, text, text) from public;
grant execute on function public.create_organization(text, text, text) to authenticated;

create or replace function public.audit_organization_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (new.id, auth.uid(), case when tg_op = 'INSERT' then 'organization_created' else 'organization_updated' end, 'organization', new.id::text, jsonb_build_object('name', new.name, 'slug', new.slug));
  return new;
end;
$$;

create trigger organizations_audit after insert or update on public.organizations for each row execute function public.audit_organization_change();

create or replace function public.audit_agent_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  action_name text;
  row_value public.agents;
begin
  row_value := case when tg_op = 'DELETE' then old else new end;
  action_name := case
    when tg_op = 'INSERT' then 'agent_created'
    when tg_op = 'DELETE' then 'agent_deleted'
    when new.status in ('inactive', 'archived') and old.status is distinct from new.status then 'agent_disabled'
    else 'agent_updated'
  end;
  insert into public.activity_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (row_value.organization_id, auth.uid(), action_name, 'agent', row_value.id::text, jsonb_build_object('name', row_value.name, 'status', row_value.status));
  return row_value;
end;
$$;

create trigger agents_audit after insert or update or delete on public.agents for each row execute function public.audit_agent_change();

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.agents enable row level security;
alter table public.activity_logs enable row level security;

create policy profiles_select_shared_organization on public.profiles for select to authenticated using (
  id = (select auth.uid()) or exists (
    select 1 from public.organization_members target
    where target.user_id = profiles.id and target.status = 'active'
      and public.is_org_member(target.organization_id)
  )
);
create policy profiles_update_self on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy organizations_select_member on public.organizations for select to authenticated using (public.is_org_member(id));
create policy organizations_update_admin on public.organizations for update to authenticated using (public.has_org_role(id, array['owner', 'admin']::public.member_role[])) with check (public.has_org_role(id, array['owner', 'admin']::public.member_role[]));

create policy organization_members_select_member on public.organization_members for select to authenticated using (public.is_org_member(organization_id));
create policy organization_members_insert_admin on public.organization_members for insert to authenticated with check (public.has_org_role(organization_id, array['owner', 'admin']::public.member_role[]) and role <> 'owner');
create policy organization_members_update_admin on public.organization_members for update to authenticated using (public.has_org_role(organization_id, array['owner', 'admin']::public.member_role[]) and role <> 'owner') with check (public.has_org_role(organization_id, array['owner', 'admin']::public.member_role[]) and role <> 'owner');

create policy agents_select_member on public.agents for select to authenticated using (public.is_org_member(organization_id));
create policy agents_insert_operator on public.agents for insert to authenticated with check (public.has_org_role(organization_id, array['owner', 'admin', 'manager', 'operator']::public.member_role[]) and created_by = (select auth.uid()) and updated_by = (select auth.uid()));
create policy agents_update_manager on public.agents for update to authenticated using (public.has_org_role(organization_id, array['owner', 'admin', 'manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner', 'admin', 'manager']::public.member_role[]) and updated_by = (select auth.uid()));
create policy agents_delete_owner on public.agents for delete to authenticated using (public.has_org_role(organization_id, array['owner', 'admin']::public.member_role[]));

create policy activity_logs_select_manager on public.activity_logs for select to authenticated using (public.has_org_role(organization_id, array['owner', 'admin', 'manager']::public.member_role[]));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('organization-logos', 'organization-logos', false, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy organization_logos_select on storage.objects for select to authenticated using (bucket_id = 'organization-logos' and public.is_org_member(((storage.foldername(name))[1])::uuid));
create policy organization_logos_insert on storage.objects for insert to authenticated with check (bucket_id = 'organization-logos' and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));
create policy organization_logos_update on storage.objects for update to authenticated using (bucket_id = 'organization-logos' and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));
create policy organization_logos_delete on storage.objects for delete to authenticated using (bucket_id = 'organization-logos' and public.has_org_role(((storage.foldername(name))[1])::uuid, array['owner', 'admin']::public.member_role[]));

grant select on public.profiles to authenticated;
grant update (full_name, avatar_path, updated_at) on public.profiles to authenticated;
grant select on public.organizations to authenticated;
grant update (name, logo_path, segment, updated_at) on public.organizations to authenticated;
grant select, insert, update on public.organization_members to authenticated;
grant select, insert, delete on public.agents to authenticated;
grant update (name, description, purpose, status, provider, model, system_instructions, updated_by, updated_at) on public.agents to authenticated;
grant select on public.activity_logs to authenticated;
