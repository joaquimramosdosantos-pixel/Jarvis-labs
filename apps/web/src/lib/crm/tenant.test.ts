import { describe, expect, it } from 'vitest';

import { assertSameOrganization, buildTenantSearch } from './tenant';

describe('defesa multiempresa dos serviços', () => {
  it('rejeita referência de outra organização', () => {
    expect(() => assertSameOrganization('org-a', [{ organization_id: 'org-b' }])).toThrow(
      'Referência externa',
    );
  });

  it('aceita somente registros da organização esperada', () => {
    expect(() => assertSameOrganization('org-a', [{ organization_id: 'org-a' }])).not.toThrow();
  });

  it('neutraliza curingas e separadores na busca', () => {
    expect(buildTenantSearch('100%,admin_')).toBe('100\\% admin\\_');
  });
});
