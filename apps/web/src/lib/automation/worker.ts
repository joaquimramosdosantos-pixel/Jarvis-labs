import { selectRules } from './engine';
import { calculateLeadScore, type ScoringWeights } from './scoring';
import { detectSlaViolations } from './sla';
import { automationEvents, type AutomationRule, type CommercialEvent } from './types';

type SupabaseClient = Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>;
type OutboxEvent = {
  id: string;
  event_type: string;
  entity_type: 'lead' | 'opportunity' | 'activity' | 'organization';
  entity_id: string | null;
  chain_id: string;
  depth: number;
  visited_rule_ids: string[];
  attempts: number;
};
type WorkerControls = {
  globalPaused: boolean;
  organizationPaused: boolean;
  dryRun: boolean;
  batchSize: number;
  maxEventsPerOrganization: number;
  maxCycleSeconds: number;
  leadCursor?: string | null;
  opportunityCursor?: string | null;
};
export type WorkerSummary = {
  workerId: string;
  claimed: number;
  processed: number;
  failed: number;
  deadLetter: number;
  retries: number;
  dryRun: boolean;
  timedOut: boolean;
};
export type WorkerOptions = {
  workerId?: string;
  batchSize?: number;
  maxEvents?: number;
  deadline?: number;
  refreshState?: boolean;
};

export function retryDelaySeconds(attempt: number) {
  return Math.min(3600, 30 * 2 ** Math.max(0, attempt));
}

export function nextCursor<T extends { id: string }>(page: T[], pageSize: number) {
  return page.length === pageSize ? (page.at(-1)?.id ?? null) : null;
}

export function boundedBatchSize(
  requested: number,
  configured: number,
  organizationMaximum: number,
) {
  return Math.max(1, Math.min(requested, configured, organizationMaximum, 200));
}

async function advanceCursor(
  supabase: SupabaseClient,
  organizationId: string,
  entityType: 'lead' | 'opportunity',
  cursor: string | null,
) {
  const { error } = await supabase.rpc('advance_crm_operational_cursor', {
    target_organization_id: organizationId,
    target_entity_type: entityType,
    target_cursor: cursor,
  });
  if (error) throw new Error(error.message);
}

async function insertAlerts(
  supabase: SupabaseClient,
  organizationId: string,
  violations: ReturnType<typeof detectSlaViolations>,
  now: Date,
) {
  for (const violation of violations) {
    const { error } = await supabase.from('crm_alerts').upsert(
      {
        organization_id: organizationId,
        alert_type: violation.type,
        entity_type: violation.entityType,
        entity_id: violation.entityId || null,
        title: `SLA violado: ${violation.type}`,
        idempotency_key: `${violation.type}:${violation.entityId || organizationId}:${now.toISOString().slice(0, 10)}`,
      },
      { onConflict: 'organization_id,idempotency_key', ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
  }
}

async function refreshOperationalPage(
  supabase: SupabaseClient,
  organizationId: string,
  controls: WorkerControls,
  pageSize: number,
  now: Date,
) {
  const [{ data: sla }, { data: scoring }] = await Promise.all([
    supabase.from('crm_sla_settings').select('*').eq('organization_id', organizationId).single(),
    supabase
      .from('crm_scoring_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single(),
  ]);
  let leadQuery = supabase
    .from('crm_leads')
    .select(
      'id,status,temperature,source,interest,estimated_value,qualification,probability,created_at',
    )
    .eq('organization_id', organizationId)
    .order('id')
    .limit(pageSize);
  if (controls.leadCursor) leadQuery = leadQuery.gt('id', controls.leadCursor);
  const { data: leads, error: leadError } = await leadQuery;
  if (leadError) throw new Error(leadError.message);
  const leadIds = (leads ?? []).map((lead) => lead.id);
  const { data: contacts, error: contactError } = leadIds.length
    ? await supabase.rpc('crm_lead_last_contacts', {
        target_organization_id: organizationId,
        target_lead_ids: leadIds,
      })
    : { data: [], error: null };
  if (contactError) throw new Error(contactError.message);
  const lastContact = new Map(
    ((contacts ?? []) as { lead_id: string; last_contact_at: string }[]).map((item) => [
      item.lead_id,
      item.last_contact_at,
    ]),
  );
  if (sla)
    await insertAlerts(
      supabase,
      organizationId,
      detectSlaViolations(
        {
          leads: (leads ?? []).map((lead) => ({
            id: lead.id,
            status: lead.status,
            createdAt: lead.created_at,
            lastContactAt: lastContact.get(lead.id),
          })),
          opportunities: [],
          activities: [],
        },
        {
          firstContactMinutes: sla.first_contact_minutes,
          followupHours: sla.followup_hours,
          staleOpportunityDays: sla.stale_opportunity_days,
          overdueActivityLimit: sla.overdue_activity_limit,
        },
        now,
      ),
      now,
    );
  if (scoring)
    for (const lead of leads ?? []) {
      const result = calculateLeadScore(
        {
          temperature: lead.temperature,
          source: lead.source,
          interest: lead.interest,
          estimatedValue: Number(lead.estimated_value),
          qualification: lead.qualification,
          hasRecentActivity:
            !!lastContact.get(lead.id) &&
            new Date(lastContact.get(lead.id) as string) > new Date(now.getTime() - 30 * 86400000),
          probability: lead.probability,
        },
        scoring.weights as ScoringWeights,
        scoring.source_scores as Record<string, number>,
      );
      const { error } = await supabase.from('crm_lead_scores').upsert(
        {
          organization_id: organizationId,
          lead_id: lead.id,
          score: result.score,
          factors: result.factors,
          calculated_at: now.toISOString(),
        },
        { onConflict: 'organization_id,lead_id' },
      );
      if (error) throw new Error(error.message);
    }
  await advanceCursor(supabase, organizationId, 'lead', nextCursor(leads ?? [], pageSize));

  let opportunityQuery = supabase
    .from('crm_opportunities')
    .select('id,status,updated_at')
    .eq('organization_id', organizationId)
    .order('id')
    .limit(pageSize);
  if (controls.opportunityCursor)
    opportunityQuery = opportunityQuery.gt('id', controls.opportunityCursor);
  const { data: opportunities, error: opportunityError } = await opportunityQuery;
  if (opportunityError) throw new Error(opportunityError.message);
  if (sla) {
    const { count: overdueCount, error: overdueError } = await supabase
      .from('crm_activities')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'pending')
      .lt('scheduled_at', now.toISOString());
    if (overdueError) throw new Error(overdueError.message);
    const violations = detectSlaViolations(
      {
        leads: [],
        opportunities: (opportunities ?? []).map((item) => ({
          id: item.id,
          status: item.status,
          updatedAt: item.updated_at,
        })),
        activities: [],
      },
      {
        firstContactMinutes: sla.first_contact_minutes,
        followupHours: sla.followup_hours,
        staleOpportunityDays: sla.stale_opportunity_days,
        overdueActivityLimit: sla.overdue_activity_limit,
      },
      now,
    );
    if ((overdueCount ?? 0) > sla.overdue_activity_limit)
      violations.push({
        type: 'overdue_activity_limit',
        entityType: 'organization',
        entityId: '',
      });
    await insertAlerts(supabase, organizationId, violations, now);
  }
  await advanceCursor(
    supabase,
    organizationId,
    'opportunity',
    nextCursor(opportunities ?? [], pageSize),
  );
}

export async function processCommercialOutbox(
  supabase: SupabaseClient,
  organizationId: string,
  actorId: string,
  options: WorkerOptions = {},
): Promise<WorkerSummary> {
  const workerId = options.workerId ?? crypto.randomUUID();
  const { data: controlData, error: controlsError } = await supabase.rpc(
    'get_crm_worker_controls',
    { target_organization_id: organizationId },
  );
  if (controlsError) throw new Error(controlsError.message);
  const controls = controlData as unknown as WorkerControls;
  if (!controls || controls.globalPaused || controls.organizationPaused)
    throw new Error('Worker pausado.');
  const batchSize = boundedBatchSize(
    options.batchSize ?? controls.batchSize,
    controls.batchSize,
    options.maxEvents ?? controls.maxEventsPerOrganization,
  );
  const summary: WorkerSummary = {
    workerId,
    claimed: 0,
    processed: 0,
    failed: 0,
    deadLetter: 0,
    retries: 0,
    dryRun: controls.dryRun,
    timedOut: false,
  };
  const { error: heartbeatError } = await supabase.rpc('mark_crm_worker_started', {
    target_organization_id: organizationId,
    target_worker_id: workerId,
  });
  if (heartbeatError) throw new Error(heartbeatError.message);
  const { error: recurringError } = await supabase.rpc('enqueue_crm_recurring_events_page', {
    target_organization_id: organizationId,
    target_batch_size: batchSize,
  });
  if (recurringError) throw new Error(recurringError.message);
  const { data, error } = await supabase.rpc('claim_crm_outbox_controlled', {
    target_organization_id: organizationId,
    target_worker_id: workerId,
    target_batch_size: batchSize,
  });
  if (error) throw new Error(error.message);
  const events = (data ?? []) as unknown as OutboxEvent[];
  summary.claimed = events.length;
  for (const event of events) {
    if (options.deadline && Date.now() >= options.deadline) summary.timedOut = true;
    let failure: string | null = null;
    const intended: { ruleId: string; actions: string[] }[] = [];
    try {
      if (controls.dryRun && event.event_type === 'followup_due')
        intended.push({ ruleId: 'followup', actions: ['advance_sequence', 'create_activity'] });
      if (controls.dryRun && event.event_type === 'sla_due')
        intended.push({ ruleId: 'sla', actions: ['evaluate_sla', 'calculate_scoring'] });
      if (event.event_type === 'followup_due' && !controls.dryRun) {
        const { error: followupError } = await supabase.rpc(
          'process_crm_followup_event_controlled',
          {
            target_organization_id: organizationId,
            target_event_id: event.id,
            target_worker_id: workerId,
            target_actor_id: actorId,
          },
        );
        if (followupError) throw new Error(followupError.message);
      } else if (
        automationEvents.includes(event.event_type as (typeof automationEvents)[number]) &&
        event.entity_id
      ) {
        const { data: snapshot, error: snapshotError } = await supabase.rpc('crm_entity_snapshot', {
          target_organization_id: organizationId,
          target_entity_type: event.entity_type,
          target_entity_id: event.entity_id,
        });
        if (snapshotError) throw new Error(snapshotError.message);
        const { data: rulesData, error: rulesError } = await supabase
          .from('crm_automation_rules')
          .select('id,is_active,is_paused,trigger_event,conditions,actions,priority')
          .eq('organization_id', organizationId)
          .eq('trigger_event', event.event_type)
          .eq('is_active', true)
          .eq('is_paused', false)
          .order('priority');
        if (rulesError) throw new Error(rulesError.message);
        const commercialEvent: CommercialEvent = {
          id: event.id,
          name: event.event_type as CommercialEvent['name'],
          organizationId,
          entityType: event.entity_type as CommercialEvent['entityType'],
          entityId: event.entity_id,
          data: (snapshot ?? {}) as Record<string, unknown>,
          chainId: event.chain_id,
          depth: event.depth,
          visitedRuleIds: event.visited_rule_ids,
        };
        for (const rule of selectRules(
          commercialEvent,
          (rulesData ?? []) as unknown as AutomationRule[],
        )) {
          intended.push({ ruleId: rule.id, actions: rule.actions.map((action) => action.type) });
          const rpc = controls.dryRun
            ? 'simulate_crm_automation_rule'
            : 'execute_crm_automation_rule_controlled';
          const { data: runData, error: runError } = await supabase.rpc(rpc, {
            target_organization_id: organizationId,
            target_rule_id: rule.id,
            target_outbox_id: event.id,
            target_worker_id: workerId,
            target_actor_id: actorId,
          });
          if (runError) throw new Error(runError.message);
          const run = runData as unknown as { status?: string; error_message?: string } | null;
          if (run?.status === 'failed') throw new Error(run.error_message ?? 'Falha na automação.');
        }
      }
    } catch (caught) {
      failure = caught instanceof Error ? caught.message : 'Falha interna do worker.';
    }
    if (controls.dryRun && !failure) {
      const { error: dryRunError } = await supabase.rpc('finish_crm_outbox_dry_run', {
        target_organization_id: organizationId,
        target_event_id: event.id,
        target_worker_id: workerId,
        target_result: { eventType: event.event_type, intended },
      });
      if (dryRunError) failure = dryRunError.message;
    } else {
      const { data: finished, error: finishError } = await supabase.rpc('finish_crm_outbox', {
        target_organization_id: organizationId,
        target_event_id: event.id,
        target_worker_id: workerId,
        target_success: !failure,
        target_error: failure,
      });
      if (finishError) failure = finishError.message;
      const finalEvent = finished as unknown as { status?: string } | null;
      if (failure && finalEvent?.status === 'dead_letter') summary.deadLetter += 1;
    }
    if (!failure) summary.processed += 1;
    else {
      summary.failed += 1;
      summary.retries += 1;
    }
  }
  if (!controls.dryRun && options.refreshState !== false)
    await refreshOperationalPage(supabase, organizationId, controls, batchSize, new Date());
  await supabase.rpc('record_crm_worker_result', {
    target_organization_id: organizationId,
    target_worker_id: workerId,
    target_batch_size: summary.claimed,
    target_processed: summary.processed,
    target_failed: summary.failed + summary.deadLetter,
    target_error: summary.failed || summary.deadLetter ? 'Uma ou mais tarefas falharam.' : null,
  });
  return summary;
}
