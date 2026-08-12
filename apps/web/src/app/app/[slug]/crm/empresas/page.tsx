import Link from 'next/link';

import { CompanyForm } from '@/components/crm/forms';
import { HistoryTimeline } from '@/components/crm/history-timeline';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Input } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmHistory, getCrmOptions } from '@/lib/crm/data';
import { buildTenantSearch } from '@/lib/crm/tenant';

export default async function CompaniesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  let request = supabase
    .from('crm_companies')
    .select(
      'id, legal_name, trade_name, tax_id, segment, website, phone, whatsapp, email, address, city, state, country, assigned_to, status, notes, created_at',
    )
    .eq('organization_id', organization.id)
    .order('legal_name');
  if (search.q) {
    const term = buildTenantSearch(search.q);
    request = request.or(
      `legal_name.ilike.%${term}%,trade_name.ilike.%${term}%,tax_id.ilike.%${term}%`,
    );
  }
  const [{ data: companies }, options] = await Promise.all([
    request.limit(100),
    getCrmOptions(supabase, organization.id),
  ]);
  const editing = search.edit
    ? companies?.find((company) => company.id === search.edit)
    : undefined;
  const history = await getCrmHistory(supabase, organization.id, 'company', editing?.id);
  const writable = can(role, 'crm:write');
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Contas"
        title="Empresas"
        description="Contas comerciais relacionadas a contatos, leads e oportunidades."
      />
      <form className="surface mt-7 flex gap-3 p-4">
        <Input
          name="q"
          defaultValue={search.q}
          placeholder="Buscar empresa, nome fantasia ou CNPJ"
        />
        <button className="focus-ring rounded-xl bg-slate-800 px-5 text-sm">Buscar</button>
      </form>
      <section className="mt-7 grid gap-7 xl:grid-cols-[.9fr_1.1fr]">
        <article className="surface p-5">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Empresas cadastradas</h2>
          <div className="mt-5 grid gap-3">
            {companies?.length ? (
              companies.map((company) => (
                <RecordCard
                  key={company.id}
                  title={company.trade_name || company.legal_name}
                  subtitle={company.trade_name ? company.legal_name : company.segment}
                  meta={[company.city, company.state, company.email].filter(Boolean).join(' · ')}
                  actions={
                    writable ? (
                      <Link className="text-cyan-200" href={`?edit=${company.id}`}>
                        Editar
                      </Link>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <EmptyState
                title="Nenhuma empresa encontrada"
                description="Cadastre a primeira conta comercial da organização."
              />
            )}
          </div>
        </article>
        {writable ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">
              {editing ? 'Editar empresa' : 'Nova empresa'}
            </h2>
            <CompanyForm
              slug={slug}
              company={editing as unknown as Record<string, string | null> | undefined}
              members={options.members}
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
            Seu papel permite apenas consultar empresas.
          </article>
        )}
      </section>
    </div>
  );
}
