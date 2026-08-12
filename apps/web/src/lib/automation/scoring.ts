export type ScoringWeights = {
  temperature: number;
  source: number;
  interest: number;
  estimated_value: number;
  qualification: number;
  recent_activity: number;
  response_speed: number;
  funnel_progress: number;
};
export type LeadScoreInput = {
  temperature: 'cold' | 'warm' | 'hot';
  source?: string | null;
  interest?: string | null;
  estimatedValue: number;
  qualification?: string | null;
  hasRecentActivity: boolean;
  responseMinutes?: number | null;
  probability: number;
};

export function calculateLeadScore(
  input: LeadScoreInput,
  weights: ScoringWeights,
  sourceScores: Record<string, number> = {},
) {
  const factors = {
    temperature: weights.temperature * { cold: 0.2, warm: 0.6, hot: 1 }[input.temperature],
    source:
      weights.source * Math.max(0, Math.min(1, (sourceScores[input.source ?? ''] ?? 0) / 100)),
    interest: input.interest?.trim() ? weights.interest : 0,
    estimated_value: weights.estimated_value * Math.min(1, input.estimatedValue / 100000),
    qualification: input.qualification?.trim() ? weights.qualification : 0,
    recent_activity: input.hasRecentActivity ? weights.recent_activity : 0,
    response_speed:
      input.responseMinutes == null
        ? 0
        : weights.response_speed *
          (input.responseMinutes <= 60 ? 1 : input.responseMinutes <= 1440 ? 0.5 : 0.1),
    funnel_progress: weights.funnel_progress * Math.max(0, Math.min(1, input.probability / 100)),
  };
  const maximum = Object.values(weights).reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const raw = Object.values(factors).reduce((sum, value) => sum + value, 0);
  return { score: Math.max(0, Math.min(100, Math.round((raw / maximum) * 100))), factors };
}
