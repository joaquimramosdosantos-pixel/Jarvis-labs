import { EmptyState } from '@/components/crm/shared';

export type HistoryItem = { id: string; event_type: string; created_at: string; metadata: unknown };

export function HistoryTimeline({ items }: { items: HistoryItem[] }) {
  if (!items.length)
    return (
      <EmptyState
        title="Sem histórico comercial"
        description="As alterações desta entidade aparecerão aqui de forma imutável."
      />
    );
  return (
    <ol className="grid gap-3">
      {items.map((item) => (
        <li key={item.id} className="border-l-2 border-cyan-900 py-1 pl-4">
          <p className="text-sm text-slate-300">{item.event_type.replaceAll('_', ' ')}</p>
          <time className="text-xs text-slate-600">
            {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
              new Date(item.created_at),
            )}
          </time>
        </li>
      ))}
    </ol>
  );
}
