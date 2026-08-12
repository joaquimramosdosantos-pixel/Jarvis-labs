import { setAutomationPause, toggleAutomationRule } from '../actions';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { AutomationRuleForm } from '@/components/crm/operation-forms';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';
import { getCrmOptions } from '@/lib/crm/data';

export default async function AutomationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const [{ data: rules }, { data: runs }, options] = await Promise.all([
    supabase
      .from('crm_automation_rules')
      .select(
        'id,name,description,is_active,is_paused,pause_reason,trigger_event,priority,created_at,crm_automation_runs(count)',
      )
      .eq('organization_id', organization.id)
      .order('priority'),
    supabase
      .from('crm_automation_runs')
      .select('rule_id,status,started_at')
      .eq('organization_id', organization.id)
      .order('started_at', { ascending: false })
      .limit(1000),
    getCrmOptions(supabase, organization.id),
  ]);
  const manages = can(role, 'crm:automation:manage');
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Automações"
        description="Regras centrais acionadas por eventos do CRM, com execução rastreável e idempotente."
      />
      <section className="mt-7 grid gap-7 xl:grid-cols-[.9fr_1.1fr]">
        <article className="surface p-5">
          <h2 className="text-xl font-semibold">Regras</h2>
          <div className="mt-5 grid gap-3">
            {rules?.length ? (
              rules.map((rule) => (
                <RecordCard
                  key={rule.id}
                  title={rule.name}
                  subtitle={`${rule.trigger_event} · prioridade ${rule.priority}`}
                  meta={(() => {
                    const related = (runs ?? []).filter((run) => run.rule_id === rule.id);
                    const last = related[0];
                    return `${rule.is_paused ? 'Pausada' : rule.is_active ? 'Ativa' : 'Inativa'} · ${related.length} execuções · ${related.filter((run) => run.status === 'failed').length} falhas${last ? ` · última ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(last.started_at))}` : ''}`;
                  })()}
                  actions={
                    manages ? (
                      <>
                        <form action={setAutomationPause.bind(null, slug, rule.id)}>
                          <input type="hidden" name="paused" value={String(!rule.is_paused)} />
                          <input type="hidden" name="reason" value="Pausa manual na interface." />
                          <button className="text-amber-300">
                            {rule.is_paused ? 'Retomar' : 'Pausar'}
                          </button>
                        </form>
                        <form
                          action={toggleAutomationRule.bind(null, slug, rule.id, !rule.is_active)}
                        >
                          <ConfirmSubmit
                            message={`${rule.is_active ? 'Desativar' : 'Ativar'} esta automação?`}
                          >
                            {rule.is_active ? 'Desativar' : 'Ativar'}
                          </ConfirmSubmit>
                        </form>
                      </>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <EmptyState
                title="Nenhuma automação"
                description="Crie a primeira regra interna da organização."
              />
            )}
          </div>
        </article>
        {manages ? (
          <article className="surface p-6">
            <h2 className="mb-5 text-xl font-semibold">Nova automação</h2>
            <AutomationRuleForm slug={slug} pipelines={options.pipelines} stages={options.stages} />
          </article>
        ) : (
          <article className="surface p-6 text-sm text-slate-400">
            Somente gerentes podem configurar regras.
          </article>
        )}
      </section>
    </div>
  );
}
