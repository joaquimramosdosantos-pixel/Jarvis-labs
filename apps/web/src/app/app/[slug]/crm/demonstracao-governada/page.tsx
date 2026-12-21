import Link from 'next/link';

import { CrmHeader } from '@/components/crm/shared';
import { requireOrganization } from '@/lib/auth/authorization';
import { buildGovernedDemoDashboard } from '@/lib/governance/demo-flow';
import { runCoordinatedGrowthDemo } from '@/lib/growth/orchestrator';

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="surface p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-4 font-[var(--font-display)] text-3xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-slate-600">{note}</p>
    </article>
  );
}

const decisionLabels = {
  allow: 'Permitido pela governança',
  deny: 'Bloqueado pela governança',
  needs_human_approval: 'Aguardando aprovação humana',
} as const;

export default async function GovernedDemoPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ aprovacao?: string }>;
}) {
  const { slug } = await params;
  const { aprovacao } = await searchParams;
  const { organization, user } = await requireOrganization(slug, 'crm:read');
  const approved = aprovacao === 'humana';
  const dashboard = buildGovernedDemoDashboard(organization.id, {
    requestedBy: 'follow-up-agent',
    approvedBy: approved ? user.id : undefined,
  });
  const growth = runCoordinatedGrowthDemo(organization.id, {
    requestedBy: 'growth-orchestrator',
    approvedBy: approved ? user.id : undefined,
  });
  const currency = (cents: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

  return (
    <div>
      <CrmHeader
        eyebrow="Jarvis Core · Demonstração governada"
        title="Fluxo comercial demonstrável"
        description={`Dados sintéticos de ${organization.name}. Nenhuma mensagem real é enviada e nenhum custo real é gerado.`}
        action={
          <Link
            href={`/app/${slug}/crm`}
            className="focus-ring rounded-xl border px-4 py-3 text-sm text-slate-300"
          >
            Voltar ao CRM
          </Link>
        }
      />

      <section
        className="mt-7 rounded-2xl border border-amber-900/60 bg-amber-950/30 p-5"
        aria-label="Aviso de demonstração"
      >
        <h2 className="font-semibold text-amber-100">Modo demonstração</h2>
        <p className="mt-2 text-sm text-amber-200/80">
          Lead, qualificação, aprovação, follow-up, custo e conversão são simulados nesta tela. O
          WhatsApp oficial só pode entrar depois de staging, consentimento comprovado, modelo
          aprovado e aprovação humana registrada.
        </p>
      </section>

      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Leads qualificados"
          value={String(dashboard.qualifiedLeads)}
          note="Consentimento e score mínimo"
        />
        <Metric
          label="Follow-ups simulados"
          value={String(dashboard.simulatedFollowUps)}
          note="Nenhum envio real"
        />
        <Metric
          label="Conversão demonstrada"
          value={`${dashboard.conversionRate.toFixed(1)}%`}
          note={`${dashboard.convertedLeads} conversão sintética`}
        />
        <Metric
          label="Custo por agente"
          value={currency(dashboard.costByAgent['follow-up-agent'] ?? 0)}
          note="Follow-up Agent, valor simulado"
        />
        <Metric
          label="Pipeline qualificado"
          value={currency(dashboard.expectedPipelineCents)}
          note="Valor esperado sintético, não é receita real"
        />
        <Metric
          label="Receita simulada"
          value={currency(dashboard.simulatedRevenueCents)}
          note="Somente cenário de demonstração"
        />
        <Metric
          label="Custo por lead qualificado"
          value={currency(dashboard.costPerQualifiedLeadCents)}
          note="Custo simulado dividido pelos qualificados"
        />
        <Metric
          label="Bloqueios de governança"
          value={String(dashboard.blockedLeads)}
          note="Sem consentimento ou sem qualificação"
        />
      </section>

      <section className="surface mt-8 p-6" aria-label="Roteiro de demonstração de cinco minutos">
        <h2 className="font-[var(--font-display)] text-xl font-semibold">
          Roteiro de demonstração · 5 minutos
        </h2>
        <ol className="mt-5 grid gap-4 text-sm text-slate-400 md:grid-cols-5">
          <li>
            <strong className="text-slate-200">0:00 Problema.</strong> Leads chegam fora do horário
            e esfriam sem resposta.
          </li>
          <li>
            <strong className="text-slate-200">1:00 Entrada.</strong> Só leads com consentimento e
            origem registrada avançam.
          </li>
          <li>
            <strong className="text-slate-200">2:00 Governança.</strong> Política, permissão,
            limite, risco e kill switch decidem.
          </li>
          <li>
            <strong className="text-slate-200">3:00 Aprovação.</strong> Pessoa diferente aprova ação
            de risco alto.
          </li>
          <li>
            <strong className="text-slate-200">4:00 Resultado.</strong> Custo, conversão e bloqueios
            ficam auditáveis.
          </li>
        </ol>
      </section>

      <section className="surface mt-8 p-6" aria-label="Evidências de governança">
        <h2 className="font-[var(--font-display)] text-xl font-semibold">
          Evidências da governança
        </h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {dashboard.evidence.map((item) => (
            <article key={item.label} className="rounded-xl border border-slate-800 p-4">
              <p className="text-sm font-semibold text-slate-200">{item.label}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-cyan-300">
                {item.status === 'passed'
                  ? 'Aprovado na simulação'
                  : item.status === 'pending'
                    ? 'Pendente'
                    : 'Bloqueado por segurança'}
              </p>
              <p className="mt-2 text-sm text-slate-500">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="surface mt-8 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-semibold">Aprovação humana</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-500">
              O agente solicita. Uma pessoa diferente precisa aprovar ações de risco alto. Nesta
              demonstração, o botão apenas recalcula o cenário e não grava aprovação no banco.
            </p>
          </div>
          {approved ? (
            <Link
              href={`/app/${slug}/crm/demonstracao-governada`}
              className="focus-ring rounded-xl border px-4 py-3 text-center text-sm text-slate-300"
            >
              Voltar ao estado pendente
            </Link>
          ) : (
            <Link
              href={`/app/${slug}/crm/demonstracao-governada?aprovacao=humana`}
              className="focus-ring rounded-xl bg-cyan-300 px-4 py-3 text-center text-sm font-semibold text-slate-950"
            >
              Simular aprovação humana
            </Link>
          )}
        </div>
        <p className="mt-4 text-sm text-slate-400" role="status">
          {dashboard.pendingApprovals
            ? `${dashboard.pendingApprovals} ações aguardando aprovação.`
            : 'Nenhuma ação pendente neste cenário.'}
        </p>
      </section>

      <section className="surface mt-8 p-6" aria-label="Operação coordenada do Growth Engine">
        <h2 className="font-[var(--font-display)] text-xl font-semibold">
          Growth Engine coordenado
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Lead Qualifier, Sales, Follow-up e Analytics rodam em fila sintética com estado, logs,
          idempotência e custo por empresa. WhatsApp e tráfego continuam simulados; nenhuma campanha
          é criada ou pausada.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric
            label="Tarefas concluídas"
            value={String(growth.completedTasks)}
            note="Quatro agentes prioritários"
          />
          <Metric
            label="Bloqueadas"
            value={String(growth.blockedTasks)}
            note="Lead sem consentimento"
          />
          <Metric
            label="Aguardando aprovação"
            value={String(growth.pendingApprovals)}
            note="Risco alto exige outra pessoa"
          />
          <Metric
            label="Custo coordenado"
            value={currency(growth.totalCostCents)}
            note="Simulado e auditável"
          />
        </div>
        <ul className="mt-5 grid gap-3 text-sm text-slate-400 md:grid-cols-2">
          {growth.tasks.map((task) => (
            <li key={task.id} className="rounded-xl border border-slate-800 p-4">
              <strong className="text-slate-200">{task.agentId}</strong> · {task.action}
              <span className="block text-xs text-slate-500">
                Estado: {task.status} · custo{' '}
                {currency(task.status === 'completed' ? task.estimatedCostCents : 0)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="surface mt-8 p-6">
        <h2 className="font-[var(--font-display)] text-xl font-semibold">Leads sintéticos</h2>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="pb-3">Lead e empresa fictícia</th>
                <th className="pb-3">Origem e necessidade</th>
                <th className="pb-3">Consentimento</th>
                <th className="pb-3">Score</th>
                <th className="pb-3">Decisão</th>
                <th className="pb-3">Follow-up</th>
                <th className="pb-3">Custo</th>
                <th className="pb-3">Conversão</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {dashboard.leads.map((lead) => (
                <tr key={lead.leadId}>
                  <td className="py-3 text-slate-200">
                    {lead.name}
                    <span className="block text-xs text-slate-500">
                      {lead.company} · {lead.segment}
                    </span>
                  </td>
                  <td className="py-3 text-slate-400">
                    {lead.source}
                    <span className="block text-xs text-slate-500">{lead.need}</span>
                    <span className="block text-xs text-slate-600">
                      {lead.evidence.join(' · ')}
                    </span>
                  </td>
                  <td className="py-3 text-slate-400">{lead.consent ? 'Sim' : 'Não'}</td>
                  <td className="py-3 text-slate-400">{lead.score}</td>
                  <td className="py-3 text-slate-400">{decisionLabels[lead.decision]}</td>
                  <td className="py-3 text-slate-400">
                    {lead.followUp === 'simulated' ? 'Simulado' : 'Bloqueado'}
                  </td>
                  <td className="py-3 text-slate-400">{currency(lead.costCents)}</td>
                  <td className="py-3 text-slate-400">{lead.converted ? 'Sim' : 'Não'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface mt-8 p-6" aria-label="Próximos passos de validação">
        <h2 className="font-[var(--font-display)] text-xl font-semibold">Do demo ao piloto</h2>
        <div className="mt-4 grid gap-4 text-sm text-slate-400 md:grid-cols-3">
          <p>
            <strong className="text-slate-200">1. Staging.</strong> Migrations, RLS A/B,
            idempotência e kill switch com evidência.
          </p>
          <p>
            <strong className="text-slate-200">2. Três pilotos.</strong> Empresas convidadas,
            consentimento real e nenhum disparo frio.
          </p>
          <p>
            <strong className="text-slate-200">3. Medição.</strong> Tempo de resposta, qualificação,
            custo, conversão e opt-out.
          </p>
        </div>
      </section>
    </div>
  );
}
