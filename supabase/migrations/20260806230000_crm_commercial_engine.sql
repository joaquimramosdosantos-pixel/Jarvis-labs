-- Jarvis Core CRM: motor comercial determinístico, follow-up, SLA e scoring.
-- Migration aditiva. Não envia mensagens nem chama serviços externos.

alter table public.crm_activities
  add column automation_key text,
  add column origin_type text check (origin_type is null or origin_type in ('manual', 'automation_rule', 'followup', 'sla', 'next_best_action')),
  add column origin_id uuid;

create unique index crm_activities_automation_key_idx
  on public.crm_activities (organization_id, automation_key)
  where automation_key is not null;

create table public.crm_lead_tags (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, lead_id, tag_id),
  foreign key (organization_id, lead_id) references public.crm_leads(organization_id, id) on delete cascade,
  foreign key (organization_id, tag_id) references public.crm_tags(organization_id, id) on delete cascade
);

create table public.crm_automation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 1000),
  is_active boolean not null default true,
  trigger_event text not null check (trigger_event in ('lead_created','lead_updated','lead_stage_changed','opportunity_created','opportunity_stage_changed','opportunity_won','opportunity_lost','activity_created','activity_completed','activity_overdue')),
  conditions jsonb not null default '[]'::jsonb check (jsonb_typeof(conditions) = 'array'),
  actions jsonb not null default '[]'::jsonb check (jsonb_typeof(actions) = 'array' and jsonb_array_length(actions) between 1 and 20),
  priority smallint not null default 100 check (priority between 1 and 1000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.crm_automation_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rule_id uuid not null,
  trigger_event text not null,
  entity_type text not null check (entity_type in ('lead','opportunity','activity')),
  entity_id uuid not null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 240),
  chain_id uuid not null,
  depth smallint not null default 0 check (depth between 0 and 8),
  status text not null default 'running' check (status in ('running','succeeded','failed','skipped')),
  actions_executed jsonb not null default '[]'::jsonb check (jsonb_typeof(actions_executed) = 'array'),
  error_message text check (char_length(error_message) <= 2000),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, rule_id) references public.crm_automation_rules(organization_id, id) on delete restrict
);

create table public.crm_followup_sequences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 1000),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.crm_followup_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sequence_id uuid not null,
  position smallint not null check (position between 1 and 100),
  delay_days smallint not null check (delay_days between 0 and 365),
  title text not null check (char_length(title) between 2 and 180),
  activity_type public.crm_activity_type not null default 'follow_up',
  priority public.crm_activity_priority not null default 'medium',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, sequence_id, position),
  foreign key (organization_id, sequence_id) references public.crm_followup_sequences(organization_id, id) on delete cascade
);

create table public.crm_followup_enrollments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sequence_id uuid not null,
  lead_id uuid not null,
  assigned_to uuid,
  status text not null default 'active' check (status in ('active','completed','stopped')),
  current_step smallint not null default 0 check (current_step between 0 and 100),
  next_step_at timestamptz,
  stop_reason text check (char_length(stop_reason) <= 300),
  enrolled_by uuid not null references public.profiles(id) on delete restrict,
  started_at timestamptz not null default now(),
  stopped_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, sequence_id, lead_id),
  foreign key (organization_id, sequence_id) references public.crm_followup_sequences(organization_id, id) on delete restrict,
  foreign key (organization_id, lead_id) references public.crm_leads(organization_id, id) on delete restrict,
  foreign key (organization_id, assigned_to) references public.organization_members(organization_id, user_id) on delete restrict
);

create table public.crm_sla_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  first_contact_minutes integer not null default 60 check (first_contact_minutes between 5 and 43200),
  followup_hours integer not null default 48 check (followup_hours between 1 and 8760),
  stale_opportunity_days integer not null default 14 check (stale_opportunity_days between 1 and 365),
  overdue_activity_limit integer not null default 5 check (overdue_activity_limit between 0 and 10000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.crm_scoring_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  weights jsonb not null default '{"temperature":25,"source":10,"interest":10,"estimated_value":15,"qualification":15,"recent_activity":10,"response_speed":5,"funnel_progress":10}'::jsonb check (jsonb_typeof(weights) = 'object'),
  source_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(source_scores) = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.crm_alerts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  alert_type text not null check (alert_type in ('first_contact_sla','followup_sla','stale_opportunity','overdue_activity_limit')),
  entity_type text not null check (entity_type in ('lead','opportunity','activity','organization')),
  entity_id uuid,
  severity text not null default 'warning' check (severity in ('info','warning','critical')),
  title text not null check (char_length(title) between 2 and 180),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  idempotency_key text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (organization_id, id),
  unique (organization_id, idempotency_key)
);

create table public.crm_lead_scores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null,
  score smallint not null check (score between 0 and 100),
  factors jsonb not null check (jsonb_typeof(factors) = 'object'),
  calculation_version text not null default 'deterministic-v1',
  calculated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, lead_id),
  foreign key (organization_id, lead_id) references public.crm_leads(organization_id, id) on delete cascade
);

create index crm_rules_event_idx on public.crm_automation_rules (organization_id, trigger_event, is_active, priority);
create index crm_runs_entity_idx on public.crm_automation_runs (organization_id, entity_type, entity_id, started_at desc);
create index crm_runs_status_idx on public.crm_automation_runs (organization_id, status, started_at desc);
create index crm_followup_due_idx on public.crm_followup_enrollments (organization_id, status, next_step_at);
create index crm_alerts_open_idx on public.crm_alerts (organization_id, status, severity, created_at desc);
create index crm_scores_rank_idx on public.crm_lead_scores (organization_id, score desc);

create trigger crm_rules_updated_at before update on public.crm_automation_rules for each row execute function public.set_jarvis_updated_at();
create trigger crm_sequences_updated_at before update on public.crm_followup_sequences for each row execute function public.set_jarvis_updated_at();
create trigger crm_steps_updated_at before update on public.crm_followup_steps for each row execute function public.set_jarvis_updated_at();
create trigger crm_enrollments_updated_at before update on public.crm_followup_enrollments for each row execute function public.set_jarvis_updated_at();
create trigger crm_sla_updated_at before update on public.crm_sla_settings for each row execute function public.set_jarvis_updated_at();
create trigger crm_scoring_updated_at before update on public.crm_scoring_settings for each row execute function public.set_jarvis_updated_at();

create or replace function public.create_default_crm_engine_settings(target_organization_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.crm_sla_settings (organization_id) values (target_organization_id) on conflict do nothing;
  insert into public.crm_scoring_settings (organization_id) values (target_organization_id) on conflict do nothing;
$$;
revoke all on function public.create_default_crm_engine_settings(uuid) from public;

create or replace function public.create_crm_engine_settings_on_organization()
returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.create_default_crm_engine_settings(new.id); return new; end; $$;
create trigger organizations_create_crm_engine_settings after insert on public.organizations for each row execute function public.create_crm_engine_settings_on_organization();
select public.create_default_crm_engine_settings(id) from public.organizations;

alter table public.crm_automation_rules enable row level security;
alter table public.crm_lead_tags enable row level security;
alter table public.crm_automation_runs enable row level security;
alter table public.crm_followup_sequences enable row level security;
alter table public.crm_followup_steps enable row level security;
alter table public.crm_followup_enrollments enable row level security;
alter table public.crm_sla_settings enable row level security;
alter table public.crm_scoring_settings enable row level security;
alter table public.crm_alerts enable row level security;
alter table public.crm_lead_scores enable row level security;

create policy crm_rules_select on public.crm_automation_rules for select to authenticated using (public.is_org_member(organization_id));
create policy crm_lead_tags_select on public.crm_lead_tags for select to authenticated using (public.is_org_member(organization_id));
create policy crm_lead_tags_write on public.crm_lead_tags for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_rules_insert on public.crm_automation_rules for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_rules_update on public.crm_automation_rules for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]) and updated_by = auth.uid());
create policy crm_runs_select on public.crm_automation_runs for select to authenticated using (public.is_org_member(organization_id));
create policy crm_runs_insert on public.crm_automation_runs for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_runs_update on public.crm_automation_runs for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_sequences_select on public.crm_followup_sequences for select to authenticated using (public.is_org_member(organization_id));
create policy crm_sequences_insert on public.crm_followup_sequences for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]) and created_by = auth.uid() and updated_by = auth.uid());
create policy crm_sequences_update on public.crm_followup_sequences for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]) and updated_by = auth.uid());
create policy crm_steps_select on public.crm_followup_steps for select to authenticated using (public.is_org_member(organization_id));
create policy crm_steps_write on public.crm_followup_steps for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));
create policy crm_enrollments_select on public.crm_followup_enrollments for select to authenticated using (public.is_org_member(organization_id));
create policy crm_enrollments_insert on public.crm_followup_enrollments for insert to authenticated with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]) and enrolled_by = auth.uid());
create policy crm_enrollments_update on public.crm_followup_enrollments for update to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_sla_select on public.crm_sla_settings for select to authenticated using (public.is_org_member(organization_id));
create policy crm_sla_write on public.crm_sla_settings for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));
create policy crm_scoring_select on public.crm_scoring_settings for select to authenticated using (public.is_org_member(organization_id));
create policy crm_scoring_write on public.crm_scoring_settings for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager']::public.member_role[]));
create policy crm_alerts_select on public.crm_alerts for select to authenticated using (public.is_org_member(organization_id));
create policy crm_alerts_write on public.crm_alerts for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));
create policy crm_scores_select on public.crm_lead_scores for select to authenticated using (public.is_org_member(organization_id));
create policy crm_scores_write on public.crm_lead_scores for all to authenticated using (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[])) with check (public.has_org_role(organization_id, array['owner','admin','manager','operator']::public.member_role[]));

grant select, insert on public.crm_automation_rules, public.crm_followup_sequences, public.crm_followup_steps, public.crm_followup_enrollments, public.crm_alerts, public.crm_lead_scores to authenticated;
grant select, insert, delete on public.crm_lead_tags to authenticated;
grant select, insert on public.crm_automation_runs to authenticated;
grant select on public.crm_sla_settings, public.crm_scoring_settings to authenticated;
grant update (name, description, is_active, trigger_event, conditions, actions, priority, updated_by, updated_at) on public.crm_automation_rules to authenticated;
grant update (status, actions_executed, error_message, finished_at) on public.crm_automation_runs to authenticated;
grant update (name, description, is_active, updated_by, updated_at) on public.crm_followup_sequences to authenticated;
grant update (position, delay_days, title, activity_type, priority, is_active, updated_at) on public.crm_followup_steps to authenticated;
grant update (assigned_to, status, current_step, next_step_at, stop_reason, stopped_at, updated_at) on public.crm_followup_enrollments to authenticated;
grant update (first_contact_minutes, followup_hours, stale_opportunity_days, overdue_activity_limit, updated_by, updated_at) on public.crm_sla_settings to authenticated;
grant update (weights, source_scores, updated_by, updated_at) on public.crm_scoring_settings to authenticated;
grant update (status, resolved_at) on public.crm_alerts to authenticated;
grant update (score, factors, calculation_version, calculated_at) on public.crm_lead_scores to authenticated;
