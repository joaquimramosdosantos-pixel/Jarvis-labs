import Link from 'next/link';

export default function AccessDeniedPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="surface max-w-lg p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[.25em] text-amber-300">
          Acesso negado
        </p>
        <h1 className="mt-4 font-[var(--font-display)] text-3xl font-semibold">
          Esta área não está disponível para você.
        </h1>
        <p className="mt-4 text-slate-400">
          Sua conta não pertence à organização solicitada ou seu papel não possui essa permissão.
        </p>
        <Link
          href="/app"
          className="focus-ring mt-8 inline-flex rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950"
        >
          Voltar ao painel
        </Link>
      </div>
    </main>
  );
}
