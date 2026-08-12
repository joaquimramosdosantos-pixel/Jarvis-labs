'use server';

import { revalidatePath } from 'next/cache';

import type { FormState } from '@/app/(auth)/actions';
import { nextFollowupStep } from '@/lib/automation/followup';
import { processCommercialOutbox } from '@/lib/automation/worker';
import { requireOrganization } from '@/lib/auth/authorization';
import {
  automationRuleSchema,
  alertLifecycleSchema,
  enrollmentSchema,
  followupSequenceSchema,
  followupStepSchema,
  scoringSettingsSchema,
  slaSettingsSchema,
  deadLetterActionSchema,
  workerPauseSchema,
} from '@/lib/validation/automation';

function refresh(slug: string) {
  revalidatePath(`/app/${slug}/crm`);
  revalidatePath(`/app/${slug}/crm/operacoes`, 'layout');
}
function issue(error: { issues: { message: string }[] }) {
  return error.issues[0]?.message ?? 'Revise os dados.';
}
function scalar(value?: string) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value && Number.isFinite(Number(value))) return Number(value);
  return value;
}

export async function saveAutomationRule(
  slug: string,
  ruleId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = automationRuleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  const conditions = parsed.data.conditionField
    ? [
        {
          field: parsed.data.conditionField,
          operator: parsed.data.conditionOperator,
          value: scalar(parsed.data.conditionValue),
        },
      ]
    : [];
  const actions = [
    {
      type: parsed.data.actionType,
      value: scalar(parsed.data.actionValue),
      title: parsed.data.actionTitle,
      delayDays: parsed.data.delayDays,
      pipelineId: parsed.data.pipelineId,
      stageId: parsed.data.stageId,
    },
  ];
  const payload = {
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    trigger_event: parsed.data.triggerEvent,
    conditions,
    actions,
    priority: parsed.data.priority,
    is_active: parsed.data.isActive,
    updated_by: user.id,
  };
  const result = ruleId
    ? await supabase
        .from('crm_automation_rules')
        .update(payload)
        .eq('id', ruleId)
        .eq('organization_id', organization.id)
    : await supabase
        .from('crm_automation_rules')
        .insert({ ...payload, organization_id: organization.id, created_by: user.id });
  if (result.error) return { error: 'Não foi possível salvar a automação.' };
  refresh(slug);
  return { success: ruleId ? 'Automação atualizada.' : 'Automação criada.' };
}

export async function toggleAutomationRule(slug: string, ruleId: string, active: boolean) {
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  await supabase
    .from('crm_automation_rules')
    .update({ is_active: active, updated_by: user.id })
    .eq('id', ruleId)
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function setAutomationPause(slug: string, ruleId: string, formData: FormData) {
  const parsed = workerPauseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  await supabase
    .from('crm_automation_rules')
    .update({
      is_paused: parsed.data.paused,
      paused_at: parsed.data.paused ? new Date().toISOString() : null,
      pause_reason: parsed.data.paused ? (parsed.data.reason ?? 'Pausa operacional.') : null,
      updated_by: user.id,
    })
    .eq('id', ruleId)
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function saveFollowupSequence(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = followupSequenceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  const { error } = await supabase.from('crm_followup_sequences').insert({
    organization_id: organization.id,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    created_by: user.id,
    updated_by: user.id,
  });
  if (error) return { error: 'Não foi possível criar a sequência.' };
  refresh(slug);
  return { success: 'Sequência criada.' };
}

export async function saveFollowupStep(
  slug: string,
  sequenceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = followupStepSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  const { supabase, organization } = await requireOrganization(slug, 'crm:automation:manage');
  const { error } = await supabase.from('crm_followup_steps').insert({
    organization_id: organization.id,
    sequence_id: sequenceId,
    position: parsed.data.position,
    delay_days: parsed.data.delayDays,
    title: parsed.data.title,
    activity_type: parsed.data.activityType,
    priority: parsed.data.priority,
  });
  if (error) return { error: 'Não foi possível adicionar a etapa.' };
  refresh(slug);
  return { success: 'Etapa adicionada.' };
}

export async function toggleFollowupSequence(slug: string, sequenceId: string, active: boolean) {
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  await supabase
    .from('crm_followup_sequences')
    .update({ is_active: active, updated_by: user.id })
    .eq('id', sequenceId)
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function setFollowupPause(slug: string, sequenceId: string, formData: FormData) {
  const parsed = workerPauseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  await supabase
    .from('crm_followup_sequences')
    .update({
      is_paused: parsed.data.paused,
      paused_at: parsed.data.paused ? new Date().toISOString() : null,
      pause_reason: parsed.data.paused ? (parsed.data.reason ?? 'Pausa operacional.') : null,
      updated_by: user.id,
    })
    .eq('id', sequenceId)
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function setOrganizationWorkerPause(slug: string, formData: FormData) {
  const parsed = workerPauseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  await supabase
    .from('crm_worker_organization_settings')
    .update({
      is_paused: parsed.data.paused,
      pause_reason: parsed.data.paused ? (parsed.data.reason ?? 'Pausa operacional.') : null,
      updated_by: user.id,
    })
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function handleDeadLetter(slug: string, eventId: string, formData: FormData) {
  const parsed = deadLetterActionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:run');
  const rpc =
    parsed.data.action === 'requeue'
      ? 'requeue_crm_dead_letter'
      : parsed.data.action === 'discard'
        ? 'discard_crm_dead_letter'
        : 'note_crm_dead_letter';
  await supabase.rpc(rpc, {
    target_organization_id: organization.id,
    target_event_id: eventId,
    target_note: parsed.data.note,
    target_actor_id: user.id,
  });
  refresh(slug);
}

export async function enrollLead(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = enrollmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:run');
  const { data: steps } = await supabase
    .from('crm_followup_steps')
    .select('id, position, delay_days, title')
    .eq('organization_id', organization.id)
    .eq('sequence_id', parsed.data.sequenceId)
    .eq('is_active', true)
    .order('position');
  const next = nextFollowupStep(steps ?? [], 0, new Date());
  const { error } = await supabase.from('crm_followup_enrollments').insert({
    organization_id: organization.id,
    sequence_id: parsed.data.sequenceId,
    lead_id: parsed.data.leadId,
    assigned_to: parsed.data.assignedTo ?? null,
    next_step_at: next?.dueAt.toISOString() ?? null,
    enrolled_by: user.id,
  });
  if (error)
    return {
      error:
        error.code === '23505'
          ? 'Este lead já participa da sequência.'
          : 'Não foi possível associar o lead.',
    };
  refresh(slug);
  return { success: 'Lead associado à sequência.' };
}

export async function stopEnrollment(
  slug: string,
  enrollmentId: string,
  reason = 'Interrompida manualmente',
) {
  const { supabase, organization } = await requireOrganization(slug, 'crm:automation:run');
  await supabase
    .from('crm_followup_enrollments')
    .update({ status: 'stopped', stop_reason: reason, stopped_at: new Date().toISOString() })
    .eq('id', enrollmentId)
    .eq('organization_id', organization.id);
  refresh(slug);
}

export async function saveSlaSettings(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = slaSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  const { error } = await supabase
    .from('crm_sla_settings')
    .update({
      first_contact_minutes: parsed.data.firstContactMinutes,
      followup_hours: parsed.data.followupHours,
      stale_opportunity_days: parsed.data.staleOpportunityDays,
      overdue_activity_limit: parsed.data.overdueActivityLimit,
      updated_by: user.id,
    })
    .eq('organization_id', organization.id);
  if (error) return { error: 'Não foi possível salvar o SLA.' };
  refresh(slug);
  return { success: 'SLA atualizado.' };
}

export async function saveScoringSettings(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = scoringSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: issue(parsed.error) };
  let sourceScores = {};
  try {
    sourceScores = parsed.data.sourceScores ? JSON.parse(parsed.data.sourceScores) : {};
  } catch {
    return { error: 'Pontuações por origem devem ser JSON válido.' };
  }
  const weights = {
    temperature: parsed.data.temperature,
    source: parsed.data.source,
    interest: parsed.data.interest,
    estimated_value: parsed.data.estimatedValue,
    qualification: parsed.data.qualification,
    recent_activity: parsed.data.recentActivity,
    response_speed: parsed.data.responseSpeed,
    funnel_progress: parsed.data.funnelProgress,
  };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:manage');
  const { error } = await supabase
    .from('crm_scoring_settings')
    .update({ weights, source_scores: sourceScores, updated_by: user.id })
    .eq('organization_id', organization.id);
  if (error) return { error: 'Não foi possível salvar o scoring.' };
  refresh(slug);
  return { success: 'Lead scoring atualizado.' };
}

export async function processCommercialOperations(slug: string) {
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:run');
  const workerId = crypto.randomUUID();
  const startedAt = new Date();
  const { data: locked } = await supabase.rpc('begin_crm_organization_cycle', {
    target_organization_id: organization.id,
    target_worker_id: workerId,
    target_lease_seconds: 120,
  });
  if (!locked) return;
  let summary: Awaited<ReturnType<typeof processCommercialOutbox>> | null = null;
  let cycleError: string | null = null;
  try {
    summary = await processCommercialOutbox(supabase, organization.id, user.id, { workerId });
  } catch (caught) {
    cycleError = caught instanceof Error ? caught.message : 'Falha no ciclo manual.';
  }
  await supabase.rpc('finish_crm_organization_cycle', {
    target_organization_id: organization.id,
    target_worker_id: workerId,
    target_invoker: 'manual-ui',
    target_dry_run: summary?.dryRun ?? true,
    target_claimed: summary?.claimed ?? 0,
    target_processed: summary?.processed ?? 0,
    target_failed: summary?.failed ?? 1,
    target_dead_letter: summary?.deadLetter ?? 0,
    target_duration_ms: Date.now() - startedAt.getTime(),
    target_status: cycleError ? 'failed' : summary?.failed ? 'degraded' : 'completed',
    target_started_at: startedAt.toISOString(),
    target_error: cycleError,
  });
  refresh(slug);
}

export async function updateAlertLifecycle(slug: string, alertId: string, formData: FormData) {
  const parsed = alertLifecycleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:automation:run');
  const now = new Date().toISOString();
  const payload =
    parsed.data.action === 'acknowledge'
      ? {
          status: 'acknowledged',
          assigned_to: parsed.data.assignedTo ?? user.id,
          acknowledged_by: user.id,
          acknowledged_at: now,
        }
      : parsed.data.action === 'resolve'
        ? {
            status: 'resolved',
            assigned_to: parsed.data.assignedTo ?? user.id,
            resolved_by: user.id,
            resolved_at: now,
            resolution: parsed.data.resolution ?? 'Resolvido operacionalmente.',
          }
        : {
            status: 'dismissed',
            dismissed_by: user.id,
            dismissed_at: now,
            resolution: parsed.data.resolution ?? 'Descartado operacionalmente.',
          };
  await supabase
    .from('crm_alerts')
    .update(payload)
    .eq('id', alertId)
    .eq('organization_id', organization.id);
  refresh(slug);
}
