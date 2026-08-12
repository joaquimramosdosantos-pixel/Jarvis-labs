import type { Metadata } from 'next';

import { UpdatePasswordForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Atualizar senha' };

export default function UpdatePasswordPage() {
  return (
    <div className="w-full">
      <h1 className="font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Defina uma nova senha.
      </h1>
      <p className="mb-9 mt-3 text-slate-400">
        Escolha uma senha forte e exclusiva para a Jarvis Labs.
      </p>
      <UpdatePasswordForm />
    </div>
  );
}
