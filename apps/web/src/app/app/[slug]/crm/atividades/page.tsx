import Link from 'next/link';

import { setActivityStatus } from '@/app/app/[slug]/crm/actions';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { ActivityForm } from '@/components/crm/forms';
import { HistoryTimeline } from '@/components/crm/history-timeline';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Select } from '@/components/ui';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmHistory, getCrmOptions } from '@/lib/crm/data';

export default async function ActivitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  let request = supabase
    .from('crm_activities')
    .select(
      'id, type, title, description, contact_id, lead_id, opportunity_id, assigned_to, scheduled_at, completed_at, status, priority, result',
    )
    .eq('organization_id', organization.id)
    .order('scheduled_at');
  if (search.status === 'overdue')
    request = request.eq('status', 'pending').lt('scheduled_at', new Date().toISOString());
  else if (search.status) request = request.eq('status', search.status);
  const [{ data: activities }, options] = await Promise.all([
    request.limit(100),
    getCrmOptions(supabase, organization.id),
  ]);
  const editing = search.edit ? activities?.find((item) => item.id === search.edit) : undefined;
  const history = await getCrmHistory(supabase, organization.id, 'activity', editing?.id);
  const writable = can(role, 'crm:write');
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Agenda"
        title="Atividades"
        description="Tarefas, contatos e reuniões vinculados ao contexto comercial."
      />
      <form className="surface mt-7 flex gap-3 p-4">
        <Select name="status" defaultValue={search.status ?? ''}>
          <option value="">Todas</option>
          <option value="pending">Pendentes</option>
          <option value="overdue">Atrasadas</option>
          <option value="completed">Concluídas</option>
          <option value="cancelled">Canceladas</option>
        </Select>
        <button className="focus-ring rounded-xl bg-slate-800 px-5 text-sm">Aplicar</button>
      </form>
      <section className="mt-7 grid gap-7 xl:grid-cols-[.9fr_1.1fr]">
        <article className="surface p-5">
          <h2 className="font-[var(--font-display)] text-xl font-semibold">Agenda comercial</h2>
          <div className="mt-5 grid gap-3">
            {activities?.length ? (
              activities.map((item) => (
                <RecordCard
                  key={item.id}
                  title={item.title}
                  subtitle={`${item.type} · ${item.priority} · ${item.status}`}
                  meta={new Intl.DateTimeFormat('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  }).format(new Date(item.scheduled_at))}
                  actions={
                    writable && item.status === 'pending' ? (
                      <>
                        <Link className="text-cyan-200" href={`?edit=${item.id}`}>
                          Reagendar
                        </Link>
                        <form action={setActivityStatus.bind(null, slug, item.id, 'completed')}>
                          <ConfirmSubmit message="Concluir esta atividade?">Concluir</ConfirmSubmit>
                        </form>
                        <form action={setActivityStatus.bind(null, slug, item.id, 'cancelled')}>
                          <ConfirmSubmit message="Cancelar esta atividade?">Cancelar</ConfirmSubmit>
                        </form>
                      </>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <EmptyState
                title="Nenhuma atividade encontrada"
                description="Crie uma atividade ou ajuste o filtro."
              />
            )}
          </div>
        </article>
        {writable ? (
          <article className="surface p-6">
            <h2 className="mb-6 font-[var(--font-display)] text-xl font-semibold">
              {editing ? 'Reagendar atividade' : 'Nova atividade'}
            </h2>
            <ActivityForm
              slug={slug}
              activity={editing as unknown as Record<string, string | null> | undefined}
              contacts={options.contacts}
              leads={options.leads}
              opportunities={options.opportunities}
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
            Seu papel permite apenas consultar atividades.
          </article>
        )}
      </section>
    </div>
  );
}
