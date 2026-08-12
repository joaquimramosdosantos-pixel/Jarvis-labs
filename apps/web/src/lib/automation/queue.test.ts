import { describe, expect, it } from 'vitest';
import { prioritizeWorkQueue, suggestNextBestAction } from './queue';

describe('fila e próxima melhor ação', () => {
  it('prioriza maior urgência', () => {
    expect(
      prioritizeWorkQueue([
        { id: 'low', type: 'hot_lead', title: 'L', priority: 50, href: '/' },
        { id: 'high', type: 'overdue_activity', title: 'H', priority: 100, href: '/' },
      ])[0]?.id,
    ).toBe('high');
  });
  it('sugere ações determinísticas', () => {
    expect(suggestNextBestAction({ entity: 'lead', status: 'new', hasActivity: false })).toContain(
      'primeiro contato',
    );
    expect(
      suggestNextBestAction({
        entity: 'opportunity',
        status: 'open',
        hasActivity: false,
        daysStale: 10,
      }),
    ).toContain('risco');
  });
});
