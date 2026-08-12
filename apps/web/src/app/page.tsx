import Link from 'next/link';

import { Brand } from '@/components/brand';

const products = [
  {
    number: '01',
    name: 'Jarvis Core',
    description:
      'A base operacional multiempresa para organizar agentes, acesso, atividade e consumo de IA.',
    state: 'Em construção',
  },
  {
    number: '02',
    name: 'Jarvis Growth AI',
    description:
      'Inteligência para transformar sinais comerciais em processos de marketing e vendas.',
    state: 'Roadmap',
  },
  {
    number: '03',
    name: 'Jarvis SaaS Builder',
    description:
      'Um ambiente futuro para idealizar, validar e operar produtos digitais com método.',
    state: 'Roadmap',
  },
];

export default function HomePage() {
  return (
    <main className="overflow-hidden">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-6 sm:px-8">
        <Brand />
        <nav className="flex items-center gap-2" aria-label="Acesso">
          <Link
            href="/entrar"
            className="focus-ring rounded-xl px-4 py-2.5 text-sm text-slate-300 hover:text-white"
          >
            Entrar
          </Link>
          <Link
            href="/cadastro"
            className="focus-ring rounded-xl bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-200"
          >
            Criar conta
          </Link>
        </nav>
      </header>

      <section className="relative mx-auto grid min-h-[72vh] max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.15fr_.85fr] lg:py-28">
        <div>
          <p className="mb-7 text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300">
            Inteligência operacional, com controle
          </p>
          <h1 className="max-w-4xl font-[var(--font-display)] text-5xl font-semibold leading-[0.98] tracking-[-0.05em] text-white sm:text-7xl">
            Empresas melhores são construídas com sistemas melhores.
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-8 text-slate-400">
            A Jarvis Labs conecta inteligência artificial, operação e visão de negócio em uma
            plataforma segura — da primeira decisão ao crescimento sustentável.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/cadastro"
              className="focus-ring rounded-xl bg-cyan-300 px-6 py-3.5 text-center text-sm font-semibold text-slate-950 hover:bg-cyan-200"
            >
              Começar com o Jarvis Core
            </Link>
            <a
              href="#produtos"
              className="focus-ring rounded-xl border px-6 py-3.5 text-center text-sm font-semibold text-slate-200 hover:border-slate-600"
            >
              Conhecer a plataforma
            </a>
          </div>
        </div>

        <div
          className="surface relative min-h-[420px] overflow-hidden p-7 sm:p-10"
          aria-hidden="true"
        >
          <div className="absolute inset-0 bg-[linear-gradient(rgba(103,232,249,.04)_1px,transparent_1px),linear-gradient(90deg,rgba(103,232,249,.04)_1px,transparent_1px)] bg-[size:36px_36px]" />
          <div className="relative flex h-full flex-col justify-between gap-20">
            <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-slate-500">
              <span>Jarvis Core</span>
              <span className="text-emerald-300">Base ativa</span>
            </div>
            <div>
              <div className="mb-4 h-px w-full bg-gradient-to-r from-cyan-300/80 to-transparent" />
              <p className="font-[var(--font-display)] text-3xl font-medium tracking-tight text-slate-100">
                Clareza para decidir.
                <br />
                Estrutura para executar.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs text-slate-500">
              <span className="rounded-lg border p-3">Organizações</span>
              <span className="rounded-lg border p-3">Agentes</span>
              <span className="rounded-lg border p-3">Auditoria</span>
            </div>
          </div>
        </div>
      </section>

      <section id="produtos" className="border-y bg-slate-950/35">
        <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-cyan-300">
            Uma plataforma, três frentes
          </p>
          <h2 className="mt-5 max-w-2xl font-[var(--font-display)] text-4xl font-semibold tracking-tight sm:text-5xl">
            Da operação essencial à criação de novos negócios.
          </h2>
          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border bg-slate-800 lg:grid-cols-3">
            {products.map((product) => (
              <article key={product.name} className="bg-ink p-7 sm:p-9">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{product.number}</span>
                  <span>{product.state}</span>
                </div>
                <h3 className="mt-16 font-[var(--font-display)] text-2xl font-semibold">
                  {product.name}
                </h3>
                <p className="mt-4 leading-7 text-slate-400">{product.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 text-center sm:px-8">
        <p className="font-[var(--font-display)] text-3xl font-medium tracking-tight sm:text-5xl">
          Comece pela fundação.
        </p>
        <p className="mx-auto mt-5 max-w-xl text-slate-400">
          Crie sua organização e prepare uma operação de IA com isolamento, permissões e
          rastreabilidade desde o primeiro dia.
        </p>
        <Link
          href="/cadastro"
          className="focus-ring mt-9 inline-flex rounded-xl bg-cyan-300 px-6 py-3.5 text-sm font-semibold text-slate-950 hover:bg-cyan-200"
        >
          Criar minha conta
        </Link>
      </section>

      <footer className="border-t px-5 py-8 text-center text-sm text-slate-600">
        © {new Date().getFullYear()} Jarvis Labs. Construindo inteligência com responsabilidade.
      </footer>
    </main>
  );
}
