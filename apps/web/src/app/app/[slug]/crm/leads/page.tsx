import Link from 'next/link';

import { LeadForm } from '@/components/crm/forms';
import { HistoryTimeline } from '@/components/crm/history-timeline';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Input, Select } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmHistory, getCrmOptions } from '@/lib/crm/data';
import { buildTenantSearch } from '@/lib/crm/tenant';

const labels: Record<string, string> = {
  new: 'Novo',
  contacted: 'Contatado',
  qualified: 'Qualificado',
  unqualified: 'Não qualificado',
  converted: 'Convertido',
  lost: 'Perdido',
};

export default async function LeadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; status?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  let request = supabase
    .from('crm_leads')
    .select(
      'id, name, contact_id, company_id, source, campaign, interest, temperature, qualification, assigned_to, stage_id, status, estimated_value, probability, next_action, next_action_at, loss_reason, created_at',
    )
    .eq('organization_id', organization.id)
    .order('created_at', { ascending: false });
  if (search.q) {
    const term = buildTenantSearch(search.q);
    request = request.or(`name.ilike.%${term}%,source.ilike.%${term}%,interest.ilike.%${term}%`);
  }
  if (search.status) request = request.eq('status', search.status);
  const [{ data: leads }, options] = await Promise.all([
    request.limit(100),
    getCrmOptions(supabase, organization.id),
  ]);
  const editing = search.edit ? leads?.find((lead) => lead.id === search.edit) : undefined;
  const history = await getCrmHistory(supabase, organization.id, 'lead', editing?.id);
  const writable = can(role, 'crm:write');
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Prospecção"
        title="Leads"
        description="Qualifique interessados, registre origem e mantenha a próxima ação visível."
        action={
          <Link
            href={`/app/${slug}/crm/exportar/leads`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Exportar CSV
          </Link>
        }
      />
      <form className="surface mt-7 grid gap-3 p-4 sm:grid-cols-[1fr_190px_auto]">
        <Input name="q" defaultValue={search.q} placeholder="Buscar lead, origem ou interesse" />
        <Select name="status" defaultValue={search.status ?? ''}>
          <option value="">Todos os status</option>
          {Object.entries(labels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <button className="focus-ring rounded-xl bg-slate-800 px-5 text-sm">Aplicar</button>
      </form>
      <section className="mt-7 grid gap-7 xl:grid-cols-[.9fr_1.1fr]">
        <article className="surface p-5">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Leads encontrados</h2>
          <div className="mt-5 grid gap-3">
            {leads?.length ? (
              leads.map((lead) => (
                <RecordCard
                  key={lead.id}
                  title={lead.name}
                  subtitle={[lead.source, labels[lead.status]].filter(Boolean).join(' · ')}
                  meta={`${lead.temperature} · ${lead.probability}% · ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(lead.estimated_value))}`}
                  actions={
                    writable ? (
                      <Link className="text-cyan-200" href={`?edit=${lead.id}`}>
                        Editar
                      </Link>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <EmptyState
                title="Nenhum lead encontrado"
                description="Ajuste os filtros ou registre o primeiro lead."
              />
            )}
          </div>
        </article>
        {writable ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">
              {editing ? 'Editar lead' : 'Novo lead'}
            </h2>
            <LeadForm
              slug={slug}
              lead={editing as unknown as Record<string, string | null> | undefined}
              contacts={options.contacts}
              companies={options.companies}
              members={options.members}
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
            Seu papel permite apenas consultar leads.
          </article>
        )}
      </section>
    </div>
  );
}
