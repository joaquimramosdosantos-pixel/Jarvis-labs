import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260811140000_growth_engine_governed.sql'),
  'utf8',
).toLowerCase();

describe('Growth migration contract', () => {
  it('requires organization_id on every Growth business table', () => {
    const tables = [
      'growth_campaigns',
      'growth_content_calendar',
      'growth_content_assets',
      'growth_leads',
      'growth_lead_interactions',
      'growth_proposals',
      'growth_payments',
      'growth_agent_tasks',
      'growth_agent_logs',
      'growth_campaign_metrics',
      'growth_sales_metrics',
    ];
    for (const table of tables) {
      expect(sql).toContain(`create table public.${table}`);
      expect(sql).toContain(`alter table public.${table} force row level security`);
    }
    expect(sql.match(/organization_id uuid not null/g)).toHaveLength(tables.length);
    expect(sql).not.toMatch(/using \(\s*organization_id is null or/);
    expect(sql).not.toContain("auth.role() = 'authenticated'");
  });

  it('uses composite tenant foreign keys and consent proof', () => {
    expect(sql).toContain('foreign key (lead_id, organization_id)');
    expect(sql).toContain('foreign key (campaign_id, organization_id)');
    expect(sql).toContain('foreign key (task_id, organization_id)');
    expect(sql).toContain('consent_source is not null');
    expect(sql).toContain('unique (organization_id, idempotency_key)');
  });
});
