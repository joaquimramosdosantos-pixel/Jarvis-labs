import { z } from 'zod';

import { automationActionTypes, automationEvents } from '@/lib/automation/types';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);
const optionalUuid = z
  .union([z.uuid(), z.literal('')])
  .optional()
  .transform((value) => value || undefined);

export const automationRuleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optionalText(1000),
  triggerEvent: z.enum(automationEvents),
  conditionField: optionalText(80),
  conditionOperator: z
    .enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'exists'])
    .default('eq'),
  conditionValue: optionalText(300),
  actionType: z.enum(automationActionTypes),
  actionValue: optionalText(500),
  actionTitle: optionalText(180),
  delayDays: z.coerce.number().int().min(0).max(365).default(0),
  pipelineId: optionalUuid,
  stageId: optionalUuid,
  priority: z.coerce.number().int().min(1).max(1000).default(100),
  isActive: z
    .union([z.literal('on'), z.literal('true')])
    .optional()
    .transform(Boolean),
});

export const followupSequenceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optionalText(1000),
});
export const followupStepSchema = z.object({
  position: z.coerce.number().int().min(1).max(100),
  delayDays: z.coerce.number().int().min(0).max(365),
  title: z.string().trim().min(2).max(180),
  activityType: z
    .enum(['task', 'call', 'meeting', 'email', 'whatsapp', 'follow_up', 'note'])
    .default('follow_up'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
});
export const enrollmentSchema = z.object({
  sequenceId: z.uuid(),
  leadId: z.uuid(),
  assignedTo: optionalUuid,
});
export const slaSettingsSchema = z.object({
  firstContactMinutes: z.coerce.number().int().min(5).max(43200),
  followupHours: z.coerce.number().int().min(1).max(8760),
  staleOpportunityDays: z.coerce.number().int().min(1).max(365),
  overdueActivityLimit: z.coerce.number().int().min(0).max(10000),
});
export const scoringSettingsSchema = z.object({
  temperature: z.coerce.number().min(0).max(100),
  source: z.coerce.number().min(0).max(100),
  interest: z.coerce.number().min(0).max(100),
  estimatedValue: z.coerce.number().min(0).max(100),
  qualification: z.coerce.number().min(0).max(100),
  recentActivity: z.coerce.number().min(0).max(100),
  responseSpeed: z.coerce.number().min(0).max(100),
  funnelProgress: z.coerce.number().min(0).max(100),
  sourceScores: optionalText(2000),
});
export const alertLifecycleSchema = z.object({
  action: z.enum(['acknowledge', 'resolve', 'dismiss']),
  assignedTo: optionalUuid,
  resolution: optionalText(2000),
});
export const workerPauseSchema = z.object({
  paused: z.enum(['true', 'false']).transform((value) => value === 'true'),
  reason: optionalText(500),
});
export const deadLetterActionSchema = z.object({
  action: z.enum(['requeue', 'discard', 'note']),
  note: z.string().trim().min(3).max(2000),
});
