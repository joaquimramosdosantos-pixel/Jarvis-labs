import Link from 'next/link';

import { setContactArchived } from '@/app/app/[slug]/crm/actions';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { ContactForm } from '@/components/crm/forms';
import { HistoryTimeline } from '@/components/crm/history-timeline';
import { CrmHeader, EmptyState, Pagination, RecordCard } from '@/components/crm/shared';
import { Input, Select } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmHistory, getCrmOptions } from '@/lib/crm/data';
import { buildTenantSearch } from '@/lib/crm/tenant';
import { listQuerySchema } from '@/lib/validation/crm';

const pageSize = 20;

export default async function ContactsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const raw = await searchParams;
  const plain = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  const query = listQuerySchema.safeParse(plain).success
    ? listQuerySchema.parse(plain)
    : listQuerySchema.parse({});
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const from = (query.page - 1) * pageSize;
  let request = supabase
    .from('crm_contacts')
    .select(
      'id, full_name, email, phone, whatsapp, job_title, company_id, source, assigned_to, status, notes, archived_at, created_at, crm_companies(legal_name), crm_contact_tags(crm_tags(name))',
      { count: 'exact' },
    )
    .eq('organization_id', organization.id);
  if (query.q) {
    const search = buildTenantSearch(query.q);
    request = request.or(
      `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`,
    );
  }
  if (query.status === 'archived') request = request.not('archived_at', 'is', null);
  else
    request = request
      .is('archived_at', null)
      .eq('status', query.status === 'inactive' ? 'inactive' : 'active');
  const order =
    query.sort === 'name' ? 'full_name' : query.sort === 'updated_at' ? 'updated_at' : 'created_at';
  const [{ data: contacts, count }, options] = await Promise.all([
    request.order(order, { ascending: query.direction === 'asc' }).range(from, from + pageSize - 1),
    getCrmOptions(supabase, organization.id),
  ]);
  const editId = typeof plain.edit === 'string' ? plain.edit : undefined;
  const editingRow = editId ? contacts?.find((contact) => contact.id === editId) : undefined;
  const editing = editingRow
    ? {
        ...editingRow,
        tags: (editingRow.crm_contact_tags as unknown as { crm_tags: { name: string } | null }[])
          .map((item) => item.crm_tags?.name)
          .filter(Boolean)
          .join(', '),
      }
    : undefined;
  const history = await getCrmHistory(supabase, organization.id, 'contact', editing?.id);
  const writable = can(role, 'crm:write');
  const exportParams = new URLSearchParams();
  if (query.q) exportParams.set('q', query.q);
  if (query.status) exportParams.set('status', query.status);

  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Relacionamentos"
        title="Contatos"
        description="Pessoas e relacionamentos comerciais da organização."
        action={
          <Link
            href={`/app/${slug}/crm/exportar/contacts?${exportParams.toString()}`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Exportar CSV
          </Link>
        }
      />
      <form className="surface mt-7 grid gap-3 p-4 sm:grid-cols-[1fr_180px_160px_auto]">
        <Input name="q" defaultValue={query.q} placeholder="Buscar por nome, e-mail ou telefone" />
        <Select name="status" defaultValue={query.status ?? 'active'}>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
          <option value="archived">Arquivados</option>
        </Select>
        <Select name="sort" defaultValue={query.sort}>
          <option value="created_at">Mais recentes</option>
          <option value="updated_at">Atualizados</option>
          <option value="name">Nome</option>
        </Select>
        <button className="focus-ring rounded-xl bg-slate-800 px-4 text-sm font-medium">
          Aplicar
        </button>
      </form>
      <section className="mt-7 grid gap-7 xl:grid-cols-[1.05fr_.95fr]">
        <article className="surface p-5">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">
            {count ?? 0} contatos
          </h2>
          <div className="mt-5 grid gap-3">
            {contacts?.length ? (
              contacts.map((contact) => {
                const company = contact.crm_companies as unknown as { legal_name: string } | null;
                const archived = Boolean(contact.archived_at);
                return (
                  <RecordCard
                    key={contact.id}
                    title={contact.full_name}
                    subtitle={[contact.email, company?.legal_name].filter(Boolean).join(' · ')}
                    meta={contact.phone || contact.source}
                    actions={
                      <>
                        {writable ? (
                          <Link
                            className="text-cyan-200"
                            href={`?${new URLSearchParams({ ...Object.fromEntries(exportParams), edit: contact.id }).toString()}`}
                          >
                            Editar
                          </Link>
                        ) : null}
                        {writable ? (
                          <form action={setContactArchived.bind(null, slug, contact.id, !archived)}>
                            <ConfirmSubmit
                              message={
                                archived ? 'Restaurar este contato?' : 'Arquivar este contato?'
                              }
                            >
                              {archived ? 'Restaurar' : 'Arquivar'}
                            </ConfirmSubmit>
                          </form>
                        ) : null}
                      </>
                    }
                  />
                );
              })
            ) : (
              <EmptyState
                title="Nenhum contato encontrado"
                description="Ajuste os filtros ou cadastre o primeiro contato."
              />
            )}
          </div>
          <Pagination
            slug={slug}
            path="contatos"
            page={query.page}
            total={count ?? 0}
            pageSize={pageSize}
            query={{ q: query.q, status: query.status, sort: query.sort }}
          />
        </article>
        {writable ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">
              {editing ? 'Editar contato' : 'Novo contato'}
            </h2>
            <ContactForm
              slug={slug}
              contact={editing as unknown as Record<string, string | null> | undefined}
              companies={options.companies}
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
            Seu papel permite apenas consultar contatos.
          </article>
        )}
      </section>
    </div>
  );
}
