import { describe, expect, it } from 'vitest';

import { can } from './permissions';

describe('central de autorização', () => {
  it('permite ao proprietário administrar membros e agentes', () => {
    expect(can('owner', 'members:manage')).toBe(true);
    expect(can('owner', 'agents:disable')).toBe(true);
  });

  it('impede o visualizador de alterar dados', () => {
    expect(can('viewer', 'organization:update')).toBe(false);
    expect(can('viewer', 'agents:create')).toBe(false);
  });

  it('limita o operador à criação e leitura de agentes', () => {
    expect(can('operator', 'agents:create')).toBe(true);
    expect(can('operator', 'agents:update')).toBe(false);
    expect(can('operator', 'activity:read')).toBe(false);
  });

  it('centraliza as permissões do CRM por papel', () => {
    expect(can('manager', 'crm:pipeline:manage')).toBe(true);
    expect(can('operator', 'crm:write')).toBe(true);
    expect(can('operator', 'crm:pipeline:manage')).toBe(false);
    expect(can('viewer', 'crm:read')).toBe(true);
    expect(can('viewer', 'crm:write')).toBe(false);
    expect(can('manager', 'crm:automation:manage')).toBe(true);
    expect(can('operator', 'crm:automation:run')).toBe(true);
    expect(can('operator', 'crm:automation:manage')).toBe(false);
    expect(can('viewer', 'crm:automation:run')).toBe(false);
  });
});
