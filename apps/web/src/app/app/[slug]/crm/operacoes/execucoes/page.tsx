import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';

export default async function RunsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization } = await requireOrganization(slug, 'crm:read');
  let request = supabase
    .from('crm_automation_runs')
    .select(
      'id,trigger_event,entity_type,status,actions_executed,error_message,started_at,finished_at,crm_automation_rules(name)',
    )
    .eq('organization_id', organization.id)
    .order('started_at', { ascending: false })
    .limit(200);
  if (search.status) request = request.eq('status', search.status);
  const { data: runs } = await request;
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Histórico de Execuções"
        description="Rastreamento da regra, evento, entidade, ações e falhas."
      />
      <nav className="mt-6 flex gap-2">
        {['', 'succeeded', 'failed', 'skipped'].map((status) => (
          <a
            key={status}
            href={status ? `?status=${status}` : '?'}
            className="rounded-xl border px-3 py-2 text-sm"
          >
            {status || 'Todas'}
          </a>
        ))}
      </nav>
      <section className="surface mt-6 p-6">
        <div className="grid gap-3">
          {runs?.length ? (
            runs.map((run) => {
              const rule = run.crm_automation_rules as unknown as { name: string } | null;
              return (
                <RecordCard
                  key={run.id}
                  title={rule?.name ?? 'Regra'}
                  subtitle={`${run.trigger_event} · ${run.entity_type} · ${run.status}`}
                  meta={
                    run.error_message ??
                    `${(run.actions_executed as string[]).length} ações · ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(run.started_at))}`
                  }
                />
              );
            })
          ) : (
            <EmptyState
              title="Nenhuma execução"
              description="As regras disparadas aparecerão aqui."
            />
          )}
        </div>
      </section>
    </div>
  );
}
