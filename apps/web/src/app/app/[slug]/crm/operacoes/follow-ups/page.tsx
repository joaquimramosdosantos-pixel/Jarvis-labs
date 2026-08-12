import { setFollowupPause, stopEnrollment, toggleFollowupSequence } from '../actions';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { EnrollmentForm, SequenceForm, StepForm } from '@/components/crm/operation-forms';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmOptions } from '@/lib/crm/data';

export default async function FollowupsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sequenceId?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const [{ data: sequences }, { data: enrollments }, options] = await Promise.all([
    supabase
      .from('crm_followup_sequences')
      .select(
        'id,name,description,is_active,is_paused,pause_reason,crm_followup_steps(id,position,delay_days,title)',
      )
      .eq('organization_id', organization.id)
      .order('created_at'),
    supabase
      .from('crm_followup_enrollments')
      .select(
        'id,status,current_step,next_step_at,stop_reason,crm_leads(name),crm_followup_sequences(name)',
      )
      .eq('organization_id', organization.id)
      .order('updated_at', { ascending: false })
      .limit(100),
    getCrmOptions(supabase, organization.id),
  ]);
  const selected = sequences?.find((item) => item.id === search.sequenceId) ?? sequences?.[0];
  const manages = can(role, 'crm:automation:manage');
  const runs = can(role, 'crm:automation:run');
  const sequenceOptions = (sequences ?? []).map((item) => ({ id: item.id, label: item.name }));
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Sequências de Follow-up"
        description="Cadências que geram somente atividades internas no CRM."
      />
      <section className="mt-7 grid gap-7 xl:grid-cols-2">
        <article className="surface p-6">
          <h2 className="mb-4 text-xl font-semibold">Sequências</h2>
          {manages ? <SequenceForm slug={slug} /> : null}
          <div className="mt-5 grid gap-3">
            {sequences?.map((sequence) => (
              <RecordCard
                key={sequence.id}
                title={sequence.name}
                subtitle={sequence.description}
                meta={`${sequence.crm_followup_steps.length} etapas · ${sequence.is_paused ? 'pausada' : sequence.is_active ? 'ativa' : 'inativa'}`}
                actions={
                  manages ? (
                    <>
                      <form action={setFollowupPause.bind(null, slug, sequence.id)}>
                        <input type="hidden" name="paused" value={String(!sequence.is_paused)} />
                        <input type="hidden" name="reason" value="Pausa manual na interface." />
                        <button className="text-amber-300">
                          {sequence.is_paused ? 'Retomar' : 'Pausar'}
                        </button>
                      </form>
                      <form
                        action={toggleFollowupSequence.bind(
                          null,
                          slug,
                          sequence.id,
                          !sequence.is_active,
                        )}
                      >
                        <ConfirmSubmit
                          message={`${sequence.is_active ? 'Desativar' : 'Ativar'} esta sequência?`}
                        >
                          {sequence.is_active ? 'Desativar' : 'Ativar'}
                        </ConfirmSubmit>
                      </form>
                    </>
                  ) : undefined
                }
              />
            ))}
          </div>
          {selected && manages ? (
            <div className="mt-6 border-t pt-5">
              <h3 className="mb-4 font-semibold">Adicionar etapa em {selected.name}</h3>
              <StepForm slug={slug} sequenceId={selected.id} />
            </div>
          ) : null}
        </article>
        <article className="surface p-6">
          <h2 className="mb-4 text-xl font-semibold">Associar lead</h2>
          {runs ? (
            <EnrollmentForm
              slug={slug}
              sequences={sequenceOptions}
              leads={options.leads}
              members={options.members}
            />
          ) : null}
          <div className="mt-6 grid gap-3">
            {enrollments?.length ? (
              enrollments.map((item) => {
                const lead = item.crm_leads as unknown as { name: string } | null;
                const sequence = item.crm_followup_sequences as unknown as { name: string } | null;
                return (
                  <RecordCard
                    key={item.id}
                    title={lead?.name ?? 'Lead'}
                    subtitle={`${sequence?.name ?? 'Sequência'} · ${item.status}`}
                    meta={
                      item.next_step_at
                        ? `Próxima etapa: ${new Intl.DateTimeFormat('pt-BR').format(new Date(item.next_step_at))}`
                        : item.stop_reason
                    }
                    actions={
                      runs && item.status === 'active' ? (
                        <form
                          action={stopEnrollment.bind(
                            null,
                            slug,
                            item.id,
                            'Interrompida manualmente',
                          )}
                        >
                          <ConfirmSubmit message="Interromper esta sequência?">
                            Interromper
                          </ConfirmSubmit>
                        </form>
                      ) : undefined
                    }
                  />
                );
              })
            ) : (
              <EmptyState
                title="Nenhum lead associado"
                description="Associe um lead a uma sequência ativa."
              />
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
