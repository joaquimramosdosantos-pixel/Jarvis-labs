import Link from 'next/link';

import { OpportunityForm } from '@/components/crm/forms';
import { HistoryTimeline } from '@/components/crm/history-timeline';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Input, Select } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmHistory, getCrmOptions } from '@/lib/crm/data';
import { buildTenantSearch } from '@/lib/crm/tenant';

const labels: Record<string, string> = {
  open: 'Aberta',
  won: 'Ganha',
  lost: 'Perdida',
  cancelled: 'Cancelada',
};

export default async function OpportunitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; status?: string; pipelineId?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  let request = supabase
    .from('crm_opportunities')
    .select(
      'id, title, lead_id, contact_id, company_id, pipeline_id, stage_id, assigned_to, value, currency, probability, expected_close_date, status, description, loss_reason, created_at, crm_pipeline_stages(name)',
    )
    .eq('organization_id', organization.id)
    .order('created_at', { ascending: false });
  if (search.q) {
    const term = buildTenantSearch(search.q);
    request = request.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }
  if (search.status) request = request.eq('status', search.status);
  if (search.pipelineId) request = request.eq('pipeline_id', search.pipelineId);
  const [{ data: opportunities }, options] = await Promise.all([
    request.limit(100),
    getCrmOptions(supabase, organization.id),
  ]);
  const editing = search.edit ? opportunities?.find((item) => item.id === search.edit) : undefined;
  const history = await getCrmHistory(supabase, organization.id, 'opportunity', editing?.id);
  const writable = can(role, 'crm:write');
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Receita"
        title="Oportunidades"
        description="Negociações, valores, probabilidade e previsão de fechamento sem métricas simuladas."
        action={
          <Link
            href={`/app/${slug}/crm/exportar/opportunities`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Exportar CSV
          </Link>
        }
      />
      <form className="surface mt-7 grid gap-3 p-4 sm:grid-cols-[1fr_180px_220px_auto]">
        <Input name="q" defaultValue={search.q} placeholder="Buscar oportunidade" />
        <Select name="status" defaultValue={search.status ?? ''}>
          <option value="">Todos os status</option>
          {Object.entries(labels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select name="pipelineId" defaultValue={search.pipelineId ?? ''}>
          <option value="">Todos os pipelines</option>
          {options.pipelines.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        <button className="focus-ring rounded-xl bg-slate-800 px-5 text-sm">Aplicar</button>
      </form>
      <section className="mt-7 grid gap-7 xl:grid-cols-[.85fr_1.15fr]">
        <article className="surface p-5">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Negociações</h2>
          <div className="mt-5 grid gap-3">
            {opportunities?.length ? (
              opportunities.map((item) => {
                const stage = item.crm_pipeline_stages as unknown as { name: string } | null;
                return (
                  <RecordCard
                    key={item.id}
                    title={item.title}
                    subtitle={`${stage?.name ?? 'Sem etapa'} · ${labels[item.status]}`}
                    meta={`${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: item.currency }).format(Number(item.value))} · ${item.probability}%`}
                    actions={
                      writable ? (
                        <Link className="text-cyan-200" href={`?edit=${item.id}`}>
                          Editar
                        </Link>
                      ) : undefined
                    }
                  />
                );
              })
            ) : (
              <EmptyState
                title="Nenhuma oportunidade encontrada"
                description="Cadastre uma negociação ou ajuste os filtros."
              />
            )}
          </div>
        </article>
        {writable ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">
              {editing ? 'Editar oportunidade' : 'Nova oportunidade'}
            </h2>
            <OpportunityForm
              slug={slug}
              opportunity={editing as unknown as Record<string, string | null> | undefined}
              leads={options.leads}
              contacts={options.contacts}
              companies={options.companies}
              members={options.members}
              pipelines={options.pipelines}
              stages={options.stages}
            />
            {editing ? (
              <div className="mt-8 border-t pt-6">
                <h3 className="mb-4 font-semibold">Histórico comercial</h3>
                <HistoryTimeline items={history} />
              </div>
            ) : null}
          </article>
        ) : (
          <article className="surface p-6 text-sm text-slate-400">
            Seu papel permite apenas consultar oportunidades.
          </article>
        )}
      </section>
    </div>
  );
}
