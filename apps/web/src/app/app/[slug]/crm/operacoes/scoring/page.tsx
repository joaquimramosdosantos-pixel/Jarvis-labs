import { ScoringForm } from '@/components/crm/operation-forms';
import { CrmHeader, EmptyState, RecordCard } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { can } from '@/lib/auth/permissions';

export default async function ScoringPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, organization, role } = await requireOrganization(slug, 'crm:read');
  const [{ data: settings }, { data: scores }] = await Promise.all([
    supabase
      .from('crm_scoring_settings')
      .select('weights,source_scores,updated_at')
      .eq('organization_id', organization.id)
      .single(),
    supabase
      .from('crm_lead_scores')
      .select('id,score,factors,calculated_at,crm_leads(name,temperature)')
      .eq('organization_id', organization.id)
      .order('score', { ascending: false })
      .limit(100),
  ]);
  return (
    <div>
      <CrmHeader
        eyebrow="Motor comercial"
        title="Lead Scoring"
        description="Score determinístico de 0 a 100, reproduzível e sem APIs externas."
      />
      <section className="mt-7 grid gap-7 xl:grid-cols-[1.1fr_.9fr]">
        <article className="surface p-6">
          <h2 className="mb-5 text-xl font-semibold">Fatores configuráveis</h2>
          {settings && can(role, 'crm:automation:manage') ? (
            <ScoringForm
              slug={slug}
              settings={
                settings as unknown as {
                  weights: Record<string, number>;
                  source_scores: Record<string, number>;
                }
              }
            />
          ) : (
            <p className="text-sm text-slate-500">Somente gerentes podem alterar os pesos.</p>
          )}
        </article>
        <article className="surface p-6">
          <h2 className="mb-5 text-xl font-semibold">Ranking atual</h2>
          <div className="grid gap-3">
            {scores?.length ? (
              scores.map((item) => {
                const lead = item.crm_leads as unknown as {
                  name: string;
                  temperature: string;
                } | null;
                return (
                  <RecordCard
                    key={item.id}
                    title={lead?.name ?? 'Lead'}
                    subtitle={`${lead?.temperature ?? ''} · ${item.score} pontos`}
                    meta={`Calculado em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.calculated_at))}`}
                  />
                );
              })
            ) : (
              <EmptyState
                title="Nenhum score calculado"
                description="Atualize as operações para calcular os leads."
              />
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
