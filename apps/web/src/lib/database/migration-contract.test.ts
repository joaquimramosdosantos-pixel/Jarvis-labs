import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(process.cwd(), '../../supabase/migrations/20260806130000_jarvis_core_foundation.sql'),
  'utf8',
).toLowerCase();

describe('contrato de isolamento do banco', () => {
  it.each(['profiles', 'organizations', 'organization_members', 'agents', 'activity_logs'])(
    'habilita RLS em %s',
    (table) => expect(migration).toContain(`alter table public.${table} enable row level security`),
  );

  it('vincula todas as entidades empresariais à organização', () => {
    for (const table of ['organization_members', 'agents', 'activity_logs']) {
      const definition = migration.split(`create table public.${table}`)[1]?.split(');')[0];
      expect(definition).toContain('organization_id uuid not null');
    }
  });

  it('não concede gravação direta nos registros de auditoria', () => {
    expect(migration).toContain('grant select on public.activity_logs to authenticated');
    expect(migration).not.toContain('grant insert on public.activity_logs to authenticated');
  });
});
