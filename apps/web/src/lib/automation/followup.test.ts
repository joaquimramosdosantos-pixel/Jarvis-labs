import { describe, expect, it } from 'vitest';
import { nextFollowupStep, shouldStopFollowup } from './followup';

describe('sequência de follow-up', () => {
  const steps = [
    { id: 'a', position: 1, delay_days: 0, title: 'Dia 0' },
    { id: 'b', position: 2, delay_days: 2, title: 'Dia 2' },
  ];
  it('agenda a próxima etapa pelo deslocamento determinístico', () => {
    const next = nextFollowupStep(steps, 1, new Date('2026-08-06T00:00:00Z'));
    expect(next?.step.id).toBe('b');
    expect(next?.dueAt.toISOString()).toBe('2026-08-08T00:00:00.000Z');
  });
  it('encerra após última etapa, conversão, perda ou resposta manual', () => {
    expect(nextFollowupStep(steps, 2, new Date())).toBeNull();
    expect(shouldStopFollowup('converted')).toBe(true);
    expect(shouldStopFollowup('lost')).toBe(true);
    expect(shouldStopFollowup('new', '2026-08-06')).toBe(true);
    expect(shouldStopFollowup('new')).toBe(false);
  });
});
