'use client';

export default function CrmError({ reset }: { reset: () => void }) {
  return (
    <div className="surface p-8">
      <h1 className="text-xl font-semibold">Não foi possível carregar o CRM</h1>
      <p className="mt-2 text-sm text-slate-500">
        Tente novamente. Se o problema persistir, revise a conexão com o banco.
      </p>
      <button
        onClick={reset}
        className="focus-ring mt-5 rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950"
      >
        Tentar novamente
      </button>
    </div>
  );
}
