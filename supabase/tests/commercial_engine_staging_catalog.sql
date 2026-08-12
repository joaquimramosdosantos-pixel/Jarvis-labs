-- Verificação somente de leitura do catálogo esperado após as migrations comerciais.
-- Uso: psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/commercial_engine_staging_catalog.sql
begin;

do $$
declare
  object_name text;
begin
  if current_setting('server_version_num')::integer < 150000 then
    raise exception 'PostgreSQL 15 ou superior é obrigatório';
  end if;

  foreach object_name in array array[
    'crm_lead_tags','crm_automation_rules','crm_automation_runs','crm_followup_sequences',
    'crm_followup_steps','crm_followup_enrollments','crm_sla_settings','crm_scoring_settings',
    'crm_alerts','crm_lead_scores','crm_event_outbox','crm_worker_heartbeats',
    'crm_worker_global_control','crm_worker_organization_settings','crm_worker_cycles',
    'crm_dead_letter_actions'
  ] loop
    if to_regclass('public.' || object_name) is null then
      raise exception 'tabela ausente: %', object_name;
    end if;
    if not exists (
      select 1 from pg_class relation
      join pg_namespace namespace on namespace.oid=relation.relnamespace
      where namespace.nspname='public' and relation.relname=object_name and relation.relrowsecurity
    ) then
      raise exception 'RLS ausente ou desabilitada: %', object_name;
    end if;
  end loop;

  foreach object_name in array array[
    'crm_activities_automation_key_idx','crm_rules_event_idx','crm_runs_entity_idx',
    'crm_runs_status_idx','crm_followup_due_idx','crm_alerts_open_idx','crm_scores_rank_idx',
    'crm_outbox_claim_idx','crm_outbox_dead_letter_idx','crm_runs_outbox_idx',
    'crm_leads_worker_cursor_idx','crm_opportunities_worker_cursor_idx',
    'crm_activities_worker_cursor_idx','crm_enrollments_worker_cursor_idx',
    'crm_activities_last_contact_idx','crm_outbox_backlog_idx','crm_worker_schedule_idx',
    'crm_worker_cycles_metrics_idx','crm_dead_letter_actions_event_idx'
  ] loop
    if to_regclass('public.' || object_name) is null then
      raise exception 'índice ausente: %', object_name;
    end if;
  end loop;

  foreach object_name in array array[
    'crm_leads_enqueue','crm_opportunities_enqueue','crm_activities_enqueue',
    'crm_outbox_updated_at','crm_worker_updated_at','crm_worker_global_updated_at',
    'crm_worker_org_updated_at','organizations_create_crm_worker_settings'
  ] loop
    if not exists (select 1 from pg_trigger where tgname=object_name and not tgisinternal) then
      raise exception 'trigger ausente: %', object_name;
    end if;
  end loop;

  foreach object_name in array array[
    'crm_rules_select','crm_rules_insert','crm_rules_update','crm_runs_select',
    'crm_sequences_select','crm_enrollments_select','crm_sla_select','crm_scoring_select',
    'crm_alerts_select','crm_scores_select','crm_outbox_select','crm_worker_select',
    'crm_worker_global_select','crm_worker_org_select','crm_worker_org_update',
    'crm_worker_cycles_select','crm_dead_letter_actions_select'
  ] loop
    if not exists (select 1 from pg_policies where schemaname='public' and policyname=object_name) then
      raise exception 'policy ausente: %', object_name;
    end if;
  end loop;

  foreach object_name in array array[
    'crm_enqueue_change','claim_crm_outbox_controlled','execute_crm_automation_rule_controlled',
    'process_crm_followup_event_controlled','finish_crm_organization_cycle',
    'enqueue_crm_recurring_events_page','simulate_crm_automation_rule','finish_crm_outbox_dry_run',
    'requeue_crm_dead_letter','discard_crm_dead_letter','note_crm_dead_letter',
    'begin_crm_scheduler_invocation','finish_crm_scheduler_invocation',
    'begin_crm_organization_cycle','list_crm_worker_organizations','get_crm_worker_controls'
  ] loop
    if not exists (
      select 1 from pg_proc p
      join pg_namespace namespace on namespace.oid=p.pronamespace
      where namespace.nspname='public' and p.proname=object_name
    ) then
      raise exception 'function ausente: %', object_name;
    end if;
  end loop;

  if not exists (
    select 1 from public.crm_worker_global_control
    where singleton and is_paused=true and dry_run=true
  ) then
    raise exception 'controle inicial deve permanecer pausado e em dry_run';
  end if;
end;
$$;

select version from supabase_migrations.schema_migrations
where version in ('20260806230000','20260806233000','20260810120000')
order by version;

rollback;
