import { z } from 'zod';

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

const workerEnvSchema = z.object({
  WORKER_INTERNAL_SECRET: z.string().min(32),
  WORKER_SUPABASE_EMAIL: z.email(),
  WORKER_SUPABASE_PASSWORD: z.string().min(16),
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  });

  if (!result.success) {
    throw new Error(
      `Configuração de ambiente inválida: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
    );
  }

  return result.data;
}

export function getWorkerEnv(): WorkerEnv {
  const result = workerEnvSchema.safeParse({
    WORKER_INTERNAL_SECRET: process.env.WORKER_INTERNAL_SECRET,
    WORKER_SUPABASE_EMAIL: process.env.WORKER_SUPABASE_EMAIL,
    WORKER_SUPABASE_PASSWORD: process.env.WORKER_SUPABASE_PASSWORD,
  });
  if (!result.success) throw new Error('Configuração segura do worker ausente ou inválida.');
  return result.data;
}
