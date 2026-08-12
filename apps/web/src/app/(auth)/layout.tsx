import Link from 'next/link';

import { Brand } from '@/components/brand';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[.8fr_1.2fr]">
      <section className="flex flex-col px-5 py-6 sm:px-10">
        <Brand />
        <div className="mx-auto flex w-full max-w-md flex-1 items-center py-16">{children}</div>
      </section>
      <aside className="relative hidden overflow-hidden border-l bg-slate-950 lg:flex lg:items-end lg:p-14">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(34,211,238,.18),transparent_35%),linear-gradient(rgba(103,232,249,.035)_1px,transparent_1px),linear-gradient(90deg,rgba(103,232,249,.035)_1px,transparent_1px)] bg-[size:auto,42px_42px,42px_42px]" />
        <blockquote className="relative max-w-xl font-[var(--font-display)] text-4xl font-medium leading-tight tracking-tight text-slate-200">
          “Tecnologia útil começa com contexto, controle e responsabilidade.”
        </blockquote>
      </aside>
      <Link href="/" className="sr-only">
        Voltar ao início
      </Link>
    </main>
  );
}
