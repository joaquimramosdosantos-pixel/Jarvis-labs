import { z } from 'zod';

export const agentSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do agente.').max(100),
  description: z.string().trim().max(500).optional(),
  purpose: z.string().trim().min(3, 'Informe a finalidade.').max(200),
  provider: z.string().trim().max(60).optional(),
  model: z.string().trim().max(100).optional(),
  systemInstructions: z.string().trim().max(20_000).optional(),
});
