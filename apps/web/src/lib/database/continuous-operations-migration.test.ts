import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260810120000_crm_continuous_operations.sql'),
  'utf8',
).toLowerCase();
const rlsSql = readFileSync(
  resolve(process.cwd(), '../../supabase/tests/commercial_engine_production_rls.sql'),
  'utf8',
).toLowerCase();
const concurrencySql = readFileSync(
  resolve(process.cwd(), '../../supabase/tests/commercial_engine_concurrency.sql'),
  'utf8',
).toLowerCase();
const stagingCatalogSql = readFileSync(
  resolve(process.cwd(), '../../supabase/tests/commercial_engine_staging_catalog.sql'),
  'utf8',
).toLowerCase();

describe('contrato da operação contínua', () => {
  it('falha claramente quando o schema esperado não existe', () => {
    expect(sql).toContain("current_setting('server_version_num')");
    expect(sql).toContain('to_regclass(required_relation)');
    expect(sql).toContain('to_regprocedure(required_function)');
    expect(sql).toContain('policies conflitantes');
  });
  it('protege todas as novas tabelas empresariais com organização e RLS', () => {
    for (const table of [
      'crm_worker_organization_settings',
      'crm_worker_cycles',
      'crm_dead_letter_actions',
    ]) {
      expect(sql.split(`create table public.${table}`)[1]?.split(');')[0]).toContain(
        'organization_id',
      );
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  });
  it('implementa cursores, fairness, leases e limites', () => {
    expect(sql).toContain('lead_cursor uuid');
    expect(sql).toContain('activity_cursor uuid');
    expect(sql).toContain('order by settings.last_scheduled_at nulls first');
    expect(sql).toContain('cycle_locked_until');
    expect(sql).toContain('max_events_per_organization');
    expect(sql).toContain('max_cycle_seconds');
  });
  it('nasce pausado em dry-run e revoga caminhos sem controle', () => {
    expect(sql).toContain('is_paused boolean not null default true');
    expect(sql).toContain('dry_run boolean not null default true');
    expect(sql).toContain(
      'revoke all on function public.execute_crm_automation_rule(uuid,uuid,uuid,uuid,uuid) from authenticated',
    );
    expect(sql).toContain('execute_crm_automation_rule_controlled');
    expect(sql).toContain("set status='pending',attempts=greatest(0,attempts-1)");
    expect(sql).toContain('dry_run_result=target_result');
    expect(sql).toContain('rule_control.is_paused');
    expect(sql).toContain('sequence.is_paused');
  });
  it('mantém dead-letter auditável e reprocessamento idempotente', () => {
    expect(sql).toContain('create table public.crm_dead_letter_actions');
    expect(sql).toContain('create or replace function public.requeue_crm_dead_letter');
    expect(sql).toContain("set status='pending',attempts=0");
    expect(sql).toContain("action in ('requeued','discarded','noted')");
    expect(sql).toContain('create or replace function public.note_crm_dead_letter');
  });
  it('mantém provas PostgreSQL A/B, rollback, resíduos e duas sessões reais', () => {
    expect(rlsSql).toContain('set local role authenticated');
    expect(rlsSql).toContain('crm_worker_heartbeats');
    expect(rlsSql).toContain('rollback;');
    expect(rlsSql).toContain('fixtures sentinela permaneceram');
    expect(concurrencySql).toContain("dblink_connect('worker_a'");
    expect(concurrencySql).toContain("dblink_connect('worker_b'");
    expect(concurrencySql).toContain('count(distinct event_id)');
    expect(concurrencySql).toContain('is_paused=false and dry_run=true');
    expect(concurrencySql).not.toContain('dry_run=false');
  });

  it('verifica o catálogo de staging sem alterar dados', () => {
    expect(stagingCatalogSql).toContain("current_setting('server_version_num')");
    expect(stagingCatalogSql).toContain("to_regclass('public.' || object_name)");
    expect(stagingCatalogSql).toContain("namespace.nspname='public'");
    expect(stagingCatalogSql).toContain('relation.relrowsecurity');
    expect(stagingCatalogSql).toContain("from pg_policies where schemaname='public'");
    expect(stagingCatalogSql).toContain('is_paused=true and dry_run=true');
    expect(stagingCatalogSql.trimEnd().endsWith('rollback;')).toBe(true);
  });
});
