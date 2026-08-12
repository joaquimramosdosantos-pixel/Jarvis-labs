export const leadTemperatures = ['cold', 'warm', 'hot'] as const;
export const leadStatuses = [
  'new',
  'contacted',
  'qualified',
  'unqualified',
  'converted',
  'lost',
] as const;
export const opportunityStatuses = ['open', 'won', 'lost', 'cancelled'] as const;
export const activityTypes = [
  'task',
  'call',
  'meeting',
  'email',
  'whatsapp',
  'follow_up',
  'note',
] as const;
export const activityStatuses = ['pending', 'completed', 'cancelled', 'overdue'] as const;
export const activityPriorities = ['low', 'medium', 'high', 'urgent'] as const;

export type LeadStatus = (typeof leadStatuses)[number];
export type OpportunityStatus = (typeof opportunityStatuses)[number];
export type ActivityStatus = (typeof activityStatuses)[number];

export type CrmMetricsInput = {
  leads: {
    status: LeadStatus;
    created_at: string;
    source?: string | null;
    assigned_to?: string | null;
  }[];
  opportunities: {
    status: OpportunityStatus;
    value: number;
    probability: number;
    created_at: string;
    pipeline_id: string;
    assigned_to?: string | null;
  }[];
  activities: { status: ActivityStatus; scheduled_at: string; assigned_to?: string | null }[];
};

export type CrmMetricFilters = {
  from?: Date;
  to?: Date;
  pipelineId?: string;
  assignedTo?: string;
  source?: string;
  now?: Date;
};
