-- Teste de concorrência real em duas sessões PostgreSQL.
-- Uso:
-- psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -v db_url="$TEST_DATABASE_URL" \
--   -v organization_id="UUID" -v actor_id="UUID" -f supabase/tests/commercial_engine_concurrency.sql
-- O ator deve ser owner/admin/manager/operator da organização controlada.

create extension if not exists dblink;
create temporary table concurrency_fixtures(event_id uuid);

do $$
begin
  if not exists (
    select 1 from public.crm_worker_global_control
    where singleton and is_paused=false and dry_run=true
  ) then
    raise exception 'concorrência exige staging ativo e dry_run=true';
  end if;
end;
$$;

begin;
with inserted as (insert into public.crm_event_outbox
  (organization_id,event_type,entity_type,idempotency_key,payload,available_at)
values
  (:'organization_id','sla_due','organization','concurrency-a-'||gen_random_uuid(),'{}',now()),
  (:'organization_id','sla_due','organization','concurrency-b-'||gen_random_uuid(),'{}',now()) returning id)
insert into concurrency_fixtures select id from inserted;
commit;

select dblink_connect('worker_a', :'db_url');
select dblink_connect('worker_b', :'db_url');
select dblink_send_query('worker_a',format(
  'begin; set local role authenticated; select set_config(''request.jwt.claim.sub'',%L,true); select id from public.claim_crm_outbox_controlled(%L::uuid,%L::uuid,1); commit',
  :'actor_id',:'organization_id',gen_random_uuid()));
select dblink_send_query('worker_b',format(
  'begin; set local role authenticated; select set_config(''request.jwt.claim.sub'',%L,true); select id from public.claim_crm_outbox_controlled(%L::uuid,%L::uuid,1); commit',
  :'actor_id',:'organization_id',gen_random_uuid()));

create temporary table concurrency_claims(worker text,event_id uuid);
insert into concurrency_claims select 'a',id from dblink_get_result('worker_a') as result(id uuid);
insert into concurrency_claims select 'b',id from dblink_get_result('worker_b') as result(id uuid);

do $$
begin
  if (select count(*) from concurrency_claims)<>2 then raise exception 'workers não reivindicaram dois eventos'; end if;
  if (select count(distinct event_id) from concurrency_claims)<>2 then raise exception 'processamento duplo detectado'; end if;
end;
$$;

select dblink_disconnect('worker_a');
select dblink_disconnect('worker_b');

begin;
delete from public.crm_event_outbox where organization_id=:'organization_id'
  and id in (select event_id from concurrency_fixtures);
commit;

do $$
begin
  if exists (select 1 from public.crm_event_outbox where id in (select event_id from concurrency_fixtures)) then
    raise exception 'fixtures de concorrência não foram removidas';
  end if;
  if not exists (
    select 1 from public.crm_worker_global_control
    where singleton and is_paused=false and dry_run=true
  ) then raise exception 'controle global deixou o modo dry_run'; end if;
end;
$$;
