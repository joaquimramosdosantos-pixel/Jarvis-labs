import type { Metadata } from 'next';

import { Brand } from '@/components/brand';
import { OrganizationForm } from '@/components/app-forms';

export const metadata: Metadata = { title: 'Nova organização' };

export default function NewOrganizationPage() {
  return (
    <main className="min-h-screen px-5 py-6 sm:px-8">
      <Brand />
      <section className="mx-auto mt-20 max-w-xl">
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-cyan-300">
          Configuração inicial
        </p>
        <h1 className="mt-4 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
          Crie sua organização.
        </h1>
        <p className="mb-9 mt-3 text-slate-400">
          Todos os dados e permissões ficarão isolados neste ambiente empresarial.
        </p>
        <div className="surface p-6 sm:p-8">
          <OrganizationForm />
        </div>
      </section>
    </main>
  );
}
