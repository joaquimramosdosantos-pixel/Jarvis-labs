import { z } from 'zod';

import {
  activityPriorities,
  activityTypes,
  leadStatuses,
  leadTemperatures,
  opportunityStatuses,
} from '@/lib/crm/types';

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
const optionalEmail = z
  .union([z.email('Informe um e-mail válido.'), z.literal('')])
  .optional()
  .transform((value) => value || undefined);
const optionalPhone = z
  .union([
    z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{8,30}$/, 'Informe um telefone válido.'),
    z.literal(''),
  ])
  .optional()
  .transform((value) => value || undefined);
const money = z.coerce.number().min(0).max(999_999_999_999.99);
const probability = z.coerce.number().int().min(0).max(100);

export const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Informe o nome do contato.').max(160),
  email: optionalEmail,
  phone: optionalPhone,
  whatsapp: optionalPhone,
  jobTitle: optionalText(120),
  companyId: optionalUuid,
  source: optionalText(100),
  assignedTo: optionalUuid,
  status: z.enum(['active', 'inactive']).default('active'),
  notes: optionalText(5000),
  tags: optionalText(500),
});

export const companySchema = z.object({
  legalName: z.string().trim().min(2, 'Informe o nome da empresa.').max(160),
  tradeName: optionalText(160),
  taxId: z
    .union([z.string().regex(/^\d{14}$/, 'Informe 14 números no CNPJ.'), z.literal('')])
    .optional()
    .transform((value) => value || undefined),
  segment: optionalText(100),
  website: z
    .union([z.url('Informe uma URL válida.'), z.literal('')])
    .optional()
    .transform((value) => value || undefined),
  phone: optionalPhone,
  whatsapp: optionalPhone,
  email: optionalEmail,
  address: optionalText(300),
  city: optionalText(100),
  state: optionalText(100),
  country: z.string().trim().max(100).default('Brasil'),
  assignedTo: optionalUuid,
  status: z.enum(['active', 'inactive']).default('active'),
  notes: optionalText(5000),
});

export const leadSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do lead.').max(160),
  contactId: optionalUuid,
  companyId: optionalUuid,
  source: optionalText(100),
  campaign: optionalText(160),
  interest: optionalText(500),
  temperature: z.enum(leadTemperatures).default('cold'),
  qualification: optionalText(2000),
  assignedTo: optionalUuid,
  stageId: optionalUuid,
  status: z.enum(leadStatuses).default('new'),
  estimatedValue: money.default(0),
  probability: probability.default(0),
  nextAction: optionalText(500),
  nextActionAt: optionalText(40),
  lossReason: optionalText(1000),
});

export const opportunitySchema = z.object({
  title: z.string().trim().min(2, 'Informe o título.').max(180),
  leadId: optionalUuid,
  contactId: optionalUuid,
  companyId: optionalUuid,
  pipelineId: z.uuid('Selecione o pipeline.'),
  stageId: z.uuid('Selecione a etapa.'),
  assignedTo: optionalUuid,
  value: money.default(0),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase())
    .default('BRL'),
  probability: probability.default(0),
  expectedCloseDate: optionalText(20),
  status: z.enum(opportunityStatuses).default('open'),
  description: optionalText(5000),
  lossReason: optionalText(1000),
});

export const activitySchema = z.object({
  type: z.enum(activityTypes),
  title: z.string().trim().min(2, 'Informe o título.').max(180),
  description: optionalText(5000),
  contactId: optionalUuid,
  leadId: optionalUuid,
  opportunityId: optionalUuid,
  assignedTo: optionalUuid,
  scheduledAt: z.string().min(10, 'Informe a data e hora.'),
  priority: z.enum(activityPriorities).default('medium'),
  result: optionalText(3000),
});

export const pipelineSchema = z.object({ name: z.string().trim().min(2).max(100) });
export const stageSchema = z.object({
  name: z.string().trim().min(2).max(100),
  position: z.coerce.number().int().min(1).max(100),
  probability,
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(40).optional(),
  assignedTo: z.uuid().optional(),
  source: z.string().trim().max(100).optional(),
  pipelineId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sort: z.enum(['created_at', 'updated_at', 'name', 'value', 'scheduled_at']).default('created_at'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
});

export type ListQuery = z.infer<typeof listQuerySchema>;
