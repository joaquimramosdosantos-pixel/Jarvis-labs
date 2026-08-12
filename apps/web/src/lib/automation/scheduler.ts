import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';

import { processCommercialOutbox, type WorkerSummary } from './worker';
import { getPublicEnv, getWorkerEnv } from '../env';

type OrganizationSlot = { organization_id: string; last_scheduled_at: string | null };
export type SchedulerSummary = {
  workerId: string;
  invoker: string;
  organizations: number;
  claimed: number;
  processed: number;
  failed: number;
  deadLetter: number;
  dryRun: boolean;
  timedOut: boolean;
};

export function fairOrganizationOrder(slots: OrganizationSlot[]) {
  return [...slots].sort((left, right) => {
    if (!left.last_scheduled_at) return right.last_scheduled_at ? -1 : 0;
    if (!right.last_scheduled_at) return 1;
    return (
      left.last_scheduled_at.localeCompare(right.last_scheduled_at) ||
      left.organization_id.localeCompare(right.organization_id)
    );
  });
}

export async function createScheduledWorkerClient() {
  const publicEnv = getPublicEnv();
  const workerEnv = getWorkerEnv();
  const supabase = createSupabaseClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await supabase.auth.signInWithPassword({
    email: workerEnv.WORKER_SUPABASE_EMAIL,
    password: workerEnv.WORKER_SUPABASE_PASSWORD,
  });
  if (error || !data.user) throw new Error('Credenciais do operador do worker inválidas.');
  return { supabase, actorId: data.user.id };
}

export async function runCommercialWorkerCycle(
  supabase: SupabaseClient,
  actorId: string,
  invoker: string,
): Promise<SchedulerSummary> {
  const workerId = crypto.randomUUID();
  const { data: acquired, error: invocationError } = await supabase.rpc(
    'begin_crm_scheduler_invocation',
    { target_worker_id: workerId, target_lease_seconds: 120 },
  );
  if (invocationError) throw new Error(invocationError.message);
  if (!acquired) throw new Error('Ciclo recusado por pausa, rate limit ou lock concorrente.');
  const total: SchedulerSummary = {
    workerId,
    invoker,
    organizations: 0,
    claimed: 0,
    processed: 0,
    failed: 0,
    deadLetter: 0,
    dryRun: true,
    timedOut: false,
  };
  try {
    const { data, error } = await supabase.rpc('list_crm_worker_organizations', {
      target_limit: 200,
    });
    if (error) throw new Error(error.message);
    const organizations = fairOrganizationOrder((data ?? []) as OrganizationSlot[]);
    let deadline = Date.now() + 55000;
    for (const slot of organizations) {
      if (Date.now() >= deadline) {
        total.timedOut = true;
        break;
      }
      const { data: controls, error: controlsError } = await supabase.rpc(
        'get_crm_worker_controls',
        { target_organization_id: slot.organization_id },
      );
      if (controlsError) throw new Error(controlsError.message);
      const config = controls as unknown as {
        dryRun: boolean;
        batchSize: number;
        maxEventsPerOrganization: number;
        maxCycleSeconds: number;
      };
      deadline = Math.min(deadline, Date.now() + config.maxCycleSeconds * 1000);
      const { data: organizationLock, error: lockError } = await supabase.rpc(
        'begin_crm_organization_cycle',
        {
          target_organization_id: slot.organization_id,
          target_worker_id: workerId,
          target_lease_seconds: Math.min(300, config.maxCycleSeconds + 30),
        },
      );
      if (lockError || !organizationLock) continue;
      const startedAt = new Date();
      let summary: WorkerSummary | null = null;
      let cycleError: string | null = null;
      try {
        summary = await processCommercialOutbox(supabase as never, slot.organization_id, actorId, {
          workerId,
          batchSize: config.batchSize,
          maxEvents: config.maxEventsPerOrganization,
          deadline,
        });
      } catch (caught) {
        cycleError = caught instanceof Error ? caught.message : 'Falha interna do ciclo.';
      }
      const duration = Date.now() - startedAt.getTime();
      const { error: finishError } = await supabase.rpc('finish_crm_organization_cycle', {
        target_organization_id: slot.organization_id,
        target_worker_id: workerId,
        target_invoker: invoker,
        target_dry_run: summary?.dryRun ?? config.dryRun,
        target_claimed: summary?.claimed ?? 0,
        target_processed: summary?.processed ?? 0,
        target_failed: summary?.failed ?? 1,
        target_dead_letter: summary?.deadLetter ?? 0,
        target_duration_ms: duration,
        target_status: cycleError
          ? 'failed'
          : summary?.timedOut
            ? 'timed_out'
            : summary?.failed
              ? 'degraded'
              : 'completed',
        target_started_at: startedAt.toISOString(),
        target_error: cycleError,
      });
      if (finishError) throw new Error(finishError.message);
      total.organizations += 1;
      total.claimed += summary?.claimed ?? 0;
      total.processed += summary?.processed ?? 0;
      total.failed += summary?.failed ?? 1;
      total.deadLetter += summary?.deadLetter ?? 0;
      total.dryRun = total.dryRun && (summary?.dryRun ?? config.dryRun);
    }
    return total;
  } finally {
    await supabase.rpc('finish_crm_scheduler_invocation', { target_worker_id: workerId });
  }
}
