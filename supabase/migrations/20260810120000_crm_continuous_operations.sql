-- Jarvis Core CRM: operação contínua, fairness, dry-run e dead-letter operacional.
-- Migration aditiva. Requer as migrations comerciais de 2026-08-06.

do $$
declare
  required_relation text;
  required_function text;
  required_trigger text;
begin
  if current_setting('server_version_num')::integer < 150000 then
    raise exception 'Jarvis CRM requer PostgreSQL 15 ou superior';
  end if;
  foreach required_relation in array array[
    'public.crm_automation_rules','public.crm_automation_runs',
    'public.crm_followup_sequences','public.crm_followup_enrollments',
    'public.crm_event_outbox','public.crm_worker_heartbeats'
  ] loop
    if to_regclass(required_relation) is null then
      raise exception 'Schema comercial incompatível: relação ausente %', required_relation;
    end if;
  end loop;
  foreach required_function in array array[
    'public.claim_crm_outbox(uuid,uuid,integer)',
    'public.execute_crm_automation_rule(uuid,uuid,uuid,uuid,uuid)',
    'public.process_crm_followup_event(uuid,uuid,uuid,uuid)'
  ] loop
    if to_regprocedure(required_function) is null then
      raise exception 'Schema comercial incompatível: função ausente %', required_function;
    end if;
  end loop;
  foreach required_trigger in array array[
    'crm_leads_enqueue','crm_opportunities_enqueue','crm_activities_enqueue'
  ] loop
    if not exists (select 1 from pg_trigger where tgname=required_trigger and not tgisinternal) then
      raise exception 'Schema comercial incompatível: trigger ausente %', required_trigger;
    end if;
  end loop;
  if to_regclass('public.crm_worker_global_control') is not null
     or to_regclass('public.crm_worker_organization_settings') is not null
     or to_regclass('public.crm_worker_cycles') is not null
     or to_regclass('public.crm_dead_letter_actions') is not null then
    raise exception 'Migration 20260810120000 já aplicada ou objetos conflitantes encontrados';
  end if;
  if exists (select 1 from pg_policies where schemaname='public' and policyname in
    ('crm_worker_org_select','crm_worker_cycles_select','crm_dead_letter_actions_select')) then
    raise exception 'Policies conflitantes encontradas para a operação contínua';
  end if;
  if to_regclass('public.crm_outbox_claim_idx') is null or to_regclass('public.crm_runs_outbox_idx') is null then
    raise exception 'Schema comercial incompatível: índices da versão anterior ausentes';
  end if;
  if exists (select 1 from pg_class where relnamespace='public'::regnamespace and relname in
    ('crm_leads_worker_cursor_idx','crm_opportunities_worker_cursor_idx','crm_activities_worker_cursor_idx',
     'crm_enrollments_worker_cursor_idx','crm_outbox_backlog_idx','crm_worker_schedule_idx')) then
    raise exception 'Índices conflitantes encontrados para a operação contínua';
  end if;
  if to_regprocedure('public.claim_crm_outbox_controlled(uuid,uuid,integer)') is not null
     or to_regprocedure('public.begin_crm_scheduler_invocation(uuid,integer)') is not null
     or exists (select 1 from pg_trigger where tgname in
       ('organizations_create_crm_worker_settings','crm_worker_global_updated_at','crm_worker_org_updated_at') and not tgisinternal) then
    raise exception 'Functions ou triggers conflitantes encontrados para a operação contínua';
  end if;
end;
$$;

create table public.crm_worker_global_control (
  singleton boolean primary key default true check (singleton),
  is_paused boolean not null default true,
  dry_run boolean not null default true,
  batch_size smallint not null default 50 check (batch_size between 1 and 200),
  max_events_per_organization smallint not null default 100 check (max_events_per_organization between 1 and 500),
  max_cycle_seconds smallint not null default 45 check (max_cycle_seconds between 5 and 50),
  minimum_invocation_interval_seconds smallint not null default 30 check (minimum_invocation_interval_seconds between 5 and 3600),
  invocation_locked_until timestamptz,
  invocation_worker_id uuid,
  last_invoked_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.crm_worker_global_control (singleton) values (true);

create table public.crm_worker_organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  is_paused boolean not null default false,
  pause_reason text check (char_length(pause_reason) <= 500),
  lead_cursor uuid,
  opportunity_cursor uuid,
  activity_cursor uuid,
  enrollment_cursor uuid,
  last_scheduled_at timestamptz,
  cycle_locked_until timestamptz,
  cycle_worker_id uuid,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.crm_worker_organization_settings (organization_id)
select id from public.organizations on conflict do nothing;

create table public.crm_worker_cycles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  worker_id uuid not null,
  invoker text not null check (char_length(invoker) between 2 and 80),
  dry_run boolean not null,
  claimed integer not null default 0 check (claimed >= 0),
  processed integer not null default 0 check (processed >= 0),
  failed integer not null default 0 check (failed >= 0),
  dead_letter integer not null default 0 check (dead_letter >= 0),
  duration_ms integer not null check (duration_ms >= 0),
  status text not null check (status in ('completed','degraded','failed','timed_out')),
  error_message text check (char_length(error_message) <= 2000),
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  unique (organization_id,id)
);

create table public.crm_dead_letter_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  outbox_id uuid not null,
  action text not null check (action in ('requeued','discarded','noted')),
  note text check (char_length(note) between 1 and 2000),
  actor_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,outbox_id)
    references public.crm_event_outbox(organization_id,id) on delete cascade
);

alter table public.crm_automation_rules
  add column is_paused boolean not null default false,
  add column paused_at timestamptz,
  add column pause_reason text check (char_length(pause_reason) <= 500);
alter table public.crm_followup_sequences
  add column is_paused boolean not null default false,
  add column paused_at timestamptz,
  add column pause_reason text check (char_length(pause_reason) <= 500);
alter table public.crm_event_outbox drop constraint if exists crm_event_outbox_status_check;
alter table public.crm_event_outbox
  add constraint crm_event_outbox_status_check check (status in ('pending','processing','processed','failed','dead_letter','discarded')),
  add column dry_run_count integer not null default 0 check (dry_run_count >= 0),
  add column last_dry_run_at timestamptz,
  add column dry_run_result jsonb check (dry_run_result is null or (jsonb_typeof(dry_run_result)='object' and pg_column_size(dry_run_result)<=16384)),
  add column operational_note text check (char_length(operational_note) <= 2000),
  add column discarded_at timestamptz,
  add column discarded_by uuid references public.profiles(id) on delete set null;
alter table public.crm_automation_runs drop constraint if exists crm_automation_runs_status_check;
alter table public.crm_automation_runs
  add constraint crm_automation_runs_status_check check (status in ('running','succeeded','failed','skipped','simulated'));

create index crm_leads_worker_cursor_idx on public.crm_leads (organization_id,id);
create index crm_opportunities_worker_cursor_idx on public.crm_opportunities (organization_id,id);
create index crm_activities_worker_cursor_idx on public.crm_activities (organization_id,id);
create index crm_enrollments_worker_cursor_idx on public.crm_followup_enrollments (organization_id,id);
create index crm_activities_last_contact_idx on public.crm_activities (organization_id,lead_id,completed_at desc)
  where completed_at is not null;
create index crm_outbox_backlog_idx on public.crm_event_outbox (organization_id,status,created_at)
  where status in ('pending','failed','dead_letter');
create index crm_worker_schedule_idx on public.crm_worker_organization_settings (is_paused,last_scheduled_at,organization_id);
create index crm_worker_cycles_metrics_idx on public.crm_worker_cycles (organization_id,finished_at desc);
create index crm_dead_letter_actions_event_idx on public.crm_dead_letter_actions (organization_id,outbox_id,created_at desc);

create trigger crm_worker_global_updated_at before update on public.crm_worker_global_control
  for each row execute function public.set_jarvis_updated_at();
create trigger crm_worker_org_updated_at before update on public.crm_worker_organization_settings
  for each row execute function public.set_jarvis_updated_at();

create or replace function public.create_crm_worker_settings_on_organization()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.crm_worker_organization_settings (organization_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger organizations_create_crm_worker_settings after insert on public.organizations
  for each row execute function public.create_crm_worker_settings_on_organization();

create or replace function public.get_crm_worker_controls(target_organization_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'globalPaused',global_control.is_paused,
    'organizationPaused',organization_control.is_paused,
    'dryRun',global_control.dry_run,
    'batchSize',global_control.batch_size,
    'maxEventsPerOrganization',global_control.max_events_per_organization,
    'maxCycleSeconds',global_control.max_cycle_seconds,
    'minimumInvocationIntervalSeconds',global_control.minimum_invocation_interval_seconds,
    'leadCursor',organization_control.lead_cursor,
    'opportunityCursor',organization_control.opportunity_cursor
  )
  from public.crm_worker_global_control global_control
  join public.crm_worker_organization_settings organization_control on true
  where global_control.singleton and organization_control.organization_id=target_organization_id
    and public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]);
$$;

create or replace function public.list_crm_worker_organizations(target_limit integer default 50)
returns table (organization_id uuid, last_scheduled_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select settings.organization_id,settings.last_scheduled_at
  from public.crm_worker_organization_settings settings
  join public.organization_members membership on membership.organization_id=settings.organization_id
  join public.organizations organization on organization.id=settings.organization_id
  cross join public.crm_worker_global_control global_control
  where membership.user_id=auth.uid() and membership.status='active'
    and membership.role in ('owner','admin','manager','operator')
    and organization.status='active' and not settings.is_paused and not global_control.is_paused
  order by settings.last_scheduled_at nulls first,settings.organization_id
  limit least(greatest(target_limit,1),200);
$$;

create or replace function public.begin_crm_scheduler_invocation(
  target_worker_id uuid,target_lease_seconds integer default 60
)
returns boolean language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  update public.crm_worker_global_control set
    invocation_locked_until=now()+make_interval(secs=>least(greatest(target_lease_seconds,10),300)),
    invocation_worker_id=target_worker_id,last_invoked_at=now()
  where singleton and not is_paused
    and (invocation_locked_until is null or invocation_locked_until<now())
    and (last_invoked_at is null or last_invoked_at+make_interval(secs=>minimum_invocation_interval_seconds)<=now())
    and exists (select 1 from public.organization_members where user_id=auth.uid() and status='active' and role in ('owner','admin','manager','operator'));
  get diagnostics affected=row_count;
  return affected>0;
end;
$$;

create or replace function public.finish_crm_scheduler_invocation(target_worker_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.organization_members where user_id=auth.uid() and status='active' and role in ('owner','admin','manager','operator')) then
    raise exception 'authentication required' using errcode='42501';
  end if;
  update public.crm_worker_global_control set invocation_locked_until=null,invocation_worker_id=null
  where singleton and invocation_worker_id=target_worker_id;
end;
$$;

create or replace function public.begin_crm_organization_cycle(
  target_organization_id uuid,target_worker_id uuid,target_lease_seconds integer default 120
)
returns boolean language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  update public.crm_worker_organization_settings settings set
    cycle_locked_until=now()+make_interval(secs=>least(greatest(target_lease_seconds,10),300)),
    cycle_worker_id=target_worker_id,last_scheduled_at=now()
  from public.crm_worker_global_control global_control
  where settings.organization_id=target_organization_id and global_control.singleton
    and not global_control.is_paused and not settings.is_paused
    and (settings.cycle_locked_until is null or settings.cycle_locked_until<now());
  get diagnostics affected=row_count;
  return affected>0;
end;
$$;

create or replace function public.claim_crm_outbox_controlled(
  target_organization_id uuid,target_worker_id uuid,target_batch_size integer default 50
)
returns setof public.crm_event_outbox language plpgsql security definer set search_path='' as $$
declare global_control public.crm_worker_global_control; organization_control public.crm_worker_organization_settings;
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  select * into global_control from public.crm_worker_global_control where singleton for share;
  select * into organization_control from public.crm_worker_organization_settings where organization_id=target_organization_id for share;
  if global_control.is_paused or organization_control.is_paused then raise exception 'worker paused' using errcode='55000'; end if;
  return query select * from public.claim_crm_outbox(target_organization_id,target_worker_id,least(target_batch_size,global_control.batch_size));
end;
$$;

create or replace function public.execute_crm_automation_rule_controlled(
  target_organization_id uuid,target_rule_id uuid,target_outbox_id uuid,target_worker_id uuid,target_actor_id uuid
)
returns public.crm_automation_runs language plpgsql security definer set search_path='' as $$
declare global_control public.crm_worker_global_control; organization_control public.crm_worker_organization_settings;
  rule_control public.crm_automation_rules; result public.crm_automation_runs;
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  select * into global_control from public.crm_worker_global_control where singleton for share;
  select * into organization_control from public.crm_worker_organization_settings where organization_id=target_organization_id for share;
  select * into rule_control from public.crm_automation_rules where organization_id=target_organization_id and id=target_rule_id for share;
  if global_control.is_paused or organization_control.is_paused or global_control.dry_run or rule_control.is_paused or not rule_control.is_active then raise exception 'automation paused' using errcode='55000'; end if;
  select * into result from public.execute_crm_automation_rule(target_organization_id,target_rule_id,target_outbox_id,target_worker_id,target_actor_id);
  return result;
end;
$$;

create or replace function public.process_crm_followup_event_controlled(
  target_organization_id uuid,target_event_id uuid,target_worker_id uuid,target_actor_id uuid
)
returns void language plpgsql security definer set search_path='' as $$
declare global_control public.crm_worker_global_control; organization_control public.crm_worker_organization_settings; sequence_paused boolean;
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  select * into global_control from public.crm_worker_global_control where singleton for share;
  select * into organization_control from public.crm_worker_organization_settings where organization_id=target_organization_id for share;
  select sequence.is_paused into sequence_paused
  from public.crm_event_outbox event
  join public.crm_followup_enrollments enrollment on enrollment.id=(event.payload->>'enrollment_id')::uuid and enrollment.organization_id=event.organization_id
  join public.crm_followup_sequences sequence on sequence.id=enrollment.sequence_id and sequence.organization_id=enrollment.organization_id
  where event.id=target_event_id and event.organization_id=target_organization_id
  for share of sequence;
  if global_control.is_paused or organization_control.is_paused or global_control.dry_run or coalesce(sequence_paused,true) then raise exception 'follow-up paused' using errcode='55000'; end if;
  perform public.process_crm_followup_event(target_organization_id,target_event_id,target_worker_id,target_actor_id);
end;
$$;

create or replace function public.finish_crm_organization_cycle(
  target_organization_id uuid,target_worker_id uuid,target_invoker text,target_dry_run boolean,
  target_claimed integer,target_processed integer,target_failed integer,target_dead_letter integer,
  target_duration_ms integer,target_status text,target_started_at timestamptz,target_error text default null
)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  update public.crm_worker_organization_settings set cycle_locked_until=null,cycle_worker_id=null
    where organization_id=target_organization_id and cycle_worker_id=target_worker_id;
  if not found then raise exception 'organization cycle lock not owned' using errcode='42501'; end if;
  insert into public.crm_worker_cycles (organization_id,worker_id,invoker,dry_run,claimed,processed,failed,dead_letter,duration_ms,status,error_message,started_at)
  values (target_organization_id,target_worker_id,left(target_invoker,80),target_dry_run,greatest(target_claimed,0),greatest(target_processed,0),greatest(target_failed,0),greatest(target_dead_letter,0),greatest(target_duration_ms,0),target_status,left(target_error,2000),target_started_at);
end;
$$;

create or replace function public.crm_lead_last_contacts(
  target_organization_id uuid,target_lead_ids uuid[]
)
returns table (lead_id uuid,last_contact_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select activity.lead_id,max(activity.completed_at)
  from public.crm_activities activity
  where activity.organization_id=target_organization_id and activity.lead_id=any(target_lead_ids)
    and activity.completed_at is not null
  group by activity.lead_id;
$$;

create or replace function public.advance_crm_operational_cursor(
  target_organization_id uuid,target_entity_type text,target_cursor uuid
)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  if target_entity_type='lead' then update public.crm_worker_organization_settings set lead_cursor=target_cursor where organization_id=target_organization_id;
  elsif target_entity_type='opportunity' then update public.crm_worker_organization_settings set opportunity_cursor=target_cursor where organization_id=target_organization_id;
  else raise exception 'invalid cursor entity' using errcode='22023'; end if;
end;
$$;

create or replace function public.enqueue_crm_recurring_events_page(
  target_organization_id uuid,target_batch_size integer default 100
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare settings public.crm_worker_organization_settings; activity_last uuid; enrollment_last uuid;
  activity_count integer:=0; enrollment_count integer:=0; page_size integer:=least(greatest(target_batch_size,1),200);
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  select * into settings from public.crm_worker_organization_settings where organization_id=target_organization_id for update;
  if settings.is_paused or (select is_paused from public.crm_worker_global_control where singleton) then raise exception 'worker paused' using errcode='55000'; end if;
  with page as (
    select id,organization_id,scheduled_at from public.crm_activities
    where organization_id=target_organization_id and id>coalesce(settings.activity_cursor,'00000000-0000-0000-0000-000000000000')::uuid
    order by id limit page_size
  ), inserted as (
    insert into public.crm_event_outbox (organization_id,event_type,entity_type,entity_id,payload,idempotency_key)
    select organization_id,'activity_overdue','activity',id,'{}','activity_overdue:'||id||':'||scheduled_at
    from page where scheduled_at<now() and exists (select 1 from public.crm_activities a where a.id=page.id and a.status='pending')
    on conflict (organization_id,idempotency_key) do nothing returning 1
  ) select (select id from page order by id desc limit 1),(select count(*) from inserted) into activity_last,activity_count;
  with page as (
    select id,organization_id,lead_id,current_step,next_step_at from public.crm_followup_enrollments
    where organization_id=target_organization_id and id>coalesce(settings.enrollment_cursor,'00000000-0000-0000-0000-000000000000')::uuid
    order by id limit page_size
  ), inserted as (
    insert into public.crm_event_outbox (organization_id,event_type,entity_type,entity_id,payload,idempotency_key)
    select organization_id,'followup_due','lead',lead_id,jsonb_build_object('enrollment_id',id),'followup_due:'||id||':'||current_step||':'||next_step_at
    from page where next_step_at<=now() and exists (select 1 from public.crm_followup_enrollments e where e.id=page.id and e.status='active')
    on conflict (organization_id,idempotency_key) do nothing returning 1
  ) select (select id from page order by id desc limit 1),(select count(*) from inserted) into enrollment_last,enrollment_count;
  update public.crm_worker_organization_settings set
    activity_cursor=case when activity_last is null then null else activity_last end,
    enrollment_cursor=case when enrollment_last is null then null else enrollment_last end
  where organization_id=target_organization_id;
  insert into public.crm_event_outbox (organization_id,event_type,entity_type,payload,idempotency_key)
  values (target_organization_id,'sla_due','organization','{}','sla_due:'||target_organization_id||':'||date_trunc('hour',now()))
  on conflict (organization_id,idempotency_key) do nothing;
  return jsonb_build_object('activityEvents',activity_count,'followupEvents',enrollment_count,'activityCursor',activity_last,'enrollmentCursor',enrollment_last);
end;
$$;

create or replace function public.simulate_crm_automation_rule(
  target_organization_id uuid,target_rule_id uuid,target_outbox_id uuid,target_worker_id uuid,target_actor_id uuid
)
returns public.crm_automation_runs language plpgsql security definer set search_path='' as $$
declare rule_row public.crm_automation_rules; event_row public.crm_event_outbox; run_row public.crm_automation_runs;
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  select * into rule_row from public.crm_automation_rules where id=target_rule_id and organization_id=target_organization_id and is_active and not is_paused;
  select * into event_row from public.crm_event_outbox where id=target_outbox_id and organization_id=target_organization_id and status='processing' and locked_by=target_worker_id;
  if rule_row.id is null or event_row.id is null then raise exception 'rule or event unavailable' using errcode='P0002'; end if;
  insert into public.crm_automation_runs (organization_id,rule_id,outbox_id,trigger_event,entity_type,entity_id,idempotency_key,chain_id,depth,status,actions_executed,finished_at)
  values (target_organization_id,rule_row.id,event_row.id,event_row.event_type,event_row.entity_type,event_row.entity_id,
    'dry-run:'||rule_row.id||':'||event_row.id||':'||event_row.dry_run_count,event_row.chain_id,event_row.depth,'simulated',
    (select coalesce(jsonb_agg(jsonb_build_object('index',ordinality-1,'type',value->>'type','intended',true)),'[]') from jsonb_array_elements(rule_row.actions) with ordinality),now())
  returning * into run_row;
  return run_row;
end;
$$;

create or replace function public.finish_crm_outbox_dry_run(
  target_organization_id uuid,target_event_id uuid,target_worker_id uuid,target_result jsonb
)
returns public.crm_event_outbox language plpgsql security definer set search_path='' as $$
declare event_row public.crm_event_outbox;
begin
  if not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  update public.crm_event_outbox set status='pending',attempts=greatest(0,attempts-1),available_at=now()+interval '5 minutes',
    locked_at=null,locked_by=null,dry_run_count=dry_run_count+1,last_dry_run_at=now(),dry_run_result=target_result
  where id=target_event_id and organization_id=target_organization_id and status='processing' and locked_by=target_worker_id
  returning * into event_row;
  if event_row.id is null then raise exception 'event lock not owned' using errcode='42501'; end if;
  return event_row;
end;
$$;

create or replace function public.requeue_crm_dead_letter(target_organization_id uuid,target_event_id uuid,target_note text,target_actor_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  update public.crm_event_outbox set status='pending',attempts=0,available_at=now(),last_error=null,operational_note=left(target_note,2000),discarded_at=null,discarded_by=null
    where organization_id=target_organization_id and id=target_event_id and status in ('dead_letter','discarded');
  if not found then raise exception 'dead-letter unavailable' using errcode='P0002'; end if;
  insert into public.crm_dead_letter_actions (organization_id,outbox_id,action,note,actor_id) values (target_organization_id,target_event_id,'requeued',left(target_note,2000),target_actor_id);
end;
$$;

create or replace function public.discard_crm_dead_letter(target_organization_id uuid,target_event_id uuid,target_note text,target_actor_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  update public.crm_event_outbox set status='discarded',operational_note=left(target_note,2000),discarded_at=now(),discarded_by=target_actor_id
    where organization_id=target_organization_id and id=target_event_id and status='dead_letter';
  if not found then raise exception 'dead-letter unavailable' using errcode='P0002'; end if;
  insert into public.crm_dead_letter_actions (organization_id,outbox_id,action,note,actor_id) values (target_organization_id,target_event_id,'discarded',left(target_note,2000),target_actor_id);
end;
$$;

create or replace function public.note_crm_dead_letter(target_organization_id uuid,target_event_id uuid,target_note text,target_actor_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id,array['owner','admin','manager','operator']::public.member_role[]) then raise exception 'organization not available' using errcode='42501'; end if;
  update public.crm_event_outbox set operational_note=left(target_note,2000)
    where organization_id=target_organization_id and id=target_event_id and status in ('dead_letter','discarded');
  if not found then raise exception 'dead-letter unavailable' using errcode='P0002'; end if;
  insert into public.crm_dead_letter_actions (organization_id,outbox_id,action,note,actor_id) values (target_organization_id,target_event_id,'noted',left(target_note,2000),target_actor_id);
end;
$$;

alter table public.crm_worker_global_control enable row level security;
alter table public.crm_worker_organization_settings enable row level security;
alter table public.crm_worker_cycles enable row level security;
alter table public.crm_dead_letter_actions enable row level security;
create policy crm_worker_global_select on public.crm_worker_global_control for select to authenticated using (true);
create policy crm_worker_org_select on public.crm_worker_organization_settings for select to authenticated using (public.is_org_member(organization_id));
create policy crm_worker_org_update on public.crm_worker_organization_settings for update to authenticated using (public.has_org_role(organization_id,array['owner','admin','manager']::public.member_role[])) with check (public.has_org_role(organization_id,array['owner','admin','manager']::public.member_role[]));
create policy crm_worker_cycles_select on public.crm_worker_cycles for select to authenticated using (public.is_org_member(organization_id));
create policy crm_dead_letter_actions_select on public.crm_dead_letter_actions for select to authenticated using (public.is_org_member(organization_id));

grant select on public.crm_worker_global_control,public.crm_worker_organization_settings,public.crm_worker_cycles,public.crm_dead_letter_actions to authenticated;
grant update (is_paused,pause_reason,updated_by) on public.crm_worker_organization_settings to authenticated;
grant update (is_paused,paused_at,pause_reason,updated_by,updated_at) on public.crm_automation_rules to authenticated;
grant update (is_paused,paused_at,pause_reason,updated_by,updated_at) on public.crm_followup_sequences to authenticated;
revoke insert on public.crm_automation_runs from authenticated;

revoke all on function public.enqueue_crm_recurring_events(uuid) from authenticated;
revoke all on function public.claim_crm_outbox(uuid,uuid,integer) from authenticated;
revoke all on function public.execute_crm_automation_rule(uuid,uuid,uuid,uuid,uuid) from authenticated;
revoke all on function public.process_crm_followup_event(uuid,uuid,uuid,uuid) from authenticated;
revoke all on function public.create_crm_worker_settings_on_organization() from public;
revoke all on function public.get_crm_worker_controls(uuid) from public;
revoke all on function public.claim_crm_outbox_controlled(uuid,uuid,integer) from public;
revoke all on function public.execute_crm_automation_rule_controlled(uuid,uuid,uuid,uuid,uuid) from public;
revoke all on function public.process_crm_followup_event_controlled(uuid,uuid,uuid,uuid) from public;
revoke all on function public.list_crm_worker_organizations(integer) from public;
revoke all on function public.begin_crm_scheduler_invocation(uuid,integer) from public;
revoke all on function public.finish_crm_scheduler_invocation(uuid) from public;
revoke all on function public.begin_crm_organization_cycle(uuid,uuid,integer) from public;
revoke all on function public.finish_crm_organization_cycle(uuid,uuid,text,boolean,integer,integer,integer,integer,integer,text,timestamptz,text) from public;
revoke all on function public.crm_lead_last_contacts(uuid,uuid[]) from public;
revoke all on function public.advance_crm_operational_cursor(uuid,text,uuid) from public;
revoke all on function public.enqueue_crm_recurring_events_page(uuid,integer) from public;
revoke all on function public.simulate_crm_automation_rule(uuid,uuid,uuid,uuid,uuid) from public;
revoke all on function public.finish_crm_outbox_dry_run(uuid,uuid,uuid,jsonb) from public;
revoke all on function public.requeue_crm_dead_letter(uuid,uuid,text,uuid) from public;
revoke all on function public.discard_crm_dead_letter(uuid,uuid,text,uuid) from public;
revoke all on function public.note_crm_dead_letter(uuid,uuid,text,uuid) from public;
grant execute on function public.get_crm_worker_controls(uuid),public.list_crm_worker_organizations(integer),
  public.claim_crm_outbox_controlled(uuid,uuid,integer),
  public.execute_crm_automation_rule_controlled(uuid,uuid,uuid,uuid,uuid),
  public.process_crm_followup_event_controlled(uuid,uuid,uuid,uuid),
  public.begin_crm_scheduler_invocation(uuid,integer),public.finish_crm_scheduler_invocation(uuid),
  public.begin_crm_organization_cycle(uuid,uuid,integer),
  public.finish_crm_organization_cycle(uuid,uuid,text,boolean,integer,integer,integer,integer,integer,text,timestamptz,text),
  public.crm_lead_last_contacts(uuid,uuid[]),public.advance_crm_operational_cursor(uuid,text,uuid),
  public.enqueue_crm_recurring_events_page(uuid,integer),
  public.simulate_crm_automation_rule(uuid,uuid,uuid,uuid,uuid),public.finish_crm_outbox_dry_run(uuid,uuid,uuid,jsonb),
  public.requeue_crm_dead_letter(uuid,uuid,text,uuid),public.discard_crm_dead_letter(uuid,uuid,text,uuid),
  public.note_crm_dead_letter(uuid,uuid,text,uuid)
to authenticated;
