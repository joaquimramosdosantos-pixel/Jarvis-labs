import type { Metadata } from 'next';
import Link from 'next/link';

import { SignupForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Criar conta' };

export default function SignupPage() {
  return (
    <div className="w-full">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-300">
        Primeiro passo
      </p>
      <h1 className="mt-4 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Crie sua conta.
      </h1>
      <p className="mb-9 mt-3 text-slate-400">Depois você configurará sua primeira organização.</p>
      <SignupForm />
      <p className="mt-8 text-center text-sm text-slate-500">
        Já possui conta?{' '}
        <Link href="/entrar" className="text-cyan-200 hover:text-cyan-100">
          Entrar
        </Link>
      </p>
    </div>
  );
}
