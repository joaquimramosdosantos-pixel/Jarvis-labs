import { describe, expect, it } from 'vitest';
import { detectSlaViolations } from './sla';

describe('SLA comercial', () => {
  it('detecta primeiro contato, oportunidade parada e excesso vencido', () => {
    const result = detectSlaViolations(
      {
        leads: [{ id: 'l1', status: 'new', createdAt: '2026-08-06T08:00:00Z' }],
        opportunities: [{ id: 'o1', status: 'open', updatedAt: '2026-07-01T00:00:00Z' }],
        activities: [{ id: 'a1', status: 'pending', scheduledAt: '2026-08-05T00:00:00Z' }],
      },
      {
        firstContactMinutes: 60,
        followupHours: 48,
        staleOpportunityDays: 14,
        overdueActivityLimit: 0,
      },
      new Date('2026-08-06T12:00:00Z'),
    );
    expect(result.map((item) => item.type)).toEqual([
      'first_contact_sla',
      'stale_opportunity',
      'overdue_activity_limit',
    ]);
  });
  it('ignora entidades dentro do prazo ou finalizadas', () => {
    expect(
      detectSlaViolations(
        {
          leads: [{ id: 'l1', status: 'converted', createdAt: '2026-01-01' }],
          opportunities: [{ id: 'o1', status: 'won', updatedAt: '2026-01-01' }],
          activities: [],
        },
        {
          firstContactMinutes: 60,
          followupHours: 48,
          staleOpportunityDays: 14,
          overdueActivityLimit: 5,
        },
        new Date('2026-08-06'),
      ),
    ).toEqual([]);
  });
});
