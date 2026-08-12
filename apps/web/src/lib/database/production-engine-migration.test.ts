import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260806233000_crm_production_engine.sql'),
  'utf8',
).toLowerCase();

describe('contrato de produção do motor comercial', () => {
  it('mantém outbox e heartbeat isolados por organização com RLS', () => {
    for (const table of ['crm_event_outbox', 'crm_worker_heartbeats']) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
      expect(sql.split(`create table public.${table}`)[1]?.split(');')[0]).toContain(
        'organization_id',
      );
    }
    expect(sql).toContain('unique (organization_id, idempotency_key)');
    expect(sql).toContain('foreign key (organization_id, causation_id)');
  });

  it('gera eventos no banco, independentemente de server actions', () => {
    expect(sql).toContain('create or replace function public.crm_enqueue_change()');
    expect(sql).toContain('create trigger crm_leads_enqueue');
    expect(sql).toContain('create trigger crm_opportunities_enqueue');
    expect(sql).toContain('create trigger crm_activities_enqueue');
    expect(sql).toContain('on conflict (organization_id, idempotency_key) do nothing');
  });

  it('implementa claim concorrente, recuperação de lock e dead-letter', () => {
    expect(sql).toContain('for update skip locked');
    expect(sql).toContain("status = 'processing' and locked_at < now() - interval '15 minutes'");
    expect(sql).toContain("then 'dead_letter'");
    expect(sql).toContain('power(2, attempts)');
    expect(sql).toContain('and locked_by = target_worker_id');
  });

  it('agenda SLA, follow-ups e atividades vencidas de forma idempotente', () => {
    const recurring =
      sql.split('create or replace function public.enqueue_crm_recurring_events')[1] ?? '';
    expect(recurring).toContain("'activity_overdue'");
    expect(recurring).toContain("'followup_due'");
    expect(recurring).toContain("'sla_due'");
    expect(
      recurring.match(/on conflict \(organization_id,idempotency_key\) do nothing/g),
    ).toHaveLength(3);
  });

  it('executa ações em subtransação atômica e registra a ação que falhou', () => {
    const execution = sql.split('create or replace function public.execute_crm_automation_rule')[1];
    expect(execution).toContain('begin\n    for action_item');
    expect(execution).toContain('exception when others then');
    expect(execution).toContain('failed_action_index=action_index');
    expect(execution).toContain("status='failed', actions_executed='[]'::jsonb");
    expect(execution).toContain('idempotency_key = rule_row.id ||');
  });

  it('não permite adulterar outbox, heartbeat ou histórico diretamente', () => {
    expect(sql).not.toContain('grant insert on public.crm_event_outbox');
    expect(sql).not.toContain('grant update on public.crm_event_outbox');
    expect(sql).not.toContain('grant insert on public.crm_worker_heartbeats');
    expect(sql).toContain('revoke update on public.crm_automation_runs from authenticated');
  });

  it('modela o ciclo completo de alertas', () => {
    expect(sql).toContain("status in ('open','acknowledged','resolved','dismissed')");
    expect(sql).toContain('acknowledged_by uuid');
    expect(sql).toContain('resolved_by uuid');
    expect(sql).toContain('dismissed_by uuid');
    expect(sql).toContain('foreign key (organization_id, assigned_to)');
  });
});
