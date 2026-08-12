import { describe, expect, it } from 'vitest';
import { calculateLeadScore, type ScoringWeights } from './scoring';

const weights: ScoringWeights = {
  temperature: 25,
  source: 10,
  interest: 10,
  estimated_value: 15,
  qualification: 15,
  recent_activity: 10,
  response_speed: 5,
  funnel_progress: 10,
};
describe('lead scoring determinístico', () => {
  it('é reproduzível, limitado a 0..100 e expõe fatores', () => {
    const input = {
      temperature: 'hot' as const,
      source: 'indicação',
      interest: 'CRM',
      estimatedValue: 100000,
      qualification: 'BANT',
      hasRecentActivity: true,
      responseMinutes: 30,
      probability: 100,
    };
    const first = calculateLeadScore(input, weights, { indicação: 100 });
    expect(first).toEqual(calculateLeadScore(input, weights, { indicação: 100 }));
    expect(first.score).toBe(100);
    expect(first.factors.temperature).toBe(25);
  });
  it('não inventa pontos sem evidências', () => {
    expect(
      calculateLeadScore(
        { temperature: 'cold', estimatedValue: 0, hasRecentActivity: false, probability: 0 },
        weights,
      ).score,
    ).toBe(5);
  });
});
