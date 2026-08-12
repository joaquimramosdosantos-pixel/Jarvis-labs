'use server';

import { redirect } from 'next/navigation';

import { getPublicEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { emailSchema, loginSchema, passwordSchema, signupSchema } from '@/lib/validation/auth';

export type FormState = { error?: string; success?: string };

function authError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (normalized.includes('already registered')) return 'Este e-mail já possui uma conta.';
  if (normalized.includes('rate limit')) return 'Muitas tentativas. Aguarde alguns minutos.';
  return 'Não foi possível concluir a solicitação. Tente novamente.';
}

export async function login(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Revise os dados.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: authError(error.message) };

  const requested = formData.get('returnTo');
  const returnTo =
    typeof requested === 'string' && requested.startsWith('/') && !requested.startsWith('//')
      ? requested
      : '/app';
  redirect(returnTo);
}

export async function signup(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Revise os dados.' };

  const supabase = await createClient();
  const env = getPublicEnv();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.name },
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/app`,
    },
  });

  if (error) return { error: authError(error.message) };
  return { success: 'Conta criada. Confira seu e-mail para confirmar o acesso.' };
}

export async function recoverPassword(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(formData.get('email'));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const env = getPublicEnv();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/atualizar-senha`,
  });

  if (error) return { error: authError(error.message) };
  return { success: 'Se a conta existir, enviaremos as instruções por e-mail.' };
}

export async function updatePassword(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = passwordSchema.safeParse(formData.get('password'));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: authError(error.message) };
  return { success: 'Senha atualizada. Você já pode acessar o painel.' };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/entrar');
}
