import type { Metadata } from 'next';
import Link from 'next/link';

import { LoginForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ retorno?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="w-full">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300">Área segura</p>
      <h1 className="mt-4 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Bem-vindo de volta.
      </h1>
      <p className="mb-9 mt-3 text-slate-400">Entre para acessar sua organização.</p>
      <LoginForm returnTo={params.retorno} />
      <p className="mt-8 text-center text-sm text-slate-500">
        Ainda não possui conta?{' '}
        <Link href="/cadastro" className="text-cyan-200 hover:text-cyan-100">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
