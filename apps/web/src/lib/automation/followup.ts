export type FollowupStep = { id: string; position: number; delay_days: number; title: string };

export function nextFollowupStep(steps: FollowupStep[], currentStep: number, startedAt: Date) {
  const step = [...steps]
    .filter((item) => item.position > currentStep)
    .sort((a, b) => a.position - b.position)[0];
  if (!step) return null;
  const dueAt = new Date(startedAt);
  dueAt.setUTCDate(dueAt.getUTCDate() + step.delay_days);
  return { step, dueAt };
}

export function shouldStopFollowup(leadStatus: string, manualResponseAt?: string | null) {
  return ['converted', 'lost'].includes(leadStatus) || Boolean(manualResponseAt);
}
