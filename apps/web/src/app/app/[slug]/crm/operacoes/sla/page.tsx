import { SlaForm } from '@/components/crm/operation-forms';
import { updateAlertLifecycle } from '@/app/app/[slug]/crm/operacoes/actions';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

export default async function SlaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const [{ data: settings }, { data: alerts }] = await Promise.all([
    supabase.from('crm_sla_settings').select('*').eq('organization_id', organization.id).single(),
    supabase
      .from('crm_alerts')
      .select('id,title,severity,status,created_at,entity_type')
      .eq('organization_id', organization.id)
      .in('status', ['open', 'acknowledged'])
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="SLA comercial"
        description="Limites por organização e alertas internos gerados na atualização operacional."
      />
      <section className="mt-7 grid gap-7 xl:grid-cols-2">
        <article className="surface p-6">
          <h2 className="mb-5 text-xl font-semibold">Configuração</h2>
          {settings && can(role, 'crm:automation:manage') ? (
            <SlaForm slug={slug} settings={settings as unknown as Record<string, number>} />
          ) : (
            <p className="text-sm text-slate-500">Sem permissão para editar.</p>
          )}
        </article>
        <article className="surface p-6">
          <h2 className="mb-5 text-xl font-semibold">Alertas abertos</h2>
          <div className="grid gap-3">
            {alerts?.length ? (
              alerts.map((alert) => (
                <RecordCard
                  key={alert.id}
                  title={alert.title}
                  subtitle={`${alert.severity} · ${alert.entity_type}`}
                  meta={new Intl.DateTimeFormat('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  }).format(new Date(alert.created_at))}
                  actions={
                    can(role, 'crm:automation:run') ? (
                      <div className="grid gap-2">
                        <form action={updateAlertLifecycle.bind(null, slug, alert.id)}>
                          <input type="hidden" name="action" value="acknowledge" />
                          <button className="text-cyan-200">Reconhecer</button>
                        </form>
                        <form
                          action={updateAlertLifecycle.bind(null, slug, alert.id)}
                          className="flex gap-2"
                        >
                          <input type="hidden" name="action" value="resolve" />
                          <input
                            name="resolution"
                            required
                            placeholder="Resolução"
                            className="w-36 rounded border bg-transparent px-2"
                          />
                          <button className="text-emerald-300">Resolver</button>
                        </form>
                        <form action={updateAlertLifecycle.bind(null, slug, alert.id)}>
                          <input type="hidden" name="action" value="dismiss" />
                          <button className="text-slate-400">Descartar</button>
                        </form>
                      </div>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <EmptyState
                title="Nenhum SLA violado"
                description="Atualize as operações para recalcular alertas."
              />
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
