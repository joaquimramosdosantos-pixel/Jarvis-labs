export type SlaSettings = {
  firstContactMinutes: number;
  followupHours: number;
  staleOpportunityDays: number;
  overdueActivityLimit: number;
};
export type SlaViolation = {
  type: 'first_contact_sla' | 'followup_sla' | 'stale_opportunity' | 'overdue_activity_limit';
  entityType: 'lead' | 'opportunity' | 'organization';
  entityId: string;
};

export function detectSlaViolations(
  input: {
    leads: { id: string; status: string; createdAt: string; lastContactAt?: string | null }[];
    opportunities: { id: string; status: string; updatedAt: string }[];
    activities: { id: string; status: string; scheduledAt: string }[];
  },
  settings: SlaSettings,
  now = new Date(),
) {
  const minutes = (date: string) => (now.getTime() - new Date(date).getTime()) / 60000;
  const violations: SlaViolation[] = [];
  for (const lead of input.leads) {
    if (
      lead.status === 'new' &&
      !lead.lastContactAt &&
      minutes(lead.createdAt) > settings.firstContactMinutes
    )
      violations.push({ type: 'first_contact_sla', entityType: 'lead', entityId: lead.id });
    if (
      !['converted', 'lost'].includes(lead.status) &&
      lead.lastContactAt &&
      minutes(lead.lastContactAt) > settings.followupHours * 60
    )
      violations.push({ type: 'followup_sla', entityType: 'lead', entityId: lead.id });
  }
  violations.push(
    ...input.opportunities
      .filter(
        (item) =>
          item.status === 'open' && minutes(item.updatedAt) > settings.staleOpportunityDays * 1440,
      )
      .map((item) => ({
        type: 'stale_opportunity' as const,
        entityType: 'opportunity' as const,
        entityId: item.id,
      })),
  );
  const overdue = input.activities.filter(
    (item) => item.status === 'pending' && new Date(item.scheduledAt) < now,
  );
  if (overdue.length > settings.overdueActivityLimit)
    violations.push({ type: 'overdue_activity_limit', entityType: 'organization', entityId: '' });
  return violations;
}
