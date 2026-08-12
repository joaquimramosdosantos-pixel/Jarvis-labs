-- Executar com `supabase test db` após aplicar todas as migrations.
-- O teste é autocontido e sempre faz rollback.
begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  user_viewer uuid := gen_random_uuid();
  org_a uuid := gen_random_uuid();
  org_b uuid := gen_random_uuid();
  lead_a uuid := gen_random_uuid();
  lead_b uuid := gen_random_uuid();
  rule_a uuid := gen_random_uuid();
  rule_b uuid := gen_random_uuid();
  sequence_b uuid := gen_random_uuid();
  step_b uuid := gen_random_uuid();
  enrollment_b uuid := gen_random_uuid();
  alert_b uuid := gen_random_uuid();
  score_b uuid := gen_random_uuid();
  tag_b uuid := gen_random_uuid();
  event_a uuid;
  event_b uuid;
  worker_a uuid := gen_random_uuid();
  worker_b uuid := gen_random_uuid();
  run_row public.crm_automation_runs;
  claimed_a public.crm_event_outbox;
  claimed_b public.crm_event_outbox;
  activity_count integer;
  foreign_count integer;
  relation_name text;
  affected integer;
begin
  insert into auth.users (
    instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
    raw_app_meta_data,raw_user_meta_data,created_at,updated_at
  ) values
    ('00000000-0000-0000-0000-000000000000',user_a,'authenticated','authenticated',
      'rls-a-'||user_a||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"RLS A"}',now(),now()),
    ('00000000-0000-0000-0000-000000000000',user_b,'authenticated','authenticated',
      'rls-b-'||user_b||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"RLS B"}',now(),now()),
    ('00000000-0000-0000-0000-000000000000',user_viewer,'authenticated','authenticated',
      'rls-viewer-'||user_viewer||'@example.invalid',crypt('temporary',gen_salt('bf')),now(),
      '{"provider":"email","providers":["email"]}','{"full_name":"RLS Viewer"}',now(),now());

  insert into public.organizations (id,name,slug,owner_id) values
    (org_a,'Produção RLS A','prod-rls-a-'||substr(org_a::text,1,8),user_a),
    (org_b,'Produção RLS B','prod-rls-b-'||substr(org_b::text,1,8),user_b);
  insert into public.organization_members (organization_id,user_id,role,status) values
    (org_a,user_a,'owner','active'),(org_b,user_b,'owner','active'),
    (org_a,user_viewer,'viewer','active');
  update public.crm_worker_global_control set is_paused=false,dry_run=false;
  insert into public.crm_leads (id,organization_id,name,created_by,updated_by) values
    (lead_a,org_a,'Lead da organização A',user_a,user_a),
    (lead_b,org_b,'Lead da organização B',user_b,user_b);
  insert into public.crm_automation_rules
    (id,organization_id,name,trigger_event,actions,created_by,updated_by)
  values (rule_b,org_b,'Regra B','lead_created','[{"type":"qualify_lead"}]',user_b,user_b);
  insert into public.crm_automation_runs
    (organization_id,rule_id,trigger_event,entity_type,entity_id,idempotency_key,chain_id,status)
  values (org_b,rule_b,'lead_created','lead',lead_b,'fixture-run-'||lead_b,gen_random_uuid(),'succeeded');
  insert into public.crm_followup_sequences
    (id,organization_id,name,created_by,updated_by)
  values (sequence_b,org_b,'Sequência B',user_b,user_b);
  insert into public.crm_followup_steps
    (id,organization_id,sequence_id,position,delay_days,title)
  values (step_b,org_b,sequence_b,1,1,'Etapa B');
  insert into public.crm_followup_enrollments
    (id,organization_id,sequence_id,lead_id,assigned_to,enrolled_by,next_step_at)
  values (enrollment_b,org_b,sequence_b,lead_b,user_b,user_b,now()+interval '1 day');
  insert into public.crm_alerts
    (id,organization_id,alert_type,entity_type,entity_id,title,idempotency_key)
  values (alert_b,org_b,'first_contact_sla','lead',lead_b,'Alerta B','fixture-alert-'||lead_b);
  insert into public.crm_lead_scores
    (id,organization_id,lead_id,score,factors)
  values (score_b,org_b,lead_b,50,'{}');
  insert into public.crm_tags (id,organization_id,name) values (tag_b,org_b,'Tag B');
  insert into public.crm_lead_tags (organization_id,lead_id,tag_id)
  values (org_b,lead_b,tag_b);
  select id into event_b from public.crm_event_outbox where organization_id=org_b and entity_id=lead_b limit 1;
  insert into public.crm_worker_heartbeats (organization_id,worker_id,status) values (org_b,worker_b,'healthy');
  insert into public.crm_worker_cycles (organization_id,worker_id,invoker,dry_run,duration_ms,status,started_at)
  values (org_b,worker_b,'rls-fixture',true,1,'completed',now());
  insert into public.crm_dead_letter_actions (organization_id,outbox_id,action,note,actor_id)
  values (org_b,event_b,'noted','Fixture RLS',user_b);

  -- Usuário A enxerga somente A e não pode gravar diretamente na outbox.
  perform set_config('request.jwt.claim.sub',user_a::text,true);
  set local role authenticated;
  if (select count(*) from public.crm_event_outbox where organization_id=org_a) <> 1 then
    raise exception 'usuário A não enxerga sua outbox';
  end if;
  if (select count(*) from public.crm_event_outbox where organization_id=org_b) <> 0 then
    raise exception 'RLS permitiu leitura da organização B';
  end if;
  for relation_name in select unnest(array[
    'crm_automation_rules','crm_automation_runs','crm_followup_sequences',
    'crm_followup_steps','crm_followup_enrollments','crm_sla_settings',
    'crm_scoring_settings','crm_alerts','crm_lead_scores','crm_lead_tags',
    'crm_worker_organization_settings','crm_worker_heartbeats','crm_worker_cycles','crm_dead_letter_actions'
  ]) loop
    execute format('select count(*) from public.%I where organization_id=$1',relation_name)
      into foreign_count using org_b;
    if foreign_count <> 0 then
      raise exception 'RLS permitiu leitura cross-tenant em %',relation_name;
    end if;
  end loop;
  begin
    insert into public.crm_automation_rules
      (organization_id,name,trigger_event,actions,created_by,updated_by)
    values (org_b,'Regra forjada','lead_created','[{"type":"qualify_lead"}]',user_a,user_a);
    raise exception 'regra cross-tenant foi criada';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.crm_lead_tags (organization_id,lead_id,tag_id)
    values (org_b,lead_b,tag_b) on conflict do nothing;
    raise exception 'tag cross-tenant foi criada';
  exception when insufficient_privilege then null; end;
  delete from public.crm_lead_tags where organization_id=org_b;
  if found then raise exception 'RLS permitiu delete cross-tenant'; end if;
  for relation_name in select unnest(array[
    'crm_automation_rules','crm_automation_runs','crm_followup_sequences',
    'crm_followup_steps','crm_followup_enrollments','crm_sla_settings',
    'crm_scoring_settings','crm_alerts','crm_lead_scores',
    'crm_worker_organization_settings','crm_worker_heartbeats','crm_worker_cycles','crm_dead_letter_actions'
  ]) loop
    begin
      execute format('update public.%I set organization_id=organization_id where organization_id=$1',relation_name) using org_b;
      get diagnostics affected=row_count;
      if affected<>0 then raise exception 'RLS permitiu update cross-tenant em %',relation_name; end if;
    exception when insufficient_privilege then null; end;
    begin
      execute format('delete from public.%I where organization_id=$1',relation_name) using org_b;
      get diagnostics affected=row_count;
      if affected<>0 then raise exception 'RLS permitiu delete cross-tenant em %',relation_name; end if;
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    insert into public.crm_event_outbox (organization_id,event_type,entity_type,entity_id,idempotency_key)
    values (org_a,'lead_updated','lead',lead_a,'forged-event-'||lead_a);
    raise exception 'outbox aceitou escrita direta';
  exception when insufficient_privilege then null; end;
  begin
    update public.crm_leads set name='Lead cruzado' where id=lead_b;
    if found then raise exception 'RLS permitiu update cross-tenant'; end if;
  end;
  begin
    insert into public.crm_followup_enrollments (organization_id,sequence_id,lead_id,enrolled_by)
    values (org_a,sequence_b,lead_b,user_a);
    raise exception 'relacionamento cross-tenant foi aceito';
  exception when insufficient_privilege or foreign_key_violation then null; end;
  reset role;

  -- A regra falha na segunda ação. A primeira precisa ser desfeita.
  insert into public.crm_automation_rules
    (id,organization_id,name,trigger_event,actions,created_by,updated_by)
  values (rule_a,org_a,'Rollback atômico','lead_created',
    '[{"type":"qualify_lead"},{"type":"unsupported_action"}]',user_a,user_a);
  select id into event_a from public.crm_event_outbox
    where organization_id=org_a and entity_id=lead_a and event_type='lead_created';

  perform set_config('request.jwt.claim.sub',user_a::text,true);
  set local role authenticated;
  begin
    update public.crm_automation_rules set organization_id=org_b where id=rule_a;
    raise exception 'organization_id pôde ser alterado';
  exception when insufficient_privilege then null; end;
  select * into claimed_a from public.claim_crm_outbox_controlled(org_a,worker_a,1);
  if claimed_a.id is distinct from event_a then raise exception 'claim não retornou o evento esperado'; end if;
  select * into run_row from public.execute_crm_automation_rule_controlled(org_a,rule_a,event_a,worker_a,user_a);
  if run_row.status <> 'failed' or run_row.failed_action_index <> 1 then
    raise exception 'falha não registrou ação correta';
  end if;
  if (select status from public.crm_leads where id=lead_a) <> 'new' then
    raise exception 'ação parcial não sofreu rollback';
  end if;
  begin
    update public.crm_automation_runs set status='succeeded' where id=run_row.id;
    raise exception 'histórico de execução foi adulterado';
  exception when insufficient_privilege then null; end;
  reset role;

  -- Corrige a regra e repete a mesma execução: sucesso, attempts=2 e sem duplicação.
  update public.crm_automation_rules set actions=
    '[{"type":"qualify_lead"},{"type":"create_activity","title":"Contato interno"}]',
    updated_by=user_a where id=rule_a;
  perform set_config('request.jwt.claim.sub',user_a::text,true);
  set local role authenticated;
  select * into run_row from public.execute_crm_automation_rule_controlled(org_a,rule_a,event_a,worker_a,user_a);
  if run_row.status <> 'succeeded' or run_row.attempts <> 2 then
    raise exception 'retry não recuperou a execução';
  end if;
  select count(*) into activity_count from public.crm_activities
    where organization_id=org_a and automation_key like run_row.id||':%';
  perform public.execute_crm_automation_rule_controlled(org_a,rule_a,event_a,worker_a,user_a);
  if (select count(*) from public.crm_activities where organization_id=org_a
      and automation_key like run_row.id||':%') <> activity_count then
    raise exception 'retry de execução concluída duplicou efeito';
  end if;
  perform public.finish_crm_outbox(org_a,event_a,worker_a,true,null);

  -- Claims sequenciais representam workers concorrentes e nunca se sobrepõem.
  perform public.enqueue_crm_recurring_events(org_a);
  select * into claimed_a from public.claim_crm_outbox_controlled(org_a,worker_a,1);
  select * into claimed_b from public.claim_crm_outbox_controlled(org_a,worker_b,1);
  if claimed_a.id is not null and claimed_a.id=claimed_b.id then
    raise exception 'dois workers receberam o mesmo evento';
  end if;
  reset role;

  -- Evento abandonado é recuperado; no limite, uma falha vira dead-letter.
  if claimed_a.id is not null then
    update public.crm_event_outbox set locked_at=now()-interval '20 minutes',max_attempts=attempts+1
      where id=claimed_a.id;
    perform set_config('request.jwt.claim.sub',user_a::text,true);
    set local role authenticated;
    select * into claimed_b from public.claim_crm_outbox_controlled(org_a,worker_b,200);
    if not exists (select 1 from public.crm_event_outbox where id=claimed_a.id and locked_by=worker_b) then
      raise exception 'lock abandonado não foi recuperado';
    end if;
    perform public.finish_crm_outbox(org_a,claimed_a.id,worker_b,false,'falha controlada');
    if (select status from public.crm_event_outbox where id=claimed_a.id) <> 'dead_letter' then
      raise exception 'evento no limite não foi para dead-letter';
    end if;
    reset role;
  end if;

  -- Usuário B não consegue operar recursos da organização A via RPC security definer.
  perform set_config('request.jwt.claim.sub',user_b::text,true);
  set local role authenticated;
  begin
    perform public.claim_crm_outbox_controlled(org_a,gen_random_uuid(),10);
    raise exception 'RPC aceitou organização cruzada';
  exception when insufficient_privilege then null; end;
  reset role;

  -- Viewer lê a organização A, mas não altera regras, SLA ou scoring.
  perform set_config('request.jwt.claim.sub',user_viewer::text,true);
  set local role authenticated;
  if (select count(*) from public.crm_automation_rules where organization_id=org_a) = 0 then
    raise exception 'viewer não conseguiu ler sua organização';
  end if;
  update public.crm_automation_rules set name='Alteração indevida' where id=rule_a;
  if found then raise exception 'viewer alterou regra'; end if;
  update public.crm_sla_settings set first_contact_minutes=5 where organization_id=org_a;
  if found then raise exception 'viewer alterou SLA'; end if;
  update public.crm_scoring_settings set weights='{}' where organization_id=org_a;
  if found then raise exception 'viewer alterou scoring'; end if;
  reset role;
end;
$$;

rollback;

do $$
begin
  if exists (select 1 from auth.users where email like 'rls-%@example.invalid') then
    raise exception 'fixtures sentinela permaneceram em auth.users';
  end if;
  if exists (select 1 from public.organizations where slug like 'prod-rls-%') then
    raise exception 'fixtures sentinela permaneceram em organizations';
  end if;
end;
$$;
