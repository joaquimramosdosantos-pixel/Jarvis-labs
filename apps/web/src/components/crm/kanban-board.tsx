'use client';

import { useState, useTransition } from 'react';

import { moveOpportunity } from '@/app/app/[slug]/crm/actions';
import { Select } from '@/components/ui';

type Stage = { id: string; name: string; position: number };
type Opportunity = {
  id: string;
  title: string;
  stage_id: string;
  value: number;
  currency: string;
  probability: number;
};

export function KanbanBoard({
  slug,
  stages,
  opportunities,
  writable,
}: {
  slug: string;
  stages: Stage[];
  opportunities: Opportunity[];
  writable: boolean;
}) {
  const [cards, setCards] = useState(opportunities);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const move = (opportunityId: string, stageId: string) => {
    if (!writable) return;
    const previous = cards;
    setCards((current) =>
      current.map((card) => (card.id === opportunityId ? { ...card, stage_id: stageId } : card)),
    );
    setError('');
    startTransition(async () => {
      try {
        await moveOpportunity(slug, opportunityId, stageId);
      } catch {
        setCards(previous);
        setError('Não foi possível mover a oportunidade.');
      }
    });
  };

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-red-900 bg-red-950/40 p-3 text-sm text-red-200"
        >
          {error}
        </p>
      ) : null}
      <div className="flex snap-x gap-4 overflow-x-auto pb-5" aria-busy={pending}>
        {stages.map((stage) => (
          <section
            key={stage.id}
            className="surface min-w-[280px] flex-1 snap-start p-4 lg:min-w-[300px]"
            onDragOver={(event) => writable && event.preventDefault()}
            onDrop={(event) => move(event.dataTransfer.getData('text/opportunity-id'), stage.id)}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{stage.name}</h2>
              <span className="rounded-full border px-2 py-1 text-xs text-slate-500">
                {cards.filter((card) => card.stage_id === stage.id).length}
              </span>
            </div>
            <div className="mt-4 grid gap-3">
              {cards
                .filter((card) => card.stage_id === stage.id)
                .map((card) => (
                  <article
                    key={card.id}
                    draggable={writable}
                    onDragStart={(event) =>
                      event.dataTransfer.setData('text/opportunity-id', card.id)
                    }
                    className="rounded-xl border bg-slate-950/80 p-4"
                  >
                    <p className="font-medium">{card.title}</p>
                    <p className="mt-2 text-sm text-cyan-200">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: card.currency,
                      }).format(Number(card.value))}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {card.probability}% de probabilidade
                    </p>
                    {writable ? (
                      <label className="mt-4 block text-xs text-slate-500">
                        Mover por menu
                        <Select
                          className="mt-2 min-h-9 py-1"
                          value={card.stage_id}
                          onChange={(event) => move(card.id, event.target.value)}
                        >
                          {stages.map((target) => (
                            <option key={target.id} value={target.id}>
                              {target.name}
                            </option>
                          ))}
                        </Select>
                      </label>
                    ) : null}
                  </article>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
