import Link from 'next/link';

import { setStageActive, updatePipeline, updateStage } from '@/app/app/[slug]/crm/actions';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { PipelineForm, StageForm } from '@/components/crm/forms';
import { CrmHeader, EmptyState } from '@/components/crm/shared';
import { KanbanBoard } from '@/components/crm/kanban-board';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

export default async function PipelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pipelineId?: string }>;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const { data: pipelines } = await supabase
    .from('crm_pipelines')
    .select('id, name, is_default, is_active')
    .eq('organization_id', organization.id)
    .order('created_at');
  const selected =
    pipelines?.find((item) => item.id === search.pipelineId) ??
    pipelines?.find((item) => item.is_default) ??
    pipelines?.[0];
  const [{ data: stages }, { data: opportunities }] = selected
    ? await Promise.all([
        supabase
          .from('crm_pipeline_stages')
          .select('id, name, position, probability, is_active')
          .eq('organization_id', organization.id)
          .eq('pipeline_id', selected.id)
          .order('position'),
        supabase
          .from('crm_opportunities')
          .select('id, title, stage_id, value, currency, probability')
          .eq('organization_id', organization.id)
          .eq('pipeline_id', selected.id)
          .eq('status', 'open')
          .order('updated_at', { ascending: false }),
      ])
    : [{ data: [] }, { data: [] }];
  const writable = can(role, 'crm:write');
  const manages = can(role, 'crm:pipeline:manage');
  const activeStages = (stages ?? []).filter((stage) => stage.is_active);
  return (
    <div>
      <CrmHeader
        eyebrow="CRM · Fluxo comercial"
        title="Pipeline"
        description="Mova oportunidades entre etapas por arrastar e soltar ou pelo menu acessível."
        action={
          <Link
            href={`/app/${slug}/crm/oportunidades`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Ver oportunidades
          </Link>
        }
      />
      <nav className="mt-7 flex flex-wrap gap-2" aria-label="Pipelines">
        {pipelines?.map((item) => (
          <Link
            key={item.id}
            href={`?pipelineId=${item.id}`}
            className={`rounded-xl border px-4 py-2 text-sm ${selected?.id === item.id ? 'border-cyan-400 text-cyan-200' : 'text-slate-400'}`}
          >
            {item.name}
            {item.is_default ? ' · padrão' : ''}
          </Link>
        ))}
      </nav>
      {selected ? (
        <section className="mt-7">
          <KanbanBoard
            slug={slug}
            stages={activeStages}
            opportunities={(opportunities ?? []).map((item) => ({
              ...item,
              value: Number(item.value),
            }))}
            writable={writable}
          />
        </section>
      ) : (
        <div className="mt-7">
          <EmptyState
            title="Nenhum pipeline disponível"
            description="Um gerente pode criar o primeiro pipeline comercial."
          />
        </div>
      )}
      {manages ? (
        <section className="surface mt-8 grid gap-7 p-6 xl:grid-cols-2">
          <div>
            <h2 className="mb-4 font-[var(--font-display)] text-xl font-semibold">Pipelines</h2>
            <PipelineForm slug={slug} />
            {selected ? (
              <form
                action={updatePipeline.bind(null, slug, selected.id)}
                className="mt-5 flex gap-2"
              >
                <input
                  name="name"
                  defaultValue={selected.name}
                  required
                  className="min-w-0 flex-1 rounded-xl border bg-transparent px-3"
                />
                <button className="rounded-xl border px-3 text-sm">Renomear</button>
              </form>
            ) : null}
          </div>
          {selected ? (
            <div>
              <h2 className="mb-4 font-[var(--font-display)] text-xl font-semibold">
                Etapas de {selected.name}
              </h2>
              <StageForm slug={slug} pipelineId={selected.id} />
              <ul className="mt-5 grid gap-2">
                {stages?.map((stage) => (
                  <li key={stage.id} className="rounded-lg border p-3 text-sm">
                    <form
                      action={updateStage.bind(null, slug, stage.id)}
                      className="grid gap-2 sm:grid-cols-[1fr_70px_80px_auto]"
                    >
                      <input
                        name="name"
                        defaultValue={stage.name}
                        required
                        className="min-w-0 rounded-lg border bg-transparent px-2"
                        aria-label="Nome da etapa"
                      />
                      <input
                        name="position"
                        type="number"
                        min="1"
                        max="100"
                        defaultValue={stage.position}
                        className="rounded-lg border bg-transparent px-2"
                        aria-label="Ordem"
                      />
                      <input
                        name="probability"
                        type="number"
                        min="0"
                        max="100"
                        defaultValue={stage.probability}
                        className="rounded-lg border bg-transparent px-2"
                        aria-label="Probabilidade"
                      />
                      <button className="rounded-lg border px-2">Salvar</button>
                    </form>
                    <form
                      action={setStageActive.bind(null, slug, stage.id, !stage.is_active)}
                      className="mt-2 text-right"
                    >
                      <ConfirmSubmit
                        message={`${stage.is_active ? 'Desativar' : 'Ativar'} esta etapa?`}
                      >
                        {stage.is_active ? 'Desativar' : 'Ativar'}
                      </ConfirmSubmit>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
