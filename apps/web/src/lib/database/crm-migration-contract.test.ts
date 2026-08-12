import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260806213000_crm_foundation.sql'),
  'utf8',
).toLowerCase();
const businessTables = [
  'crm_companies',
  'crm_contacts',
  'crm_tags',
  'crm_contact_tags',
  'crm_leads',
  'crm_pipelines',
  'crm_pipeline_stages',
  'crm_opportunities',
  'crm_activities',
  'crm_history',
];

describe('contrato multiempresa do CRM', () => {
  it.each(businessTables)('habilita RLS em %s', (table) => {
    expect(migration).toContain(`alter table public.${table} enable row level security`);
  });

  it.each(businessTables)('mantém organization_id em %s', (table) => {
    const definition = migration.split(`create table public.${table}`)[1]?.split(');')[0];
    expect(definition).toContain('organization_id uuid not null');
  });

  it('usa chaves compostas para impedir referências cruzadas', () => {
    expect(migration).toContain('foreign key (organization_id, company_id)');
    expect(migration).toContain('foreign key (organization_id, pipeline_id, stage_id)');
    expect(migration).toContain('references public.organization_members(organization_id, user_id)');
  });

  it('mantém o histórico imutável para clientes autenticados', () => {
    expect(migration).toContain('grant select on public.crm_history to authenticated');
    expect(migration).not.toContain('grant insert on public.crm_history to authenticated');
    expect(migration).not.toContain('grant update on public.crm_history to authenticated');
  });

  it('valida organização e pipeline no movimento do Kanban', () => {
    expect(migration).toContain('organization_id = opportunity_row.organization_id');
    expect(migration).toContain('pipeline_id = opportunity_row.pipeline_id');
    expect(migration).toContain("when stage_row.is_won then 'won'");
  });
});
