type SupabaseClient = Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>;

export function saveLeadRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorId: string,
  leadId: string | null,
  payload: Record<string, unknown>,
) {
  const data = { ...payload, updated_by: actorId };
  return leadId
    ? supabase
        .from('crm_leads')
        .update(data)
        .eq('id', leadId)
        .eq('organization_id', organizationId)
        .select('*')
        .single()
    : supabase
        .from('crm_leads')
        .insert({ ...data, organization_id: organizationId, created_by: actorId })
        .select('*')
        .single();
}

export function saveOpportunityRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorId: string,
  opportunityId: string | null,
  payload: Record<string, unknown>,
) {
  const data = { ...payload, updated_by: actorId };
  return opportunityId
    ? supabase
        .from('crm_opportunities')
        .update(data)
        .eq('id', opportunityId)
        .eq('organization_id', organizationId)
        .select('*')
        .single()
    : supabase
        .from('crm_opportunities')
        .insert({ ...data, organization_id: organizationId, created_by: actorId })
        .select('*')
        .single();
}

export function saveActivityRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorId: string,
  activityId: string | null,
  payload: Record<string, unknown>,
) {
  const data = { ...payload, updated_by: actorId };
  return activityId
    ? supabase
        .from('crm_activities')
        .update(data)
        .eq('id', activityId)
        .eq('organization_id', organizationId)
        .select('*')
        .single()
    : supabase
        .from('crm_activities')
        .insert({ ...data, organization_id: organizationId, created_by: actorId })
        .select('*')
        .single();
}

export function setActivityStatusRecord(
  supabase: SupabaseClient,
  organizationId: string,
  actorId: string,
  activityId: string,
  status: 'completed' | 'cancelled',
) {
  return supabase
    .from('crm_activities')
    .update({
      status,
      completed_at: status === 'completed' ? new Date().toISOString() : null,
      updated_by: actorId,
    })
    .eq('id', activityId)
    .eq('organization_id', organizationId)
    .select('*')
    .single();
}
