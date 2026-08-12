-- Jarvis Core CRM: outbox transacional, execução atômica e operação contínua.
-- Migration aditiva; não conecta serviços externos e não altera migrations aplicadas.

alter table public.crm_automation_runs
  add column outbox_id uuid,
  add column attempts smallint not null default 1 check (attempts between 1 and 10),
  add column failed_action_index smallint,
  add column processing_time_ms integer check (processing_time_ms is null or processing_time_ms >= 0);

alter table public.crm_alerts drop constraint if exists crm_alerts_status_check;
alter table public.crm_alerts
  add constraint crm_alerts_status_check check (status in ('open','acknowledged','resolved','dismissed')),
  add column assigned_to uuid,
  add column acknowledged_by uuid references public.profiles(id) on delete set null,
  add column acknowledged_at timestamptz,
  add column resolved_by uuid references public.profiles(id) on delete set null,
  add column resolution text check (char_length(resolution) <= 2000),
  add column dismissed_by uuid references public.profiles(id) on delete set null,
  add column dismissed_at timestamptz,
  add column origin text not null default 'sla' check (origin in ('sla','worker','automation','manual')),
  add foreign key (organization_id, assigned_to)
    references public.organization_members(organization_id, user_id) on delete restrict;

create table public.crm_event_outbox (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  event_type text not null check (event_type in ('lead_created','lead_updated','lead_stage_changed','opportunity_created','opportunity_stage_changed','opportunity_won','opportunity_lost','activity_created','activity_completed','activity_overdue','followup_due','sla_due')),
  entity_type text not null check (entity_type in ('lead','opportunity','activity','organization')),
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 8192),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 240),
  chain_id uuid not null default gen_random_uuid(),
  causation_id uuid,
  depth smallint not null default 0 check (depth between 0 and 8),
  visited_rule_ids uuid[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','processing','processed','failed','dead_letter')),
  attempts smallint not null default 0 check (attempts between 0 and 20),
  max_attempts smallint not null default 5 check (max_attempts between 1 and 20),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by uuid,
  processed_at timestamptz,
  last_error text check (char_length(last_error) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, idempotency_key),
  foreign key (organization_id, causation_id)
    references public.crm_event_outbox(organization_id, id) on delete set null
);

alter table public.crm_automation_runs
  add foreign key (organization_id, outbox_id)
    references public.crm_event_outbox(organization_id, id) on delete set null;

create table public.crm_worker_heartbeats (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  worker_id uuid,
  status text not null default 'idle' check (status in ('idle','running','healthy','degraded','failed')),
  last_started_at timestamptz,
  last_completed_at timestamptz,
  last_error text check (char_length(last_error) <= 2000),
  last_batch_size integer not null default 0 check (last_batch_size >= 0),
  processed_count bigint not null default 0 check (processed_count >= 0),
  failed_count bigint not null default 0 check (failed_count >= 0),
  updated_at timestamptz not null default now()
);

create index crm_outbox_claim_idx on public.crm_event_outbox
  (organization_id, status, available_at, created_at)
  where status in ('pending','failed');
create index crm_outbox_dead_letter_idx on public.crm_event_outbox
  (organization_id, created_at desc) where status = 'dead_letter';
create index crm_runs_outbox_idx on public.crm_automation_runs
  (organization_id, outbox_id, status);

create trigger crm_outbox_updated_at before update on public.crm_event_outbox
  for each row execute function public.set_jarvis_updated_at();
create trigger crm_worker_updated_at before update on public.crm_worker_heartbeats
  for each row execute function public.set_jarvis_updated_at();

create or replace function public.crm_enqueue_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb := to_jsonb(new);
  old_data jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  event_name text;
  entity_name text;
  chain_value uuid := coalesce(nullif(current_setting('jarvis.chain_id', true), '')::uuid, gen_random_uuid());
  causation_value uuid := nullif(current_setting('jarvis.causation_id', true), '')::uuid;
  depth_value smallint := coalesce(nullif(current_setting('jarvis.depth', true), '')::smallint, 0);
  visited_value uuid[] := coalesce(nullif(current_setting('jarvis.visited_rules', true), '')::uuid[], '{}'::uuid[]);
  event_key text;
  safe_payload jsonb;
begin
  entity_name := case tg_table_name when 'crm_leads' then 'lead' when 'crm_opportunities' then 'opportunity' else 'activity' end;
  event_name := case
    when tg_op = 'INSERT' and entity_name = 'lead' then 'lead_created'
    when tg_op = 'INSERT' and entity_name = 'opportunity' then 'opportunity_created'
    when tg_op = 'INSERT' and entity_name = 'activity' then 'activity_created'
    when entity_name = 'lead' and old_data ->> 'stage_id' is distinct from row_data ->> 'stage_id' then 'lead_stage_changed'
    when entity_name = 'lead' then 'lead_updated'
    when entity_name = 'opportunity' and old_data ->> 'status' <> 'won' and row_data ->> 'status' = 'won' then 'opportunity_won'
    when entity_name = 'opportunity' and old_data ->> 'status' <> 'lost' and row_data ->> 'status' = 'lost' then 'opportunity_lost'
    when entity_name = 'opportunity' and old_data ->> 'stage_id' is distinct from row_data ->> 'stage_id' then 'opportunity_stage_changed'
    when entity_name = 'activity' and old_data ->> 'status' <> 'completed' and row_data ->> 'status' = 'completed' then 'activity_completed'
    else null
  end;
  if event_name is null or depth_value >= 8 then return new; end if;

  safe_payload := jsonb_strip_nulls(jsonb_build_object(
    'status', row_data ->> 'status',
    'stage_id', row_data ->> 'stage_id',
    'assigned_to', row_data ->> 'assigned_to',
    'temperature', row_data ->> 'temperature',
    'probability', row_data ->> 'probability',
    'source', row_data ->> 'source',
    'origin_type', row_data ->> 'origin_type'
  ));
  event_key := event_name || ':' || (row_data ->> 'id') || ':' || coalesce(row_data ->> 'updated_at', row_data ->> 'created_at');
  insert into public.crm_event_outbox (
    organization_id, event_type, entity_type, entity_id, payload, idempotency_key,
    chain_id, causation_id, depth, visited_rule_ids
  ) values (
    (row_data ->> 'organization_id')::uuid, event_name, entity_name,
    (row_data ->> 'id')::uuid, safe_payload, event_key,
    chain_value, causation_value, depth_value, visited_value
  ) on conflict (organization_id, idempotency_key) do nothing;
  return new;
end;
$$;

create trigger crm_leads_enqueue after insert or update on public.crm_leads
  for each row execute function public.crm_enqueue_change();
create trigger crm_opportunities_enqueue after insert or update on public.crm_opportunities
  for each row execute function public.crm_enqueue_change();
create trigger crm_activities_enqueue after insert or update on public.crm_activities
  for each row execute function public.crm_enqueue_change();

create or replace function public.claim_crm_outbox(
  target_organization_id uuid,
  target_worker_id uuid,
  target_batch_size integer default 50
)
returns setof public.crm_event_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode = '42501';
  end if;
  return query
  with candidates as (
    select id from public.crm_event_outbox
    where organization_id = target_organization_id
      and (
        (status in ('pending','failed') and available_at <= now())
        or (status = 'processing' and locked_at < now() - interval '15 minutes')
      )
      and attempts < max_attempts
    order by available_at, created_at
    for update skip locked
    limit least(greatest(target_batch_size, 1), 200)
  )
  update public.crm_event_outbox event
  set status = 'processing', locked_at = now(), locked_by = target_worker_id,
      attempts = attempts + 1, last_error = null
  from candidates where event.id = candidates.id
  returning event.*;
end;
$$;

create or replace function public.finish_crm_outbox(
  target_organization_id uuid,
  target_event_id uuid,
  target_worker_id uuid,
  target_success boolean,
  target_error text default null
)
returns public.crm_event_outbox
language plpgsql
security definer
set search_path = ''
as $$
declare event_row public.crm_event_outbox;
begin
  if not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode = '42501';
  end if;
  update public.crm_event_outbox
  set status = case when target_success then 'processed'
                    when attempts >= max_attempts then 'dead_letter'
                    else 'failed' end,
      processed_at = case when target_success then now() else null end,
      available_at = case when target_success then available_at
                          else now() + make_interval(secs => least(3600, (power(2, attempts)::integer * 30))) end,
      last_error = case when target_success then null else left(coalesce(target_error, 'worker failure'), 2000) end,
      locked_at = null, locked_by = null
  where id = target_event_id and organization_id = target_organization_id
    and status = 'processing' and locked_by = target_worker_id
  returning * into event_row;
  if event_row.id is null then raise exception 'event lock not owned' using errcode = '42501'; end if;
  return event_row;
end;
$$;

create or replace function public.crm_entity_snapshot(
  target_organization_id uuid,
  target_entity_type text,
  target_entity_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare result jsonb;
begin
  if target_entity_type = 'lead' then
    select to_jsonb(row) - 'notes' into result from public.crm_leads row
      where organization_id = target_organization_id and id = target_entity_id;
  elsif target_entity_type = 'opportunity' then
    select to_jsonb(row) - 'description' - 'loss_reason' into result from public.crm_opportunities row
      where organization_id = target_organization_id and id = target_entity_id;
  elsif target_entity_type = 'activity' then
    select to_jsonb(row) - 'description' - 'result' into result from public.crm_activities row
      where organization_id = target_organization_id and id = target_entity_id;
  end if;
  return coalesce(result, '{}'::jsonb);
end;
$$;

create or replace function public.enqueue_crm_recurring_events(target_organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare inserted_count integer := 0; current_count integer;
begin
  if not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode = '42501';
  end if;
  insert into public.crm_event_outbox (organization_id,event_type,entity_type,entity_id,payload,idempotency_key)
  select organization_id,'activity_overdue','activity',id,'{}'::jsonb,
    'activity_overdue:' || id || ':' || scheduled_at
  from public.crm_activities where organization_id=target_organization_id
    and status='pending' and scheduled_at<now()
  on conflict (organization_id,idempotency_key) do nothing;
  get diagnostics current_count = row_count; inserted_count := inserted_count + current_count;

  insert into public.crm_event_outbox (organization_id,event_type,entity_type,entity_id,payload,idempotency_key)
  select organization_id,'followup_due','lead',lead_id,jsonb_build_object('enrollment_id',id),
    'followup_due:' || id || ':' || current_step || ':' || next_step_at
  from public.crm_followup_enrollments where organization_id=target_organization_id
    and status='active' and next_step_at<=now()
  on conflict (organization_id,idempotency_key) do nothing;
  get diagnostics current_count = row_count; inserted_count := inserted_count + current_count;

  insert into public.crm_event_outbox (organization_id,event_type,entity_type,payload,idempotency_key)
  values (target_organization_id,'sla_due','organization','{}'::jsonb,
    'sla_due:' || target_organization_id || ':' || date_trunc('hour',now()))
  on conflict (organization_id,idempotency_key) do nothing;
  get diagnostics current_count = row_count; inserted_count := inserted_count + current_count;
  return inserted_count;
end;
$$;

create or replace function public.process_crm_followup_event(
  target_organization_id uuid,
  target_event_id uuid,
  target_worker_id uuid,
  target_actor_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.crm_event_outbox;
  enrollment_row public.crm_followup_enrollments;
  step_row public.crm_followup_steps;
  after_row public.crm_followup_steps;
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  select * into event_row from public.crm_event_outbox where id=target_event_id
    and organization_id=target_organization_id and event_type='followup_due'
    and status='processing' and locked_by=target_worker_id for update;
  if event_row.id is null then raise exception 'event lock not owned' using errcode='42501'; end if;
  select * into enrollment_row from public.crm_followup_enrollments
    where id=(event_row.payload->>'enrollment_id')::uuid and organization_id=target_organization_id
    and status='active' for update;
  if enrollment_row.id is null then return; end if;
  select * into step_row from public.crm_followup_steps where organization_id=target_organization_id
    and sequence_id=enrollment_row.sequence_id and is_active and position>enrollment_row.current_step
    order by position limit 1;
  if step_row.id is null then
    update public.crm_followup_enrollments set status='completed',next_step_at=null where id=enrollment_row.id;
    return;
  end if;
  insert into public.crm_activities (organization_id,type,title,lead_id,assigned_to,scheduled_at,priority,automation_key,origin_type,origin_id,created_by,updated_by)
  values (target_organization_id,step_row.activity_type,step_row.title,enrollment_row.lead_id,enrollment_row.assigned_to,
    enrollment_row.started_at + make_interval(days=>step_row.delay_days),step_row.priority,
    'followup:'||enrollment_row.id||':'||step_row.id,'followup',enrollment_row.id,target_actor_id,target_actor_id)
  on conflict (organization_id,automation_key) where automation_key is not null do nothing;
  select * into after_row from public.crm_followup_steps where organization_id=target_organization_id
    and sequence_id=enrollment_row.sequence_id and is_active and position>step_row.position
    order by position limit 1;
  update public.crm_followup_enrollments set current_step=step_row.position,
    next_step_at=case when after_row.id is null then null else started_at+make_interval(days=>after_row.delay_days) end,
    status=case when after_row.id is null then 'completed' else 'active' end
  where id=enrollment_row.id;
end;
$$;

create or replace function public.record_crm_worker_result(
  target_organization_id uuid,
  target_worker_id uuid,
  target_batch_size integer,
  target_processed integer,
  target_failed integer,
  target_error text default null
)
returns public.crm_worker_heartbeats
language plpgsql
security definer
set search_path = ''
as $$
declare result public.crm_worker_heartbeats;
begin
  if not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  insert into public.crm_worker_heartbeats (organization_id,worker_id,status,last_started_at,last_completed_at,last_error,last_batch_size,processed_count,failed_count)
  values (target_organization_id,target_worker_id,case when target_failed>0 then 'degraded' else 'healthy' end,now(),now(),left(target_error,2000),greatest(target_batch_size,0),greatest(target_processed,0),greatest(target_failed,0))
  on conflict (organization_id) do update set worker_id=excluded.worker_id,status=excluded.status,
    last_completed_at=excluded.last_completed_at,last_error=excluded.last_error,
    last_batch_size=excluded.last_batch_size,
    processed_count=crm_worker_heartbeats.processed_count+excluded.processed_count,
    failed_count=crm_worker_heartbeats.failed_count+excluded.failed_count
  returning * into result;
  return result;
end;
$$;

create or replace function public.mark_crm_worker_started(
  target_organization_id uuid,
  target_worker_id uuid
)
returns public.crm_worker_heartbeats
language plpgsql
security definer
set search_path = ''
as $$
declare result public.crm_worker_heartbeats;
begin
  if not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode='42501';
  end if;
  insert into public.crm_worker_heartbeats (organization_id,worker_id,status,last_started_at,last_error)
  values (target_organization_id,target_worker_id,'running',now(),null)
  on conflict (organization_id) do update set worker_id=excluded.worker_id,status='running',
    last_started_at=excluded.last_started_at,last_error=null
  returning * into result;
  return result;
end;
$$;

create or replace function public.execute_crm_automation_rule(
  target_organization_id uuid,
  target_rule_id uuid,
  target_outbox_id uuid,
  target_worker_id uuid,
  target_actor_id uuid
)
returns public.crm_automation_runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  rule_row public.crm_automation_rules;
  event_row public.crm_event_outbox;
  run_row public.crm_automation_runs;
  action_item jsonb;
  action_index smallint := 0;
  executed jsonb := '[]'::jsonb;
  action_type text;
  action_value text;
  tag_value_id uuid;
  started_clock timestamptz := clock_timestamp();
begin
  if target_actor_id is distinct from auth.uid() or not public.has_org_role(target_organization_id, array['owner','admin','manager','operator']::public.member_role[]) then
    raise exception 'organization not available' using errcode = '42501';
  end if;
  select * into rule_row from public.crm_automation_rules
    where id = target_rule_id and organization_id = target_organization_id and is_active for update;
  select * into event_row from public.crm_event_outbox
    where id = target_outbox_id and organization_id = target_organization_id
      and status = 'processing' and locked_by = target_worker_id for update;
  if rule_row.id is null or event_row.id is null then raise exception 'rule or event unavailable' using errcode = 'P0002'; end if;
  if rule_row.id = any(event_row.visited_rule_ids) or event_row.depth >= 8 then
    raise exception 'automation loop blocked' using errcode = '54001';
  end if;

  select * into run_row from public.crm_automation_runs
    where organization_id = target_organization_id
      and idempotency_key = rule_row.id || ':' || event_row.id for update;
  if run_row.status = 'succeeded' then return run_row; end if;
  if run_row.id is null then
    insert into public.crm_automation_runs (
      organization_id, rule_id, outbox_id, trigger_event, entity_type, entity_id,
      idempotency_key, chain_id, depth, status
    ) values (
      target_organization_id, rule_row.id, event_row.id, event_row.event_type,
      event_row.entity_type, event_row.entity_id, rule_row.id || ':' || event_row.id,
      event_row.chain_id, event_row.depth, 'running'
    ) returning * into run_row;
  else
    update public.crm_automation_runs set status = 'running', attempts = attempts + 1,
      error_message = null, failed_action_index = null, started_at = now(), finished_at = null
    where id = run_row.id returning * into run_row;
  end if;

  perform set_config('jarvis.chain_id', event_row.chain_id::text, true);
  perform set_config('jarvis.causation_id', event_row.id::text, true);
  perform set_config('jarvis.depth', (event_row.depth + 1)::text, true);
  perform set_config('jarvis.visited_rules', (event_row.visited_rule_ids || rule_row.id)::text, true);

  begin
    for action_item in select value from jsonb_array_elements(rule_row.actions) loop
      action_type := action_item ->> 'type';
      action_value := action_item ->> 'value';
      if action_type = 'assign_owner' then
        if event_row.entity_type = 'lead' then update public.crm_leads set assigned_to = nullif(action_value, '')::uuid, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
        elsif event_row.entity_type = 'opportunity' then update public.crm_opportunities set assigned_to = nullif(action_value, '')::uuid, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
        else update public.crm_activities set assigned_to = nullif(action_value, '')::uuid, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id; end if;
      elsif action_type = 'set_lead_status' then update public.crm_leads set status = action_value::public.crm_lead_status, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type = 'set_temperature' then update public.crm_leads set temperature = action_value::public.crm_lead_temperature, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type = 'set_stage' then
        if event_row.entity_type = 'lead' then update public.crm_leads set stage_id = coalesce(nullif(action_item ->> 'stageId',''), action_value)::uuid, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
        else update public.crm_opportunities set stage_id = coalesce(nullif(action_item ->> 'stageId',''), action_value)::uuid, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id; end if;
      elsif action_type = 'set_next_action' then update public.crm_leads set next_action = action_value, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type = 'set_next_action_date' then update public.crm_leads set next_action_at = nullif(action_value,'')::timestamptz, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type = 'qualify_lead' then update public.crm_leads set status = 'qualified', updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type = 'update_probability' then
        if event_row.entity_type = 'lead' then update public.crm_leads set probability = action_value::smallint, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
        else update public.crm_opportunities set probability = action_value::smallint, updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id; end if;
      elsif action_type in ('mark_opportunity_won','mark_opportunity_lost') then update public.crm_opportunities set status = case when action_type = 'mark_opportunity_won' then 'won'::public.crm_opportunity_status else 'lost'::public.crm_opportunity_status end, loss_reason = case when action_type = 'mark_opportunity_lost' then coalesce(action_value,'Automação comercial') else loss_reason end, closed_at = now(), updated_by = target_actor_id where organization_id = target_organization_id and id = event_row.entity_id;
      elsif action_type in ('create_activity','create_followup','add_note') then
        insert into public.crm_activities (organization_id,type,title,description,lead_id,opportunity_id,scheduled_at,priority,automation_key,origin_type,origin_id,created_by,updated_by)
        values (target_organization_id, case when action_type = 'add_note' then 'note'::public.crm_activity_type when action_type = 'create_followup' then 'follow_up'::public.crm_activity_type else 'task'::public.crm_activity_type end, coalesce(action_item ->> 'title', action_value, 'Ação comercial'), case when action_type = 'add_note' then action_value end, case when event_row.entity_type = 'lead' then event_row.entity_id end, case when event_row.entity_type = 'opportunity' then event_row.entity_id end, now() + make_interval(days => coalesce((action_item ->> 'delayDays')::integer,0)), 'medium', run_row.id || ':' || action_index, 'automation_rule', rule_row.id, target_actor_id, target_actor_id);
      elsif action_type = 'create_opportunity' then
        insert into public.crm_opportunities (organization_id,title,lead_id,pipeline_id,stage_id,value,created_by,updated_by)
        values (target_organization_id, coalesce(action_item ->> 'title','Oportunidade'), case when event_row.entity_type = 'lead' then event_row.entity_id end, (action_item ->> 'pipelineId')::uuid, (action_item ->> 'stageId')::uuid, coalesce(nullif(action_value,'')::numeric,0), target_actor_id,target_actor_id);
      elsif action_type in ('add_tag','remove_tag') then
        if event_row.entity_type <> 'lead' then raise exception 'tag action requires lead'; end if;
        if action_type = 'add_tag' then
          insert into public.crm_tags (organization_id,name) values (target_organization_id,action_value) on conflict (organization_id,name) do update set name=excluded.name returning id into tag_value_id;
          insert into public.crm_lead_tags (organization_id,lead_id,tag_id) values (target_organization_id,event_row.entity_id,tag_value_id) on conflict do nothing;
        else delete from public.crm_lead_tags using public.crm_tags where crm_lead_tags.organization_id=target_organization_id and crm_lead_tags.lead_id=event_row.entity_id and crm_lead_tags.tag_id=crm_tags.id and crm_tags.organization_id=target_organization_id and crm_tags.name=action_value; end if;
      else raise exception 'unsupported action: %', action_type; end if;
      executed := executed || jsonb_build_array(jsonb_build_object('index',action_index,'type',action_type));
      action_index := action_index + 1;
    end loop;
  exception when others then
    update public.crm_automation_runs set status='failed', actions_executed='[]'::jsonb,
      error_message=left(sqlerrm,2000), failed_action_index=action_index, finished_at=now(),
      processing_time_ms=greatest(0,(extract(epoch from (clock_timestamp()-started_clock))*1000)::integer)
    where id=run_row.id returning * into run_row;
    return run_row;
  end;

  update public.crm_automation_runs set status='succeeded', actions_executed=executed,
    error_message=null, failed_action_index=null, finished_at=now(),
    processing_time_ms=greatest(0,(extract(epoch from (clock_timestamp()-started_clock))*1000)::integer)
  where id=run_row.id returning * into run_row;
  return run_row;
end;
$$;

alter table public.crm_event_outbox enable row level security;
alter table public.crm_worker_heartbeats enable row level security;

create policy crm_outbox_select on public.crm_event_outbox for select to authenticated
  using (public.is_org_member(organization_id));
create policy crm_worker_select on public.crm_worker_heartbeats for select to authenticated
  using (public.is_org_member(organization_id));
grant select on public.crm_event_outbox, public.crm_worker_heartbeats to authenticated;
grant update (assigned_to,status,acknowledged_by,acknowledged_at,resolved_by,resolution,resolved_at,dismissed_by,dismissed_at)
  on public.crm_alerts to authenticated;
revoke update on public.crm_automation_runs from authenticated;

revoke all on function public.claim_crm_outbox(uuid,uuid,integer) from public;
revoke all on function public.finish_crm_outbox(uuid,uuid,uuid,boolean,text) from public;
revoke all on function public.crm_entity_snapshot(uuid,text,uuid) from public;
revoke all on function public.execute_crm_automation_rule(uuid,uuid,uuid,uuid,uuid) from public;
revoke all on function public.enqueue_crm_recurring_events(uuid) from public;
revoke all on function public.process_crm_followup_event(uuid,uuid,uuid,uuid) from public;
revoke all on function public.record_crm_worker_result(uuid,uuid,integer,integer,integer,text) from public;
revoke all on function public.mark_crm_worker_started(uuid,uuid) from public;
grant execute on function public.claim_crm_outbox(uuid,uuid,integer) to authenticated;
grant execute on function public.finish_crm_outbox(uuid,uuid,uuid,boolean,text) to authenticated;
grant execute on function public.crm_entity_snapshot(uuid,text,uuid) to authenticated;
grant execute on function public.execute_crm_automation_rule(uuid,uuid,uuid,uuid,uuid) to authenticated;
grant execute on function public.enqueue_crm_recurring_events(uuid) to authenticated;
grant execute on function public.process_crm_followup_event(uuid,uuid,uuid,uuid) to authenticated;
grant execute on function public.record_crm_worker_result(uuid,uuid,integer,integer,integer,text) to authenticated;
grant execute on function public.mark_crm_worker_started(uuid,uuid) to authenticated;
