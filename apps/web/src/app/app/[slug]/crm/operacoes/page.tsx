import Link from 'next/link';

import { processCommercialOperations, setOrganizationWorkerPause } from './actions';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

const areas = [
  ['fila', 'Fila de Trabalho', 'Prioridades e próxima melhor ação'],
  ['automacoes', 'Automações', 'Regras internas baseadas em eventos'],
  ['follow-ups', 'Sequências de Follow-up', 'Cadências de atividades internas'],
  ['sla', 'SLA comercial', 'Limites e alertas operacionais'],
  ['scoring', 'Lead Scoring', 'Pontuação determinística reproduzível'],
  ['execucoes', 'Histórico de Execuções', 'Sucessos, falhas e ações executadas'],
  ['dead-letter', 'Dead-letter', 'Investigar, reprocessar ou descartar eventos'],
];

export default async function OperationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 3600000);
  const [
    { data: outbox },
    { data: runs },
    { data: heartbeat },
    alerts,
    followups,
    pendingEvents,
    failedEvents,
    deadLetterEvents,
    processedEvents,
    succeededRuns,
    failedRuns,
    organizationControl,
    globalControl,
    lastCycle,
    pausedRules,
    eventsLastMinute,
    oldestBacklog,
    pausedOrganizations,
  ] = await Promise.all([
    supabase
      .from('crm_event_outbox')
      .select('id,event_type,status,attempts,created_at,processed_at,last_error')
      .eq('organization_id', organization.id)
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('crm_automation_runs')
      .select('id,rule_id,status,processing_time_ms,started_at,crm_automation_rules(name)')
      .eq('organization_id', organization.id)
      .order('started_at', { ascending: false })
      .limit(2000),
    supabase
      .from('crm_worker_heartbeats')
      .select('*')
      .eq('organization_id', organization.id)
      .maybeSingle(),
    supabase
      .from('crm_alerts')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .in('status', ['open', 'acknowledged']),
    supabase
      .from('crm_followup_enrollments')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'active')
      .lte('next_step_at', now.toISOString()),
    supabase
      .from('crm_event_outbox')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .in('status', ['pending', 'processing', 'failed']),
    supabase
      .from('crm_event_outbox')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'failed'),
    supabase
      .from('crm_event_outbox')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'dead_letter'),
    supabase
      .from('crm_event_outbox')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'processed')
      .gte('processed_at', hourAgo.toISOString()),
    supabase
      .from('crm_automation_runs')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'succeeded'),
    supabase
      .from('crm_automation_runs')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'failed'),
    supabase
      .from('crm_worker_organization_settings')
      .select('*')
      .eq('organization_id', organization.id)
      .single(),
    supabase.from('crm_worker_global_control').select('*').single(),
    supabase
      .from('crm_worker_cycles')
      .select('*')
      .eq('organization_id', organization.id)
      .order('finished_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('crm_worker_organization_settings')
      .select('*', { count: 'exact', head: true })
      .eq('is_paused', true),
    supabase
      .from('crm_automation_rules')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('is_paused', true),
    supabase
      .from('crm_event_outbox')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organization.id)
      .eq('status', 'processed')
      .gte('processed_at', new Date(now.getTime() - 60000).toISOString()),
    supabase
      .from('crm_event_outbox')
      .select('created_at')
      .eq('organization_id', organization.id)
      .in('status', ['pending', 'processing', 'failed'])
      .order('created_at')
      .limit(1)
      .maybeSingle(),
  ]);
  const events = outbox ?? [];
  const oldestCreatedAt = (oldestBacklog.data as unknown as { created_at: string } | null)
    ?.created_at;
  const automationRuns = runs ?? [];
  const pending = pendingEvents.count ?? 0;
  const failed = failedEvents.count ?? 0;
  const deadLetter = deadLetterEvents.count ?? 0;
  const processedLastHour = processedEvents.count ?? 0;
  const retries = events.reduce((sum, item) => sum + Math.max(0, item.attempts - 1), 0);
  const completedTimes = automationRuns.flatMap((item) =>
    item.processing_time_ms == null ? [] : [item.processing_time_ms],
  );
  const averageMs = completedTimes.length
    ? Math.round(completedTimes.reduce((sum, value) => sum + value, 0) / completedTimes.length)
    : 0;
  const errorByRule = new Map<string, { name: string; total: number; failed: number }>();
  for (const run of automationRuns) {
    const rule = run.crm_automation_rules as unknown as { name: string } | null;
    const current = errorByRule.get(run.rule_id) ?? {
      name: rule?.name ?? 'Regra',
      total: 0,
      failed: 0,
    };
    current.total += 1;
    if (run.status === 'failed') current.failed += 1;
    errorByRule.set(run.rule_id, current);
  }
  const riskyRules = [...errorByRule.values()]
    .filter((item) => item.failed)
    .sort((a, b) => b.failed / b.total - a.failed / a.total)
    .slice(0, 5);
  const failures = events
    .filter((item) => ['failed', 'dead_letter'].includes(item.status))
    .slice(0, 5);
  const metric = (label: string, value: string | number, note: string) => (
    <article className="surface p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-slate-600">{note}</p>
    </article>
  );
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Motor comercial"
        title="Operações"
        description="Automações determinísticas e atividades internas, sem mensagens, IA ou serviços externos."
        action={
          can(role, 'crm:automation:run') &&
          !globalControl.data?.is_paused &&
          !organizationControl.data?.is_paused ? (
            <form action={processCommercialOperations.bind(null, slug)}>
              <button className="focus-ring rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950">
                Atualizar operações
              </button>
            </form>
          ) : undefined
        }
      />
      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {metric(
          'Saúde do worker',
          organizationControl.data?.cycle_locked_until &&
            new Date(organizationControl.data.cycle_locked_until) > now
            ? 'Ativo'
            : 'Inativo',
          heartbeat?.last_completed_at
            ? `${heartbeat.status} · último heartbeat ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(heartbeat.last_completed_at))}`
            : 'Sem heartbeat',
        )}
        {metric('Fila atual', pending, `${failed} falhos · ${deadLetter} dead-letter`)}
        {metric('Throughput', processedLastHour, 'Eventos processados na última hora')}
        {metric(
          'Automações',
          (succeededRuns.count ?? 0) + (failedRuns.count ?? 0),
          `${succeededRuns.count ?? 0} concluídas · ${failedRuns.count ?? 0} com erro`,
        )}
        {metric('Retries', retries, `${averageMs} ms médios · janela dos últimos 2.000 eventos`)}
        {metric(
          'Pendências comerciais',
          (alerts.count ?? 0) + (followups.count ?? 0),
          `${alerts.count ?? 0} alertas · ${followups.count ?? 0} follow-ups vencidos`,
        )}
        {metric(
          'Eventos/minuto',
          eventsLastMinute.count ?? 0,
          `Evento mais antigo: ${oldestCreatedAt ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(oldestCreatedAt)) : 'sem backlog'}`,
        )}
        {metric(
          'Último ciclo',
          lastCycle.data ? `${lastCycle.data.duration_ms} ms` : 'Sem ciclo',
          lastCycle.data
            ? `${lastCycle.data.processed} processados · ${lastCycle.data.status}`
            : 'Nenhum ciclo registrado',
        )}
        {metric(
          'Modo seguro',
          globalControl.data?.dry_run ? 'DRY_RUN' : 'ATIVO',
          `${pausedRules.count ?? 0} regras pausadas · ${pausedOrganizations.count ?? 0} organizações pausadas`,
        )}
      </section>
      {can(role, 'crm:automation:manage') ? (
        <section className="mt-7 surface p-5">
          <h2 className="font-semibold">Kill switch da organização</h2>
          <p className="mt-2 text-sm text-slate-500">
            O controle global permanece restrito à operação do banco. Esta ação pausa apenas a
            organização atual.
          </p>
          <form action={setOrganizationWorkerPause.bind(null, slug)} className="mt-4 flex gap-3">
            <input
              type="hidden"
              name="paused"
              value={String(!organizationControl.data?.is_paused)}
            />
            <input type="hidden" name="reason" value="Pausa manual na interface." />
            <button className="rounded-xl border px-4 py-2 text-sm text-amber-200">
              {organizationControl.data?.is_paused ? 'Retomar organização' : 'Pausar organização'}
            </button>
          </form>
        </section>
      ) : null}
      <section className="mt-7 grid gap-6 xl:grid-cols-2">
        <article className="surface p-6">
          <h2 className="mb-4 text-xl font-semibold">Últimas falhas</h2>
          <div className="grid gap-3">
            {failures.length ? (
              failures.map((item) => (
                <RecordCard
                  key={item.id}
                  title={item.event_type}
                  subtitle={item.status}
                  meta={item.last_error ?? 'Sem detalhe registrado'}
                />
              ))
            ) : (
              <EmptyState
                title="Nenhuma falha na janela"
                description="A fila não possui eventos falhos ou dead-letter entre os registros carregados."
              />
            )}
          </div>
        </article>
        <article className="surface p-6">
          <h2 className="mb-4 text-xl font-semibold">Automações com maior taxa de erro</h2>
          <div className="grid gap-3">
            {riskyRules.length ? (
              riskyRules.map((item) => (
                <RecordCard
                  key={item.name}
                  title={item.name}
                  subtitle={`${item.failed} falhas em ${item.total} execuções`}
                  meta={`${((item.failed / item.total) * 100).toFixed(1)}% de erro`}
                />
              ))
            ) : (
              <EmptyState
                title="Sem automações com erro"
                description="Nenhuma falha de regra foi registrada na janela carregada."
              />
            )}
          </div>
        </article>
      </section>
      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {areas.map(([path, title, description]) => (
          <Link
            key={path}
            href={`/app/${slug}/crm/operacoes/${path}`}
            className="surface p-5 hover:border-slate-600"
          >
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-500">{description}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
