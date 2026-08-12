'use server';

import { revalidatePath } from 'next/cache';

import type { FormState } from '@/app/(auth)/actions';
import { requireOrganization } from '@/lib/auth/authorization';
import {
  saveActivityRecord,
  saveLeadRecord,
  saveOpportunityRecord,
  setActivityStatusRecord,
} from '@/lib/crm/repository';
import {
  activitySchema,
  companySchema,
  contactSchema,
  leadSchema,
  opportunitySchema,
  pipelineSchema,
  stageSchema,
} from '@/lib/validation/crm';

type ParsedError = { issues: { message: string }[] };

function firstIssue(error: ParsedError) {
  return error.issues[0]?.message ?? 'Revise os dados informados.';
}

function databaseMessage(error: { code?: string } | null) {
  if (!error) return undefined;
  if (error.code === '23503') return 'Uma referência não pertence à organização atual.';
  if (error.code === '23505') return 'Já existe um registro com estes dados.';
  return 'Não foi possível salvar. Tente novamente.';
}

function refresh(slug: string, area: string) {
  revalidatePath(`/app/${slug}`);
  revalidatePath(`/app/${slug}/crm`);
  revalidatePath(`/app/${slug}/crm/${area}`);
}

export async function saveContact(
  slug: string,
  contactId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const payload = {
    full_name: parsed.data.fullName,
    email: parsed.data.email ?? null,
    phone: parsed.data.phone ?? null,
    whatsapp: parsed.data.whatsapp ?? null,
    job_title: parsed.data.jobTitle ?? null,
    company_id: parsed.data.companyId ?? null,
    source: parsed.data.source ?? null,
    assigned_to: parsed.data.assignedTo ?? null,
    status: parsed.data.status,
    notes: parsed.data.notes ?? null,
    updated_by: user.id,
  };
  const result = contactId
    ? await supabase
        .from('crm_contacts')
        .update(payload)
        .eq('id', contactId)
        .eq('organization_id', organization.id)
    : await supabase
        .from('crm_contacts')
        .insert({ ...payload, organization_id: organization.id, created_by: user.id })
        .select('id')
        .single();
  const error = databaseMessage(result.error);
  if (error) return { error };
  const savedId = contactId ?? ('data' in result ? result.data?.id : undefined);
  if (savedId) {
    const tags = [
      ...new Set(
        (parsed.data.tags ?? '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ].slice(0, 10);
    const { error: tagError } = await supabase.rpc('set_crm_contact_tags', {
      target_contact_id: savedId,
      target_tags: tags,
    });
    if (tagError) return { error: 'Contato salvo, mas não foi possível atualizar as tags.' };
  }
  refresh(slug, 'contatos');
  return { success: contactId ? 'Contato atualizado.' : 'Contato criado.' };
}

export async function setContactArchived(slug: string, contactId: string, archived: boolean) {
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  await supabase
    .from('crm_contacts')
    .update({ archived_at: archived ? new Date().toISOString() : null, updated_by: user.id })
    .eq('id', contactId)
    .eq('organization_id', organization.id);
  refresh(slug, 'contatos');
}

export async function saveCompany(
  slug: string,
  companyId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = companySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const payload = {
    legal_name: parsed.data.legalName,
    trade_name: parsed.data.tradeName ?? null,
    tax_id: parsed.data.taxId ?? null,
    segment: parsed.data.segment ?? null,
    website: parsed.data.website ?? null,
    phone: parsed.data.phone ?? null,
    whatsapp: parsed.data.whatsapp ?? null,
    email: parsed.data.email ?? null,
    address: parsed.data.address ?? null,
    city: parsed.data.city ?? null,
    state: parsed.data.state ?? null,
    country: parsed.data.country || 'Brasil',
    assigned_to: parsed.data.assignedTo ?? null,
    status: parsed.data.status,
    notes: parsed.data.notes ?? null,
    updated_by: user.id,
  };
  const result = companyId
    ? await supabase
        .from('crm_companies')
        .update(payload)
        .eq('id', companyId)
        .eq('organization_id', organization.id)
    : await supabase
        .from('crm_companies')
        .insert({ ...payload, organization_id: organization.id, created_by: user.id });
  const error = databaseMessage(result.error);
  if (error) return { error };
  refresh(slug, 'empresas');
  return { success: companyId ? 'Empresa atualizada.' : 'Empresa criada.' };
}

export async function saveLead(
  slug: string,
  leadId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = leadSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const payload = {
    name: parsed.data.name,
    contact_id: parsed.data.contactId ?? null,
    company_id: parsed.data.companyId ?? null,
    source: parsed.data.source ?? null,
    campaign: parsed.data.campaign ?? null,
    interest: parsed.data.interest ?? null,
    temperature: parsed.data.temperature,
    qualification: parsed.data.qualification ?? null,
    assigned_to: parsed.data.assignedTo ?? null,
    stage_id: parsed.data.stageId ?? null,
    status: parsed.data.status,
    estimated_value: parsed.data.estimatedValue,
    probability: parsed.data.probability,
    next_action: parsed.data.nextAction ?? null,
    next_action_at: parsed.data.nextActionAt
      ? new Date(parsed.data.nextActionAt).toISOString()
      : null,
    loss_reason: parsed.data.lossReason ?? null,
    updated_by: user.id,
  };
  const result = await saveLeadRecord(supabase, organization.id, user.id, leadId, payload);
  const error = databaseMessage(result.error);
  if (error) return { error };
  if (result.data) {
    const lead = result.data;
    if (['converted', 'lost'].includes(lead.status))
      await supabase
        .from('crm_followup_enrollments')
        .update({
          status: 'stopped',
          stop_reason: `Lead ${lead.status}`,
          stopped_at: new Date().toISOString(),
        })
        .eq('organization_id', organization.id)
        .eq('lead_id', lead.id)
        .eq('status', 'active');
  }
  refresh(slug, 'leads');
  return { success: leadId ? 'Lead atualizado.' : 'Lead criado.' };
}

export async function saveOpportunity(
  slug: string,
  opportunityId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = opportunitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const payload = {
    title: parsed.data.title,
    lead_id: parsed.data.leadId ?? null,
    contact_id: parsed.data.contactId ?? null,
    company_id: parsed.data.companyId ?? null,
    pipeline_id: parsed.data.pipelineId,
    stage_id: parsed.data.stageId,
    assigned_to: parsed.data.assignedTo ?? null,
    value: parsed.data.value,
    currency: parsed.data.currency,
    probability: parsed.data.probability,
    expected_close_date: parsed.data.expectedCloseDate ?? null,
    status: parsed.data.status,
    description: parsed.data.description ?? null,
    loss_reason: parsed.data.lossReason ?? null,
    closed_at: ['won', 'lost'].includes(parsed.data.status) ? new Date().toISOString() : null,
    updated_by: user.id,
  };
  const result = await saveOpportunityRecord(
    supabase,
    organization.id,
    user.id,
    opportunityId,
    payload,
  );
  const error = databaseMessage(result.error);
  if (error) return { error };
  refresh(slug, 'oportunidades');
  return { success: opportunityId ? 'Oportunidade atualizada.' : 'Oportunidade criada.' };
}

export async function moveOpportunity(slug: string, opportunityId: string, stageId: string) {
  const { supabase } = await requireOrganization(slug, 'crm:write');
  const { error } = await supabase.rpc('move_crm_opportunity', {
    target_opportunity_id: opportunityId,
    target_stage_id: stageId,
  });
  if (error) throw new Error('Não foi possível mover a oportunidade.');
  refresh(slug, 'pipeline');
}

export async function saveActivity(
  slug: string,
  activityId: string | null,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = activitySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const payload = {
    type: parsed.data.type,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    contact_id: parsed.data.contactId ?? null,
    lead_id: parsed.data.leadId ?? null,
    opportunity_id: parsed.data.opportunityId ?? null,
    assigned_to: parsed.data.assignedTo ?? null,
    scheduled_at: new Date(parsed.data.scheduledAt).toISOString(),
    priority: parsed.data.priority,
    result: parsed.data.result ?? null,
    updated_by: user.id,
  };
  const result = await saveActivityRecord(supabase, organization.id, user.id, activityId, payload);
  const error = databaseMessage(result.error);
  if (error) return { error };
  refresh(slug, 'atividades');
  return { success: activityId ? 'Atividade reagendada.' : 'Atividade criada.' };
}

export async function setActivityStatus(
  slug: string,
  activityId: string,
  status: 'completed' | 'cancelled',
) {
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:write');
  const { data: activity } = await setActivityStatusRecord(
    supabase,
    organization.id,
    user.id,
    activityId,
    status,
  );
  if (activity && status === 'completed') {
    if (activity.lead_id && activity.origin_type !== 'followup')
      await supabase
        .from('crm_followup_enrollments')
        .update({
          status: 'stopped',
          stop_reason: 'Resposta ou interação manual registrada',
          stopped_at: new Date().toISOString(),
        })
        .eq('organization_id', organization.id)
        .eq('lead_id', activity.lead_id)
        .eq('status', 'active');
  }
  refresh(slug, 'atividades');
}

export async function createPipeline(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = pipelineSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:pipeline:manage');
  const { error } = await supabase.from('crm_pipelines').insert({
    organization_id: organization.id,
    name: parsed.data.name,
    created_by: user.id,
    updated_by: user.id,
  });
  if (error) return { error: databaseMessage(error) };
  refresh(slug, 'pipeline');
  return { success: 'Pipeline criado.' };
}

export async function createStage(
  slug: string,
  pipelineId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = stageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { supabase, organization } = await requireOrganization(slug, 'crm:pipeline:manage');
  const { error } = await supabase
    .from('crm_pipeline_stages')
    .insert({ organization_id: organization.id, pipeline_id: pipelineId, ...parsed.data });
  if (error) return { error: databaseMessage(error) };
  refresh(slug, 'pipeline');
  return { success: 'Etapa criada.' };
}

export async function setStageActive(slug: string, stageId: string, active: boolean) {
  const { supabase, organization } = await requireOrganization(slug, 'crm:pipeline:manage');
  await supabase
    .from('crm_pipeline_stages')
    .update({ is_active: active })
    .eq('id', stageId)
    .eq('organization_id', organization.id);
  refresh(slug, 'pipeline');
}

export async function updatePipeline(slug: string, pipelineId: string, formData: FormData) {
  const parsed = pipelineSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization, user } = await requireOrganization(slug, 'crm:pipeline:manage');
  await supabase
    .from('crm_pipelines')
    .update({ name: parsed.data.name, updated_by: user.id })
    .eq('id', pipelineId)
    .eq('organization_id', organization.id);
  refresh(slug, 'pipeline');
}

export async function updateStage(slug: string, stageId: string, formData: FormData) {
  const parsed = stageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { supabase, organization } = await requireOrganization(slug, 'crm:pipeline:manage');
  await supabase
    .from('crm_pipeline_stages')
    .update(parsed.data)
    .eq('id', stageId)
    .eq('organization_id', organization.id);
  refresh(slug, 'pipeline');
}
