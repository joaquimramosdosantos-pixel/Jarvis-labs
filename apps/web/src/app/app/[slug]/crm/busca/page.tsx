import Link from 'next/link';

import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Input } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { buildTenantSearch } from '@/lib/crm/tenant';

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { slug } = await params;
  const { q } = await searchParams;
  const { supabase, organization } = await requireOrganization(slug, 'crm:read');
  const term = q ? buildTenantSearch(q) : '';
  const results = term
    ? await Promise.all([
        supabase
          .from('crm_contacts')
          .select('id, full_name, email')
          .eq('organization_id', organization.id)
          .or(`full_name.ilike.%${term}%,email.ilike.%${term}%`)
          .limit(10),
        supabase
          .from('crm_companies')
          .select('id, legal_name, trade_name')
          .eq('organization_id', organization.id)
          .or(`legal_name.ilike.%${term}%,trade_name.ilike.%${term}%`)
          .limit(10),
        supabase
          .from('crm_leads')
          .select('id, name, source')
          .eq('organization_id', organization.id)
          .or(`name.ilike.%${term}%,source.ilike.%${term}%`)
          .limit(10),
        supabase
          .from('crm_opportunities')
          .select('id, title, status')
          .eq('organization_id', organization.id)
          .ilike('title', `%${term}%`)
          .limit(10),
      ])
    : [];
  const groups = results.length
    ? [
        {
          name: 'Contatos',
          path: 'contatos',
          rows:
            results[0].data?.map((x) => ({ id: x.id, title: x.full_name, subtitle: x.email })) ??
            [],
        },
        {
          name: 'Empresas',
          path: 'empresas',
          rows:
            results[1].data?.map((x) => ({
              id: x.id,
              title: x.trade_name || x.legal_name,
              subtitle: x.legal_name,
            })) ?? [],
        },
        {
          name: 'Leads',
          path: 'leads',
          rows:
            results[2].data?.map((x) => ({ id: x.id, title: x.name, subtitle: x.source })) ?? [],
        },
        {
          name: 'Oportunidades',
          path: 'oportunidades',
          rows:
            results[3].data?.map((x) => ({ id: x.id, title: x.title, subtitle: x.status })) ?? [],
        },
      ]
    : [];
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Pesquisa"
        title="Busca global"
        description="Pesquise contatos, empresas, leads e oportunidades somente nesta organização."
      />
      <form className="surface mt-7 flex gap-3 p-4">
        <Input
          name="q"
          defaultValue={q}
          required
          minLength={2}
          placeholder="Nome, e-mail, empresa ou oportunidade"
        />
        <button className="focus-ring rounded-xl bg-cyan-300 px-5 text-sm font-semibold text-slate-950">
          Buscar
        </button>
      </form>
      <section className="mt-7 grid gap-5 sm:grid-cols-2">
        {groups.length ? (
          groups.map((group) => (
            <article key={group.name} className="surface p-5">
              <h2 className="mb-4 font-semibold">{group.name}</h2>
              <div className="grid gap-3">
                {group.rows.length ? (
                  group.rows.map((row) => (
                    <RecordCard
                      key={row.id}
                      title={row.title}
                      subtitle={row.subtitle}
                      actions={
                        <Link
                          className="text-cyan-200"
                          href={`/app/${slug}/crm/${group.path}?edit=${row.id}`}
                        >
                          Abrir
                        </Link>
                      }
                    />
                  ))
                ) : (
                  <EmptyState
                    title="Sem resultados"
                    description={`Nenhum resultado em ${group.name.toLowerCase()}.`}
                  />
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="sm:col-span-2">
            <EmptyState
              title="Digite um termo de busca"
              description="A consulta respeita o isolamento da organização atual."
            />
          </div>
        )}
      </section>
    </div>
  );
}
