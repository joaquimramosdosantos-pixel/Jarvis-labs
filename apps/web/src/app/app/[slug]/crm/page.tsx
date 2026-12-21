import Link from 'next/link';

import { CrmHeader, EmptyState } from '@/components/crm/shared';
import { Input, Select } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { getCrmOptions } from '@/lib/crm/data';
import { calculateCrmMetrics } from '@/lib/crm/metrics';
import type { ActivityStatus, LeadStatus, OpportunityStatus } from '@/lib/crm/types';

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="surface p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-4 font-[var(--font-display)] text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-slate-600">{note}</p>
    </article>
  );
}

export default async function CrmDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    from?: string;
    to?: string;
    pipelineId?: string;
    assignedTo?: string;
    source?: string;
  }>;
}) {
  const { slug } = await params;
  const filters = await searchParams;
  const { supabase, organization } = await requireOrganization(slug, 'crm:read');
  const [{ data: leads }, { data: opportunities }, { data: activities }, options] =
    await Promise.all([
      supabase
        .from('crm_leads')
        .select('status, created_at, source, assigned_to')
        .eq('organization_id', organization.id),
      supabase
        .from('crm_opportunities')
        .select('status, value, probability, created_at, pipeline_id, assigned_to')
        .eq('organization_id', organization.id),
      supabase
        .from('crm_activities')
        .select('id, title, status, scheduled_at, assigned_to')
        .eq('organization_id', organization.id),
      getCrmOptions(supabase, organization.id),
    ]);
  const metrics = calculateCrmMetrics(
    {
      leads: (leads ?? []).map((item) => ({ ...item, status: item.status as LeadStatus })),
      opportunities: (opportunities ?? []).map((item) => ({
        ...item,
        value: Number(item.value),
        status: item.status as OpportunityStatus,
      })),
      activities: (activities ?? []).map((item) => ({
        ...item,
        status: item.status as ActivityStatus,
      })),
    },
    {
      from: filters.from ? new Date(`${filters.from}T00:00:00`) : undefined,
      to: filters.to ? new Date(`${filters.to}T23:59:59`) : undefined,
      pipelineId: filters.pipelineId,
      assignedTo: filters.assignedTo,
      source: filters.source,
    },
  );
  const currency = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  return (
    <div>
      <CrmHeader
        eyebrow="Jarvis Core · CRM"
        title="Visão comercial"
        description={`Indicadores reais e acionáveis de ${organization.name}.`}
        action={
          <Link
            href={`/app/${slug}/crm/busca`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Busca global
          </Link>
        }
      />
      <form className="surface mt-7 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
        <Input name="from" type="date" defaultValue={filters.from} aria-label="Data inicial" />
        <Input name="to" type="date" defaultValue={filters.to} aria-label="Data final" />
        <Select name="pipelineId" defaultValue={filters.pipelineId ?? ''}>
          <option value="">Todos os pipelines</option>
          {options.pipelines.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        <Select name="assignedTo" defaultValue={filters.assignedTo ?? ''}>
          <option value="">Todos os responsáveis</option>
          {options.members.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        <Input name="source" defaultValue={filters.source} placeholder="Origem" />
        <button className="focus-ring rounded-xl bg-slate-800 px-4 text-sm">Filtrar</button>
      </form>
      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Leads"
          value={String(metrics.totalLeads)}
          note={`${metrics.newLeads} novos · ${metrics.qualifiedLeads} qualificados`}
        />
        <Metric
          label="Oportunidades abertas"
          value={String(metrics.openOpportunities)}
          note={currency(metrics.pipelineValue)}
        />
        <Metric
          label="Receita ponderada"
          value={currency(metrics.weightedValue)}
          note="Valor × probabilidade"
        />
        <Metric
          label="Conversão"
          value={`${metrics.conversionRate.toFixed(1)}%`}
          note={`${metrics.wonOpportunities} oportunidades ganhas`}
        />
        <Metric
          label="Atividades pendentes"
          value={String(metrics.pendingActivities)}
          note={`${metrics.overdueActivities} atrasadas`}
        />
      </section>
      <section className="mt-8 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <article className="surface p-6">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Próximas atividades</h2>
          <div className="mt-5">
            {metrics.upcomingActivities.length ? (
              <ul className="divide-y">
                {metrics.upcomingActivities.map((item) => (
                  <li key={item.scheduled_at} className="flex justify-between gap-4 py-3 text-sm">
                    <span className="text-slate-300">
                      {'title' in item ? String(item.title) : 'Atividade'}
                    </span>
                    <time className="text-slate-600">
                      {new Intl.DateTimeFormat('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      }).format(new Date(item.scheduled_at))}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="Nenhuma atividade futura"
                description="Agende uma atividade para acompanhar os próximos passos."
              />
            )}
          </div>
        </article>
        <aside className="surface p-6">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Atalhos</h2>
          <div className="mt-5 grid gap-2">
            {[
              ['contatos', 'Contatos'],
              ['leads', 'Leads'],
              ['oportunidades', 'Oportunidades'],
              ['pipeline', 'Pipeline'],
              ['atividades', 'Atividades'],
              ['demonstracao-governada', 'Demonstração governada'],
            ].map(([path, label]) => (
              <Link
                key={path}
                href={`/app/${slug}/crm/${path}`}
                className="rounded-xl border px-4 py-3 text-sm text-slate-300 hover:border-slate-600"
              >
                {label}
              </Link>
            ))}
          </div>
        </aside>
      </section>
    </div>
  );
}
