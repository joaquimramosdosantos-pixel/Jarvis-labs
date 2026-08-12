import type { ActivityStatus, OpportunityStatus } from './types';

export function opportunityStatusForStage(stage: {
  isWon: boolean;
  isLost: boolean;
}): OpportunityStatus {
  if (stage.isWon) return 'won';
  if (stage.isLost) return 'lost';
  return 'open';
}

export function effectiveActivityStatus(
  status: ActivityStatus,
  scheduledAt: string,
  now = new Date(),
): ActivityStatus {
  return status === 'pending' && new Date(scheduledAt) < now ? 'overdue' : status;
}
