import { z } from 'zod';

export const emailSchema = z.email('Informe um e-mail válido.').trim().toLowerCase();
export const passwordSchema = z
  .string()
  .min(10, 'A senha deve ter pelo menos 10 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')
  .regex(/[a-z]/, 'Inclua uma letra minúscula.')
  .regex(/[A-Z]/, 'Inclua uma letra maiúscula.')
  .regex(/[0-9]/, 'Inclua um número.');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1) });
export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(100),
  email: emailSchema,
  password: passwordSchema,
});
