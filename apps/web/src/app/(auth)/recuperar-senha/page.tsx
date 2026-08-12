import type { Metadata } from 'next';
import Link from 'next/link';

import { RecoverForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Recuperar senha' };

export default function RecoverPage() {
  return (
    <div className="w-full">
      <h1 className="font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Recuperar acesso.
      </h1>
      <p className="mb-9 mt-3 text-slate-400">
        Enviaremos um link seguro para redefinir sua senha.
      </p>
      <RecoverForm />
      <p className="mt-8 text-center text-sm">
        <Link href="/entrar" className="text-cyan-200">
          Voltar para o login
        </Link>
      </p>
    </div>
  );
}
