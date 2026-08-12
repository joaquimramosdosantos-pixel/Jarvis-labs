-- Jarvis Core CRM: dados comerciais multiempresa, pipeline e histórico imutável.
-- Migration aditiva; não altera nem remove estruturas existentes.

create type public.crm_record_status as enum ('active', 'inactive');
create type public.crm_lead_temperature as enum ('cold', 'warm', 'hot');
create type public.crm_lead_status as enum ('new', 'contacted', 'qualified', 'unqualified', 'converted', 'lost');
create type public.crm_opportunity_status as enum ('open', 'won', 'lost', 'cancelled');
create type public.crm_activity_type as enum ('task', 'call', 'meeting', 'email', 'whatsapp', 'follow_up', 'note');
create type public.crm_activity_status as enum ('pending', 'completed', 'cancelled', 'overdue');
create type public.crm_activity_priority as enum ('low', 'medium', 'high', 'urgent');

create table public.crm_companies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 2 and 160),
  trade_name text check (char_length(trade_name) <= 160),
  tax_id text check (tax_id is null or tax_id ~ '^\d{14}$'),
  segment text check (char_length(segment) <= 100),
  website text check (char_length(website) <= 300),
  phone text check (char_length(phone) <= 30),
  whatsapp text check (char_length(whatsapp) <= 30),
  email text check (char_length(email) <= 254),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 100),
  state text check (char_length(state) <= 100),
  country text not null default 'Brasil' check (char_length(country) <= 100),
  assigned_to uuid,
  status public.crm_record_status not null default 'active',
  notes text check (char_length(notes) <= 5000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique nulls not distinct (organization_id, tax_id),
  foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_pipelines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create unique index crm_pipelines_one_default_idx
  on public.crm_pipelines (organization_id) where is_default and is_active;

create table public.crm_pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pipeline_id uuid not null,
  name text not null check (char_length(name) between 2 and 100),
  position smallint not null check (position between 1 and 100),
  probability smallint not null default 0 check (probability between 0 and 100),
  is_won boolean not null default false,
  is_lost boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, pipeline_id, position),
  unique (organization_id, pipeline_id, id),
  check (not (is_won and is_lost)),
  foreign key (organization_id, pipeline_id)
    references public.crm_pipelines(organization_id, id) on delete cascade
);

create table public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 160),
  email text check (char_length(email) <= 254),
  phone text check (char_length(phone) <= 30),
  whatsapp text check (char_length(whatsapp) <= 30),
  job_title text check (char_length(job_title) <= 120),
  company_id uuid,
  source text check (char_length(source) <= 100),
  assigned_to uuid,
  status public.crm_record_status not null default 'active',
  notes text check (char_length(notes) <= 5000),
  archived_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, company_id)
    references public.crm_companies(organization_id, id) on delete restrict,
  foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_tags (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#67e8f9' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.crm_contact_tags (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, contact_id, tag_id),
  foreign key (organization_id, contact_id)
    references public.crm_contacts(organization_id, id) on delete cascade,
  foreign key (organization_id, tag_id)
    references public.crm_tags(organization_id, id) on delete cascade
);

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  contact_id uuid,
  company_id uuid,
  source text check (char_length(source) <= 100),
  campaign text check (char_length(campaign) <= 160),
  interest text check (char_length(interest) <= 500),
  temperature public.crm_lead_temperature not null default 'cold',
  qualification text check (char_length(qualification) <= 2000),
  assigned_to uuid,
  stage_id uuid,
  status public.crm_lead_status not null default 'new',
  estimated_value numeric(14,2) not null default 0 check (estimated_value >= 0),
  probability smallint not null default 0 check (probability between 0 and 100),
  next_action text check (char_length(next_action) <= 500),
  next_action_at timestamptz,
  loss_reason text check (char_length(loss_reason) <= 1000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, contact_id)
    references public.crm_contacts(organization_id, id) on delete restrict,
  foreign key (organization_id, company_id)
    references public.crm_companies(organization_id, id) on delete restrict,
  foreign key (organization_id, stage_id)
    references public.crm_pipeline_stages(organization_id, id) on delete restrict,
  foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 180),
  lead_id uuid,
  contact_id uuid,
  company_id uuid,
  pipeline_id uuid not null,
  stage_id uuid not null,
  assigned_to uuid,
  value numeric(14,2) not null default 0 check (value >= 0),
  currency char(3) not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  probability smallint not null default 0 check (probability between 0 and 100),
  expected_close_date date,
  status public.crm_opportunity_status not null default 'open',
  description text check (char_length(description) <= 5000),
  loss_reason text check (char_length(loss_reason) <= 1000),
  position numeric(12,4) not null default 0,
  closed_at timestamptz,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, lead_id)
    references public.crm_leads(organization_id, id) on delete restrict,
  foreign key (organization_id, contact_id)
    references public.crm_contacts(organization_id, id) on delete restrict,
  foreign key (organization_id, company_id)
    references public.crm_companies(organization_id, id) on delete restrict,
  foreign key (organization_id, pipeline_id)
    references public.crm_pipelines(organization_id, id) on delete restrict,
  foreign key (organization_id, stage_id)
    references public.crm_pipeline_stages(organization_id, id) on delete restrict,
  foreign key (organization_id, pipeline_id, stage_id)
    references public.crm_pipeline_stages(organization_id, pipeline_id, id) on delete restrict,
  foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type public.crm_activity_type not null,
  title text not null check (char_length(title) between 2 and 180),
  description text check (char_length(description) <= 5000),
  contact_id uuid,
  lead_id uuid,
  opportunity_id uuid,
  assigned_to uuid,
  scheduled_at timestamptz not null,
  completed_at timestamptz,
  status public.crm_activity_status not null default 'pending',
  priority public.crm_activity_priority not null default 'medium',
  result text check (char_length(result) <= 3000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, contact_id)
    references public.crm_contacts(organization_id, id) on delete restrict,
  foreign key (organization_id, lead_id)
    references public.crm_leads(organization_id, id) on delete restrict,
  foreign key (organization_id, opportunity_id)
    references public.crm_opportunities(organization_id, id) on delete restrict,
  foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_history (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity_type text not null check (entity_type in ('contact', 'company', 'lead', 'opportunity', 'activity')),
  entity_id uuid not null,
  event_type text not null check (char_length(event_type) between 2 and 80),
  actor_id uuid references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index crm_companies_org_name_idx on public.crm_companies (organization_id, legal_name);
create index crm_contacts_org_name_idx on public.crm_contacts (organization_id, archived_at, full_name);
create index crm_contacts_org_email_idx on public.crm_contacts (organization_id, lower(email)) where email is not null;
create index crm_leads_org_status_idx on public.crm_leads (organization_id, status, created_at desc);
create index crm_leads_next_action_idx on public.crm_leads (organization_id, next_action_at) where next_action_at is not null;
create index crm_stages_pipeline_idx on public.crm_pipeline_stages (organization_id, pipeline_id, position);
create index crm_opportunities_stage_idx on public.crm_opportunities (organization_id, pipeline_id, stage_id, position);
create index crm_opportunities_status_idx on public.crm_opportunities (organization_id, status, created_at desc);
create index crm_activities_schedule_idx on public.crm_activities (organization_id, status, scheduled_at);
create index crm_history_entity_idx on public.crm_history (organization_id, entity_type, entity_id, created_at desc);

create trigger crm_companies_set_updated_at before update on public.crm_companies for each row execute function public.set_jarvis_updated_at();
create trigger crm_contacts_set_updated_at before update on public.crm_contacts for each row execute function public.set_jarvis_updated_at();
create trigger crm_leads_set_updated_at before update on public.crm_leads for each row execute function public.set_jarvis_updated_at();
create trigger crm_pipelines_set_updated_at before update on public.crm_pipelines for each row execute function public.set_jarvis_updated_at();
create trigger crm_stages_set_updated_at before update on public.crm_pipeline_stages for each row execute function public.set_jarvis_updated_at();
create trigger crm_opportunities_set_updated_at before update on public.crm_opportunities for each row execute function public.set_jarvis_updated_at();
create trigger crm_activities_set_updated_at before update on public.crm_activities for each row execute function public.set_jarvis_updated_at();

create or replace function public.create_default_crm_pipeline(target_organization_id uuid, actor_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_pipeline_id uuid;
begin
  insert into public.crm_pipelines (organization_id, name, is_default, created_by, updated_by)
  values (target_organization_id, 'Pipeline principal', true, actor_id, actor_id)
  on conflict (organization_id, name) do update set is_active = true
  returning id into new_pipeline_id;

  insert into public.crm_pipeline_stages (organization_id, pipeline_id, name, position, probability, is_won, is_lost)
  values
    (target_organization_id, new_pipeline_id, 'Novo lead', 1, 5, false, false),
    (target_organization_id, new_pipeline_id, 'Primeiro contato', 2, 10, false, false),
    (target_organization_id, new_pipeline_id, 'Qualificação', 3, 25, false, false),
    (target_organization_id, new_pipeline_id, 'Diagnóstico', 4, 40, false, false),
    (target_organization_id, new_pipeline_id, 'Proposta', 5, 60, false, false),
    (target_organization_id, new_pipeline_id, 'Negociação', 6, 80, false, false),
    (target_organization_id, new_pipeline_id, 'Ganho', 7, 100, true, false),
    (target_organization_id, new_pipeline_id, 'Perdido', 8, 0, false, true)
  on conflict (organization_id, pipeline_id, position) do nothing;

  return new_pipeline_id;
end;
$$;

revoke all on function public.create_default_crm_pipeline(uuid, uuid) from public;

create or replace function public.initialize_crm_for_organization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_default_crm_pipeline(new.id, new.owner_id);
  return new;
end;
$$;

create trigger organizations_initialize_crm
after insert on public.organizations
for each row execute function public.initialize_crm_for_organization();

do $$
declare organization_row record;
begin
  for organization_row in
    select organization.id, organization.owner_id
    from public.organizations organization
    where not exists (
      select 1 from public.crm_pipelines pipeline
      where pipeline.organization_id = organization.id
    )
  loop
    perform public.create_default_crm_pipeline(organization_row.id, organization_row.owner_id);
  end loop;
end;
$$;

create or replace function public.crm_audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  old_data jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  organization_value uuid := (row_data ->> 'organization_id')::uuid;
  entity_value text := replace(tg_table_name, 'crm_', '');
  entity_singular text;
  event_value text;
  safe_metadata jsonb;
begin
  entity_singular := case entity_value
    when 'companies' then 'company'
    when 'contacts' then 'contact'
    when 'leads' then 'lead'
    when 'opportunities' then 'opportunity'
    when 'activities' then 'activity'
    else entity_value
  end;

  event_value := case
    when tg_op = 'INSERT' then entity_singular || '_created'
    when tg_op = 'DELETE' then entity_singular || '_deleted'
    when tg_table_name = 'crm_contacts' and old_data ->> 'archived_at' is null and row_data ->> 'archived_at' is not null then 'contact_archived'
    when tg_table_name = 'crm_contacts' and old_data ->> 'archived_at' is not null and row_data ->> 'archived_at' is null then 'contact_restored'
    when tg_table_name = 'crm_opportunities' and old_data ->> 'status' <> 'won' and row_data ->> 'status' = 'won' then 'opportunity_won'
    when tg_table_name = 'crm_opportunities' and old_data ->> 'status' <> 'lost' and row_data ->> 'status' = 'lost' then 'opportunity_lost'
    when tg_table_name = 'crm_opportunities' and old_data ->> 'stage_id' is distinct from row_data ->> 'stage_id' then 'opportunity_stage_changed'
    when tg_table_name = 'crm_activities' and old_data ->> 'status' <> 'completed' and row_data ->> 'status' = 'completed' then 'activity_completed'
    when old_data ->> 'assigned_to' is distinct from row_data ->> 'assigned_to' then entity_singular || '_owner_changed'
    else entity_singular || '_updated'
  end;

  safe_metadata := jsonb_strip_nulls(jsonb_build_object(
    'title', coalesce(row_data ->> 'title', row_data ->> 'name', row_data ->> 'full_name', row_data ->> 'legal_name'),
    'status', row_data ->> 'status',
    'stage_id', row_data ->> 'stage_id',
    'assigned_to', row_data ->> 'assigned_to',
    'value', row_data ->> 'value'
  ));

  insert into public.crm_history (organization_id, entity_type, entity_id, event_type, actor_id, metadata)
  values (organization_value, entity_singular, (row_data ->> 'id')::uuid, event_value, auth.uid(), safe_metadata);

  insert into public.activity_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (organization_value, auth.uid(), event_value, 'crm_' || entity_singular, row_data ->> 'id', safe_metadata);

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger crm_companies_audit after insert or update or delete on public.crm_companies for each row execute function public.crm_audit_change();
create trigger crm_contacts_audit after insert or update or delete on public.crm_contacts for each row execute function public.crm_audit_change();
create trigger crm_leads_audit after insert or update or delete on public.crm_leads for each row execute function public.crm_audit_change();
create trigger crm_opportunities_audit after insert or update or delete on public.crm_opportunities for each row execute function public.crm_audit_change();
create trigger crm_activities_audit after insert or update or delete on public.crm_activities for each row execute function public.crm_audit_change();

create or replace function public.move_crm_opportunity(target_opportunity_id uuid, target_stage_id uuid)
returns public.crm_opportunities
language plpgsql
security definer
set search_path = ''
as $$
declare
  opportunity_row public.crm_opportunities;
  stage_row public.crm_pipeline_stages;
begin
  select * into opportunity_row from public.crm_opportunities
  where id = target_opportunity_id;
  if opportunity_row.id is null or not public.has_org_role(opportunity_row.organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'opportunity not available' using errcode = '42501';
  end if;

  select * into stage_row from public.crm_pipeline_stages
  where id = target_stage_id
    and organization_id = opportunity_row.organization_id
    and pipeline_id = opportunity_row.pipeline_id
    and is_active;
  if stage_row.id is null then raise exception 'invalid target stage' using errcode = '23503'; end if;

  update public.crm_opportunities
  set stage_id = stage_row.id,
      probability = stage_row.probability,
      status = case when stage_row.is_won then 'won'::public.crm_opportunity_status when stage_row.is_lost then 'lost'::public.crm_opportunity_status else 'open'::public.crm_opportunity_status end,
      closed_at = case when stage_row.is_won or stage_row.is_lost then now() else null end,
      updated_by = auth.uid()
  where id = opportunity_row.id
  returning * into opportunity_row;
  return opportunity_row;
end;
$$;

revoke all on function public.move_crm_opportunity(uuid, uuid) from public;
grant execute on function public.move_crm_opportunity(uuid, uuid) to authenticated;

create or replace function public.set_crm_contact_tags(target_contact_id uuid, target_tags text[])
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  target_organization_id uuid;
begin
  select organization_id into target_organization_id
  from public.crm_contacts
  where id = target_contact_id;

  if target_organization_id is null or not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'not authorized';
  end if;
  if coalesce(array_length(target_tags, 1), 0) > 10 then
    raise exception 'too many tags';
  end if;

  delete from public.crm_contact_tags
  where organization_id = target_organization_id and contact_id = target_contact_id;

  insert into public.crm_tags (organization_id, name)
  select target_organization_id, trim(tag)
  from unnest(target_tags) tag
  where char_length(trim(tag)) between 1 and 40
  on conflict (organization_id, name) do nothing;

  insert into public.crm_contact_tags (organization_id, contact_id, tag_id)
  select target_organization_id, target_contact_id, id
  from public.crm_tags
  where organization_id = target_organization_id
    and name in (select trim(tag) from unnest(target_tags) tag);
end;
$$;

revoke all on function public.set_crm_contact_tags(uuid, text[]) from public;
grant execute on function public.set_crm_contact_tags(uuid, text[]) to authenticated;

create or replace function public.log_crm_export(target_organization_id uuid, exported_entity text, exported_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exported_entity not in ('contacts', 'companies', 'leads', 'opportunities') then raise exception 'invalid export entity' using errcode = '22023'; end if;
  if not public.is_org_member(target_organization_id) then raise exception 'organization not available' using errcode = '42501'; end if;
  insert into public.activity_logs (organization_id, user_id, action, entity_type, metadata)
  values (target_organization_id, auth.uid(), 'crm_exported', 'crm_' || exported_entity, jsonb_build_object('row_count', greatest(exported_count, 0)));
end;
$$;

revoke all on function public.log_crm_export(uuid, text, integer) from public;
grant execute on function public.log_crm_export(uuid, text, integer) to authenticated;

alter table public.crm_companies enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_tags enable row level security;
alter table public.crm_contact_tags enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_pipelines enable row level security;
alter table public.crm_pipeline_stages enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.crm_activities enable row level security;
alter table public.crm_history enable row level security;

create policy crm_companies_select on public.crm_companies for select to authenticated using (public.is_org_member(organization_id));
create policy crm_companies_insert on public.crm_companies for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_companies_update on public.crm_companies for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and updated_by = auth.uid());

create policy crm_contacts_select on public.crm_contacts for select to authenticated using (public.is_org_member(organization_id));
create policy crm_contacts_insert on public.crm_contacts for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_contacts_update on public.crm_contacts for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and updated_by = auth.uid());

create policy crm_tags_select on public.crm_tags for select to authenticated using (public.is_org_member(organization_id));
create policy crm_tags_write on public.crm_tags for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_contact_tags_select on public.crm_contact_tags for select to authenticated using (public.is_org_member(organization_id));
create policy crm_contact_tags_write on public.crm_contact_tags for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));

create policy crm_leads_select on public.crm_leads for select to authenticated using (public.is_org_member(organization_id));
create policy crm_leads_insert on public.crm_leads for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_leads_update on public.crm_leads for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and updated_by = auth.uid());

create policy crm_pipelines_select on public.crm_pipelines for select to authenticated using (public.is_org_member(organization_id));
create policy crm_pipelines_write on public.crm_pipelines for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));
create policy crm_stages_select on public.crm_pipeline_stages for select to authenticated using (public.is_org_member(organization_id));
create policy crm_stages_write on public.crm_pipeline_stages for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));

create policy crm_opportunities_select on public.crm_opportunities for select to authenticated using (public.is_org_member(organization_id));
create policy crm_opportunities_insert on public.crm_opportunities for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_opportunities_update on public.crm_opportunities for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and updated_by = auth.uid());

create policy crm_activities_select on public.crm_activities for select to authenticated using (public.is_org_member(organization_id));
create policy crm_activities_insert on public.crm_activities for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_activities_update on public.crm_activities for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and updated_by = auth.uid());

create policy crm_history_select on public.crm_history for select to authenticated using (public.is_org_member(organization_id));

grant select, insert on public.crm_companies, public.crm_contacts, public.crm_leads, public.crm_opportunities, public.crm_activities to authenticated;
grant select, insert, update, delete on public.crm_tags, public.crm_contact_tags, public.crm_pipelines, public.crm_pipeline_stages to authenticated;
grant update (legal_name, trade_name, tax_id, segment, website, phone, whatsapp, email, address, city, state, country, assigned_to, status, notes, updated_by, updated_at) on public.crm_companies to authenticated;
grant update (full_name, email, phone, whatsapp, job_title, company_id, source, assigned_to, status, notes, archived_at, updated_by, updated_at) on public.crm_contacts to authenticated;
grant update (name, contact_id, company_id, source, campaign, interest, temperature, qualification, assigned_to, stage_id, status, estimated_value, probability, next_action, next_action_at, loss_reason, updated_by, updated_at) on public.crm_leads to authenticated;
grant update (title, lead_id, contact_id, company_id, pipeline_id, stage_id, assigned_to, value, currency, probability, expected_close_date, status, description, loss_reason, position, closed_at, updated_by, updated_at) on public.crm_opportunities to authenticated;
grant update (type, title, description, contact_id, lead_id, opportunity_id, assigned_to, scheduled_at, completed_at, status, priority, result, updated_by, updated_at) on public.crm_activities to authenticated;
grant select on public.crm_history to authenticated;
