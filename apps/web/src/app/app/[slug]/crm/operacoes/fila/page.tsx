import Link from 'next/link';

import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { Select } from '@/components/ui';
import { prioritizeWorkQueue, suggestNextBestAction, type WorkItem } from '@/lib/automation/queue';
import { requireOrganization } from '@/lib/auth/authorization';
import { getCrmOptions } from '@/lib/crm/data';

export default async function WorkQueuePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    assignedTo?: string;
    priority?: string;
    pipelineId?: string;
    type?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const { slug } = await params;
  const filters = await searchParams;
  const { supabase, organization } = await requireOrganization(slug, 'crm:read');
  const now = new Date();
  const soon = new Date(now.getTime() + 7 * 86400000);
  const [{ data: activities }, { data: leads }, { data: opportunities }, options] =
    await Promise.all([
      supabase
        .from('crm_activities')
        .select('id,title,status,scheduled_at,assigned_to,priority,type,lead_id')
        .eq('organization_id', organization.id)
        .eq('status', 'pending')
        .order('scheduled_at')
        .limit(500),
      supabase
        .from('crm_leads')
        .select('id,name,status,temperature,assigned_to,next_action_at,created_at')
        .eq('organization_id', organization.id)
        .not('status', 'in', '(converted,lost)')
        .limit(500),
      supabase
        .from('crm_opportunities')
        .select(
          'id,title,status,assigned_to,pipeline_id,expected_close_date,updated_at,crm_pipeline_stages(name)',
        )
        .eq('organization_id', organization.id)
        .eq('status', 'open')
        .limit(500),
      getCrmOptions(supabase, organization.id),
    ]);
  const items: WorkItem[] = [];
  for (const activity of activities ?? [])
    if (new Date(activity.scheduled_at) < now)
      items.push({
        id: `activity-${activity.id}`,
        type: 'overdue_activity',
        title: activity.title,
        assignedTo: activity.assigned_to,
        dueAt: activity.scheduled_at,
        priority: activity.priority === 'urgent' ? 100 : 90,
        href: `/app/${slug}/crm/atividades?edit=${activity.id}`,
      });
    else if (
      new Date(activity.scheduled_at).toDateString() === now.toDateString() &&
      activity.type === 'follow_up'
    )
      items.push({
        id: `followup-${activity.id}`,
        type: 'followup_today',
        title: activity.title,
        assignedTo: activity.assigned_to,
        dueAt: activity.scheduled_at,
        priority: 80,
        href: `/app/${slug}/crm/atividades?edit=${activity.id}`,
      });
  for (const lead of leads ?? []) {
    const hasActivity = (activities ?? []).some((item) => item.lead_id === lead.id);
    if (lead.status === 'new' && !hasActivity)
      items.push({
        id: `first-${lead.id}`,
        type: 'first_contact',
        title: `${lead.name} · ${suggestNextBestAction({ entity: 'lead', status: lead.status, temperature: lead.temperature, hasActivity })}`,
        assignedTo: lead.assigned_to,
        dueAt: lead.created_at,
        priority: 85,
        href: `/app/${slug}/crm/leads?edit=${lead.id}`,
      });
    else if (lead.temperature === 'hot')
      items.push({
        id: `hot-${lead.id}`,
        type: 'hot_lead',
        title: `${lead.name} · lead quente`,
        assignedTo: lead.assigned_to,
        dueAt: lead.next_action_at,
        priority: 75,
        href: `/app/${slug}/crm/leads?edit=${lead.id}`,
      });
  }
  for (const opportunity of opportunities ?? []) {
    const days = Math.floor(
      (now.getTime() - new Date(opportunity.updated_at).getTime()) / 86400000,
    );
    const stage = opportunity.crm_pipeline_stages as unknown as { name: string } | null;
    if (days >= 7)
      items.push({
        id: `stale-${opportunity.id}`,
        type: 'stale_opportunity',
        title: `${opportunity.title} · ${suggestNextBestAction({ entity: 'opportunity', status: opportunity.status, hasActivity: false, stageName: stage?.name, daysStale: days })}`,
        assignedTo: opportunity.assigned_to,
        pipelineId: opportunity.pipeline_id,
        dueAt: opportunity.updated_at,
        priority: 70 + Math.min(days, 20),
        href: `/app/${slug}/crm/oportunidades?edit=${opportunity.id}`,
      });
    if (opportunity.expected_close_date && new Date(opportunity.expected_close_date) <= soon)
      items.push({
        id: `close-${opportunity.id}`,
        type: 'closing_soon',
        title: `${opportunity.title} · fechamento próximo`,
        assignedTo: opportunity.assigned_to,
        pipelineId: opportunity.pipeline_id,
        dueAt: opportunity.expected_close_date,
        priority: 65,
        href: `/app/${slug}/crm/oportunidades?edit=${opportunity.id}`,
      });
  }
  const filtered = prioritizeWorkQueue(items).filter(
    (item) =>
      (!filters.assignedTo || item.assignedTo === filters.assignedTo) &&
      (!filters.pipelineId || item.pipelineId === filters.pipelineId) &&
      (!filters.type || item.type === filters.type) &&
      (!filters.priority || item.priority >= Number(filters.priority)) &&
      (!filters.from || !item.dueAt || new Date(item.dueAt) >= new Date(filters.from)) &&
      (!filters.to || !item.dueAt || new Date(item.dueAt) <= new Date(`${filters.to}T23:59:59`)),
  );
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Fila de Trabalho"
        description="O que precisa ser feito agora, ordenado por critérios determinísticos."
      />
      <form className="surface mt-7 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-6">
        <Select name="assignedTo" defaultValue={filters.assignedTo ?? ''}>
          <option value="">Todos os responsáveis</option>
          {options.members.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        <Select name="priority" defaultValue={filters.priority ?? ''}>
          <option value="">Toda prioridade</option>
          <option value="90">Crítica</option>
          <option value="75">Alta</option>
          <option value="50">Normal</option>
        </Select>
        <Select name="pipelineId" defaultValue={filters.pipelineId ?? ''}>
          <option value="">Todos os pipelines</option>
          {options.pipelines.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        <Select name="type" defaultValue={filters.type ?? ''}>
          <option value="">Todos os tipos</option>
          <option value="overdue_activity">Atividade vencida</option>
          <option value="hot_lead">Lead quente</option>
          <option value="first_contact">Primeiro contato</option>
          <option value="followup_today">Follow-up do dia</option>
          <option value="stale_opportunity">Oportunidade parada</option>
          <option value="closing_soon">Fechamento próximo</option>
        </Select>
        <input
          className="rounded-xl border bg-transparent px-3"
          name="from"
          type="date"
          defaultValue={filters.from}
          aria-label="De"
        />
        <button className="rounded-xl bg-slate-800 px-4 text-sm">Filtrar</button>
      </form>
      <section className="surface mt-7 p-6">
        <h2 className="mb-5 text-xl font-semibold">{filtered.length} ações priorizadas</h2>
        <div className="grid gap-3">
          {filtered.length ? (
            filtered.map((item) => (
              <RecordCard
                key={item.id}
                title={item.title}
                subtitle={`${item.type.replaceAll('_', ' ')} · prioridade ${item.priority}`}
                meta={
                  item.dueAt
                    ? new Intl.DateTimeFormat('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: item.dueAt.includes('T') ? 'short' : undefined,
                      }).format(new Date(item.dueAt))
                    : 'Sem prazo'
                }
                actions={
                  <Link href={item.href} className="text-cyan-200">
                    Abrir
                  </Link>
                }
              />
            ))
          ) : (
            <EmptyState
              title="Fila vazia"
              description="Nenhuma ação corresponde aos filtros atuais."
            />
          )}
        </div>
      </section>
    </div>
  );
}
