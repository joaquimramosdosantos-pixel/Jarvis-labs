import Link from 'next/link';

import { requireOrganization } from '@/lib/auth/authorization';

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="surface p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-5 font-[var(--font-display)] text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-slate-600">{note}</p>
    </article>
  );
}

export default async function DashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization } = await requireOrganization(slug, 'organization:read');
  const [members, agents, leads, opportunities, activity] = await Promise.all([
    supabase
      .from('organization_members')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'active'),
    supabase
      .from('agents')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .neq('status', 'archived'),
    supabase
      .from('crm_leads')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .not('status', 'in', '(lost,converted)'),
    supabase
      .from('crm_opportunities')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'open'),
    supabase
      .from('activity_logs')
      .select('id, action, entity_type, created_at')
      .eq('organization_id', organization.id)
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">
            Jarvis Core
          </p>
          <h1 className="mt-3 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
            Visão geral
          </h1>
          <p className="mt-2 text-slate-500">A base operacional de {organization.name}.</p>
        </div>
        <Link
          href={`/app/${slug}/agentes`}
          className="focus-ring rounded-xl bg-cyan-300 px-5 py-3 text-center text-sm font-semibold text-slate-950"
        >
          Cadastrar agente
        </Link>
      </div>
      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Usuários" value={String(members.count ?? 0)} note="Membros ativos" />
        <Metric
          label="Agentes"
          value={String(agents.count ?? 0)}
          note="Cadastrados na organização"
        />
        <Metric label="Leads" value={String(leads.count ?? 0)} note="Em acompanhamento" />
        <Metric
          label="Oportunidades"
          value={String(opportunities.count ?? 0)}
          note="Negociações abertas"
        />
      </section>
      <section className="mt-8 grid gap-6 xl:grid-cols-[1.4fr_.6fr]">
        <article className="surface p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-[var(--font-display)] text-xl font-semibold">
              Atividades recentes
            </h2>
            <span className="text-xs text-slate-600">Últimos registros</span>
          </div>
          {activity.data?.length ? (
            <ul className="mt-5 divide-y">
              {activity.data.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-4 text-sm">
                  <span className="text-slate-300">{item.action.replaceAll('_', ' ')}</span>
                  <time className="text-xs text-slate-600">
                    {new Intl.DateTimeFormat('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }).format(new Date(item.created_at))}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-12 rounded-xl border border-dashed p-8 text-center">
              <p className="text-sm font-medium text-slate-300">Nenhuma atividade disponível</p>
              <p className="mt-2 text-sm text-slate-600">
                Novas ações aparecerão aqui sem métricas simuladas.
              </p>
            </div>
          )}
        </article>
        <aside className="surface p-6">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Atalhos</h2>
          <div className="mt-5 grid gap-2">
            <Link
              href={`/app/${slug}/crm`}
              className="rounded-xl border px-4 py-3 text-sm text-slate-300 hover:border-slate-600"
            >
              Abrir CRM
            </Link>
            <Link
              href={`/app/${slug}/agentes`}
              className="rounded-xl border px-4 py-3 text-sm text-slate-300 hover:border-slate-600"
            >
              Gerenciar agentes
            </Link>
            <Link
              href={`/app/${slug}/configuracoes`}
              className="rounded-xl border px-4 py-3 text-sm text-slate-300 hover:border-slate-600"
            >
              Configurar organização
            </Link>
          </div>
        </aside>
      </section>
    </div>
  );
}
