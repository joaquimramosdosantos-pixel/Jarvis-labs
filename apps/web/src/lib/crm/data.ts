import type { CrmOption } from '@/components/crm/shared';

type SupabaseClient = Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>;

export async function getCrmOptions(supabase: SupabaseClient, organizationId: string) {
  const [companies, contacts, leads, opportunities, memberships, pipelines, stages] =
    await Promise.all([
      supabase
        .from('crm_companies')
        .select('id, legal_name')
        .eq('organization_id', organizationId)
        .eq('status', 'active')
        .order('legal_name'),
      supabase
        .from('crm_contacts')
        .select('id, full_name')
        .eq('organization_id', organizationId)
        .is('archived_at', null)
        .order('full_name'),
      supabase
        .from('crm_leads')
        .select('id, name')
        .eq('organization_id', organizationId)
        .not('status', 'in', '(lost,converted)')
        .order('name'),
      supabase
        .from('crm_opportunities')
        .select('id, title')
        .eq('organization_id', organizationId)
        .eq('status', 'open')
        .order('title'),
      supabase
        .from('organization_members')
        .select('user_id, profiles(full_name, email)')
        .eq('organization_id', organizationId)
        .eq('status', 'active'),
      supabase
        .from('crm_pipelines')
        .select('id, name')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name'),
      supabase
        .from('crm_pipeline_stages')
        .select('id, name, pipeline_id, position')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('position'),
    ]);

  const options = <T extends { id: string }>(
    rows: T[] | null,
    label: (row: T) => string,
  ): CrmOption[] => (rows ?? []).map((row) => ({ id: row.id, label: label(row) }));

  return {
    companies: options(companies.data, (row) => row.legal_name),
    contacts: options(contacts.data, (row) => row.full_name),
    leads: options(leads.data, (row) => row.name),
    opportunities: options(opportunities.data, (row) => row.title),
    members: (memberships.data ?? []).map((membership) => {
      const profile = membership.profiles as unknown as {
        full_name: string | null;
        email?: string | null;
      } | null;
      return { id: membership.user_id, label: profile?.full_name || profile?.email || 'Membro' };
    }),
    pipelines: options(pipelines.data, (row) => row.name),
    stages: (stages.data ?? []).map((stage) => ({
      id: stage.id,
      label: stage.name,
      pipelineId: stage.pipeline_id,
      position: stage.position,
    })),
  };
}

export async function getCrmHistory(
  supabase: SupabaseClient,
  organizationId: string,
  entityType: string,
  entityId?: string,
) {
  if (!entityId) return [];
  const { data } = await supabase
    .from('crm_history')
    .select('id, event_type, metadata, created_at')
    .eq('organization_id', organizationId)
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: false })
    .limit(25);
  return data ?? [];
}
