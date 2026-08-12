import { describe, expect, it } from 'vitest';

import { isValidWorkerAuthorization } from './endpoint-auth';
import { fairOrganizationOrder } from './scheduler';
import { boundedBatchSize, nextCursor } from './worker';

describe('operação contínua do worker', () => {
  it('usa cursor keyset e reinicia somente ao concluir a página final', () => {
    expect(nextCursor([{ id: 'a' }, { id: 'b' }], 2)).toBe('b');
    expect(nextCursor([{ id: 'c' }], 2)).toBeNull();
    expect(nextCursor([], 2)).toBeNull();
  });

  it('prioriza organizações nunca processadas e depois a mais antiga', () => {
    const ordered = fairOrganizationOrder([
      { organization_id: 'b', last_scheduled_at: '2026-08-10T11:00:00Z' },
      { organization_id: 'c', last_scheduled_at: null },
      { organization_id: 'a', last_scheduled_at: '2026-08-10T10:00:00Z' },
    ]);
    expect(ordered.map((item) => item.organization_id)).toEqual(['c', 'a', 'b']);
  });

  it('rejeita endpoint sem bearer, com segredo curto ou incorreto', () => {
    const secret = 'a'.repeat(32);
    expect(isValidWorkerAuthorization(null, secret)).toBe(false);
    expect(isValidWorkerAuthorization(`Bearer ${secret}`, 'curto')).toBe(false);
    expect(isValidWorkerAuthorization(`Bearer ${'b'.repeat(32)}`, secret)).toBe(false);
    expect(isValidWorkerAuthorization(`Bearer ${secret}`, secret)).toBe(true);
  });

  it('limita tempestades pelo menor orçamento configurado', () => {
    expect(boundedBatchSize(1000, 200, 75)).toBe(75);
    expect(boundedBatchSize(1000, 1000, 1000)).toBe(200);
    expect(boundedBatchSize(0, 50, 50)).toBe(1);
  });
});
