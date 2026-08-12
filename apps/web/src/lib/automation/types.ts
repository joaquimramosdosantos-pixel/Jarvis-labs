export const automationEvents = [
  'lead_created',
  'lead_updated',
  'lead_stage_changed',
  'opportunity_created',
  'opportunity_stage_changed',
  'opportunity_won',
  'opportunity_lost',
  'activity_created',
  'activity_completed',
  'activity_overdue',
] as const;
export const automationActionTypes = [
  'assign_owner',
  'set_lead_status',
  'set_temperature',
  'set_stage',
  'create_activity',
  'create_followup',
  'set_next_action',
  'set_next_action_date',
  'add_tag',
  'remove_tag',
  'add_note',
  'create_opportunity',
  'update_probability',
  'qualify_lead',
  'mark_opportunity_won',
  'mark_opportunity_lost',
] as const;

export type AutomationEventName = (typeof automationEvents)[number];
export type AutomationCondition = {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'exists';
  value?: unknown;
};
export type AutomationAction = {
  type: (typeof automationActionTypes)[number];
  value?: unknown;
  title?: string;
  delayDays?: number;
  pipelineId?: string;
  stageId?: string;
};
export type AutomationRule = {
  id: string;
  is_active: boolean;
  trigger_event: AutomationEventName;
  conditions: AutomationCondition[];
  actions: AutomationAction[];
  priority: number;
};
export type CommercialEvent = {
  id: string;
  name: AutomationEventName;
  organizationId: string;
  entityType: 'lead' | 'opportunity' | 'activity';
  entityId: string;
  data: Record<string, unknown>;
  chainId: string;
  depth: number;
  visitedRuleIds?: string[];
};
