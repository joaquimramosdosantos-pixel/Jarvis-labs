import { describe, expect, it } from 'vitest';

import { effectiveActivityStatus, opportunityStatusForStage } from './state';

describe('transições comerciais', () => {
  it('deriva o estado da oportunidade a partir da etapa', () => {
    expect(opportunityStatusForStage({ isWon: false, isLost: false })).toBe('open');
    expect(opportunityStatusForStage({ isWon: true, isLost: false })).toBe('won');
    expect(opportunityStatusForStage({ isWon: false, isLost: true })).toBe('lost');
  });

  it('marca atividade pendente vencida como atrasada sem alterar estados finais', () => {
    const now = new Date('2026-08-06T12:00:00Z');
    expect(effectiveActivityStatus('pending', '2026-08-06T11:00:00Z', now)).toBe('overdue');
    expect(effectiveActivityStatus('completed', '2026-08-06T11:00:00Z', now)).toBe('completed');
  });
});
