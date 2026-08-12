import { describe, expect, it } from 'vitest';

import { calculateCrmMetrics } from './metrics';

describe('métricas reais do CRM', () => {
  it('calcula valores, ponderação, conversão e atrasos', () => {
    const metrics = calculateCrmMetrics(
      {
        leads: [
          { status: 'new', created_at: '2026-08-01T00:00:00Z' },
          { status: 'qualified', created_at: '2026-08-02T00:00:00Z' },
        ],
        opportunities: [
          {
            status: 'open',
            value: 1000,
            probability: 50,
            created_at: '2026-08-02T00:00:00Z',
            pipeline_id: 'p1',
          },
          {
            status: 'won',
            value: 500,
            probability: 100,
            created_at: '2026-08-02T00:00:00Z',
            pipeline_id: 'p1',
          },
          {
            status: 'lost',
            value: 200,
            probability: 0,
            created_at: '2026-08-02T00:00:00Z',
            pipeline_id: 'p1',
          },
        ],
        activities: [
          { status: 'pending', scheduled_at: '2026-08-05T10:00:00Z' },
          { status: 'pending', scheduled_at: '2026-08-07T10:00:00Z' },
          { status: 'completed', scheduled_at: '2026-08-01T10:00:00Z' },
        ],
      },
      { now: new Date('2026-08-06T12:00:00Z') },
    );
    expect(metrics.pipelineValue).toBe(1000);
    expect(metrics.weightedValue).toBe(500);
    expect(metrics.conversionRate).toBe(50);
    expect(metrics.overdueActivities).toBe(1);
    expect(metrics.upcomingActivities).toHaveLength(1);
  });
});
