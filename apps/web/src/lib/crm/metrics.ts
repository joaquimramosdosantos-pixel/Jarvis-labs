import type { CrmMetricFilters, CrmMetricsInput } from './types';

function inPeriod(date: string, from?: Date, to?: Date) {
  const value = new Date(date);
  return (!from || value >= from) && (!to || value <= to);
}

export function calculateCrmMetrics(input: CrmMetricsInput, filters: CrmMetricFilters = {}) {
  const now = filters.now ?? new Date();
  const leads = input.leads.filter(
    (lead) =>
      inPeriod(lead.created_at, filters.from, filters.to) &&
      (!filters.assignedTo || lead.assigned_to === filters.assignedTo) &&
      (!filters.source || lead.source === filters.source),
  );
  const opportunities = input.opportunities.filter(
    (opportunity) =>
      inPeriod(opportunity.created_at, filters.from, filters.to) &&
      (!filters.pipelineId || opportunity.pipeline_id === filters.pipelineId) &&
      (!filters.assignedTo || opportunity.assigned_to === filters.assignedTo),
  );
  const activities = input.activities.filter(
    (activity) => !filters.assignedTo || activity.assigned_to === filters.assignedTo,
  );
  const open = opportunities.filter((opportunity) => opportunity.status === 'open');
  const won = opportunities.filter((opportunity) => opportunity.status === 'won');
  const closed = opportunities.filter((opportunity) =>
    ['won', 'lost'].includes(opportunity.status),
  );

  return {
    totalLeads: leads.length,
    newLeads: leads.filter((lead) => lead.status === 'new').length,
    qualifiedLeads: leads.filter((lead) => lead.status === 'qualified').length,
    openOpportunities: open.length,
    pipelineValue: open.reduce((sum, opportunity) => sum + Number(opportunity.value), 0),
    weightedValue: open.reduce(
      (sum, opportunity) => sum + Number(opportunity.value) * (opportunity.probability / 100),
      0,
    ),
    wonOpportunities: won.length,
    conversionRate: closed.length ? (won.length / closed.length) * 100 : 0,
    pendingActivities: activities.filter((activity) => activity.status === 'pending').length,
    overdueActivities: activities.filter(
      (activity) =>
        activity.status === 'overdue' ||
        (activity.status === 'pending' && new Date(activity.scheduled_at) < now),
    ).length,
    upcomingActivities: activities
      .filter((activity) => activity.status === 'pending' && new Date(activity.scheduled_at) >= now)
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
      .slice(0, 5),
  };
}
