import { handleDeadLetter } from '../actions';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

export default async function DeadLetterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const { data: events } = await supabase
    .from('crm_event_outbox')
    .select(
      'id,event_type,entity_type,entity_id,status,attempts,max_attempts,last_error,operational_note,created_at',
    )
    .eq('organization_id', organization.id)
    .in('status', ['dead_letter', 'discarded'])
    .order('created_at', { ascending: false })
    .limit(100);
  const operates = can(role, 'crm:automation:run');
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Dead-letter"
        description="Investigação e recuperação auditável de eventos que esgotaram as tentativas."
      />
      <section className="mt-7 surface p-6">
        <div className="grid gap-3">
          {events?.length ? (
            events.map((event) => (
              <RecordCard
                key={event.id}
                title={event.event_type}
                subtitle={`${event.status} · ${event.entity_type} · ${event.attempts}/${event.max_attempts} tentativas`}
                meta={
                  <>
                    <p>{event.last_error ?? 'Sem erro registrado'}</p>
                    <p className="mt-1">Entidade: {event.entity_id ?? 'organização'}</p>
                    {event.operational_note ? (
                      <p className="mt-1">Nota: {event.operational_note}</p>
                    ) : null}
                  </>
                }
                actions={
                  operates ? (
                    <div className="grid gap-2">
                      <form
                        action={handleDeadLetter.bind(null, slug, event.id)}
                        className="flex gap-2"
                      >
                        <input type="hidden" name="action" value="note" />
                        <input
                          name="note"
                          required
                          minLength={3}
                          placeholder="Nota operacional"
                          className="rounded border bg-transparent px-2"
                        />
                        <button className="text-slate-300">Anotar</button>
                      </form>
                      {event.status === 'dead_letter' ? (
                        <>
                          <form
                            action={handleDeadLetter.bind(null, slug, event.id)}
                            className="flex gap-2"
                          >
                            <input type="hidden" name="action" value="requeue" />
                            <input
                              name="note"
                              required
                              minLength={3}
                              placeholder="Motivo do reprocessamento"
                              className="rounded border bg-transparent px-2"
                            />
                            <button className="text-cyan-200">Reprocessar</button>
                          </form>
                          <form
                            action={handleDeadLetter.bind(null, slug, event.id)}
                            className="flex gap-2"
                          >
                            <input type="hidden" name="action" value="discard" />
                            <input
                              name="note"
                              required
                              minLength={3}
                              placeholder="Motivo do descarte"
                              className="rounded border bg-transparent px-2"
                            />
                            <button className="text-rose-300">Descartar</button>
                          </form>
                        </>
                      ) : null}
                    </div>
                  ) : undefined
                }
              />
            ))
          ) : (
            <EmptyState
              title="Dead-letter vazia"
              description="Nenhum evento esgotou as tentativas."
            />
          )}
        </div>
      </section>
    </div>
  );
}
