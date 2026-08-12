import Link from 'next/link';

import { disableAgent } from '@/app/app/actions';
import { AgentForm } from '@/components/app-forms';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

export default async function AgentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'agents:read');
  const { data: agents } = await supabase
    .from('agents')
    .select('id, name, description, purpose, provider, model, status, created_at')
    .eq('organization_id', organization.id)
    .order('created_at', { ascending: false });
  const disable = disableAgent.bind(null, slug);

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">Configuração</p>
      <h1 className="mt-3 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
        Agentes de IA
      </h1>
      <p className="mt-2 text-slate-500">
        Cadastre configurações com segurança. A execução por API ainda não está habilitada.
      </p>
      <section className="mt-8 grid gap-7 xl:grid-cols-[.9fr_1.1fr]">
        <article className="surface p-6">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Agentes cadastrados</h2>
          {agents?.length ? (
            <ul className="mt-5 grid gap-3">
              {agents.map((agent) => (
                <li key={agent.id} className="rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{agent.name}</p>
                      <p className="mt-1 text-sm text-slate-500">{agent.purpose}</p>
                    </div>
                    <span className="rounded-full border px-2.5 py-1 text-xs text-slate-400">
                      {agent.status === 'active' ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <div className="mt-4 flex gap-3 text-xs">
                    {can(role, 'agents:update') ? (
                      <Link
                        href={`/app/${slug}/agentes/${agent.id}`}
                        className="text-cyan-200 hover:text-cyan-100"
                      >
                        Editar
                      </Link>
                    ) : null}
                    {agent.status === 'active' && can(role, 'agents:disable') ? (
                      <form action={disable}>
                        <input type="hidden" name="agentId" value={agent.id} />
                        <button className="text-amber-300 hover:text-amber-200">Desativar</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed p-7 text-center">
              <p className="text-sm text-slate-300">Nenhum agente cadastrado.</p>
              <p className="mt-2 text-xs text-slate-600">Use o formulário para criar o primeiro.</p>
            </div>
          )}
        </article>
        {can(role, 'agents:create') ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">Novo agente</h2>
            <AgentForm slug={slug} />
          </article>
        ) : (
          <article className="surface p-6 text-sm text-slate-400">
            Seu papel permite visualizar agentes, mas não cadastrar novos.
          </article>
        )}
      </section>
    </div>
  );
}
