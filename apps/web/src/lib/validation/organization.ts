import { z } from 'zod';

export const slugSchema = z
  .string()
  .trim()
  .min(3, 'Use pelo menos 3 caracteres.')
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens.');

export const organizationSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da empresa.').max(120),
  slug: slugSchema,
  segment: z.string().trim().max(100).optional(),
});
