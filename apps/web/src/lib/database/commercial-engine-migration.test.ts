import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const sql = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260806230000_crm_commercial_engine.sql'),
  'utf8',
).toLowerCase();
const tables = [
  'crm_lead_tags',
  'crm_automation_rules',
  'crm_automation_runs',
  'crm_followup_sequences',
  'crm_followup_steps',
  'crm_followup_enrollments',
  'crm_sla_settings',
  'crm_scoring_settings',
  'crm_alerts',
  'crm_lead_scores',
];
describe('contrato do motor comercial', () => {
  it.each(tables)('habilita RLS em %s', (table) =>
    expect(sql).toContain(`alter table public.${table} enable row level security`),
  );
  it.each(tables)('mantém organização em %s', (table) => {
    const definition = sql.split(`create table public.${table}`)[1]?.split(');')[0];
    expect(definition).toContain('organization_id');
  });
  it('impede duplicação de evento, atividade e alerta', () => {
    expect(sql).toContain('unique (organization_id, idempotency_key)');
    expect(sql).toContain('crm_activities_automation_key_idx');
    expect(
      sql.match(/unique \(organization_id, idempotency_key\)/g)?.length,
    ).toBeGreaterThanOrEqual(2);
  });
  it('protege relações cross-tenant com chaves compostas', () => {
    expect(sql).toContain('foreign key (organization_id, rule_id)');
    expect(sql).toContain('foreign key (organization_id, sequence_id)');
    expect(sql).toContain('foreign key (organization_id, lead_id)');
  });
  it('não concede atualização de organization_id nem da origem', () => {
    expect(sql).not.toMatch(/grant update \([^;]*organization_id/);
    expect(sql).not.toContain('grant update (automation_key');
  });
});
