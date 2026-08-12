export type WorkItem = {
  id: string;
  type:
    | 'overdue_activity'
    | 'hot_lead'
    | 'first_contact'
    | 'followup_today'
    | 'stale_opportunity'
    | 'closing_soon';
  title: string;
  assignedTo?: string | null;
  pipelineId?: string | null;
  dueAt?: string | null;
  priority: number;
  href: string;
};

export function prioritizeWorkQueue(items: WorkItem[]) {
  return [...items].sort(
    (a, b) => b.priority - a.priority || String(a.dueAt ?? '').localeCompare(String(b.dueAt ?? '')),
  );
}

export function suggestNextBestAction(input: {
  entity: 'lead' | 'opportunity';
  status: string;
  temperature?: string;
  hasActivity: boolean;
  stageName?: string;
  daysStale?: number;
}) {
  if (input.entity === 'lead' && input.status === 'new' && !input.hasActivity)
    return 'Criar atividade de primeiro contato';
  if (input.entity === 'lead' && input.temperature === 'hot' && !input.hasActivity)
    return 'Priorizar follow-up';
  if (
    input.entity === 'opportunity' &&
    input.stageName?.toLocaleLowerCase().includes('proposta') &&
    (input.daysStale ?? 0) >= 3
  )
    return 'Criar follow-up da proposta';
  if (input.entity === 'opportunity' && (input.daysStale ?? 0) >= 7)
    return 'Revisar risco de oportunidade parada';
  return 'Revisar contexto comercial';
}
