export type Risk = 'low' | 'medium' | 'high' | 'financial';
export type Decision = 'allow' | 'deny' | 'needs_human_approval';

export interface GovernedAction {
  organizationId: string;
  agentId: string;
  action: string;
  risk: Risk;
  estimatedCostCents: number;
  dailyCostLimitCents: number;
  spentTodayCents: number;
  hasConsent: boolean;
  policyEnabled: boolean;
  permissionGranted: boolean;
  killSwitchOn: boolean;
  requestedBy: string;
  approvedBy?: string;
}

export function decideGovernedAction(input: GovernedAction): Decision {
  if (!input.organizationId || !input.agentId || !input.action) return 'deny';
  if (input.killSwitchOn || !input.policyEnabled || !input.permissionGranted) return 'deny';
  if (!input.hasConsent) return 'deny';
  if (input.estimatedCostCents < 0 || input.dailyCostLimitCents < 0) return 'deny';
  if (input.spentTodayCents + input.estimatedCostCents > input.dailyCostLimitCents) return 'deny';
  if (input.risk === 'financial' || input.risk === 'high') {
    if (!input.approvedBy || input.approvedBy === input.requestedBy) {
      return 'needs_human_approval';
    }
  }
  return 'allow';
}

export interface DemoLead {
  organizationId: string;
  leadId: string;
  consent: boolean;
  score: number;
}

export interface DemoResult {
  organizationId: string;
  leadId: string;
  qualified: boolean;
  decision: Decision;
  followUp: 'simulated' | 'blocked';
  costCents: number;
  converted: boolean;
}

export function runDemoFlow(
  lead: DemoLead,
  approval: { requestedBy: string; approvedBy?: string },
): DemoResult {
  const qualified = lead.consent && lead.score >= 60;
  const decision = decideGovernedAction({
    organizationId: lead.organizationId,
    agentId: 'follow-up-agent',
    action: 'whatsapp_follow_up_simulated',
    risk: 'high',
    estimatedCostCents: 5,
    dailyCostLimitCents: 500,
    spentTodayCents: 0,
    hasConsent: lead.consent,
    policyEnabled: true,
    permissionGranted: qualified,
    killSwitchOn: false,
    requestedBy: approval.requestedBy,
    approvedBy: approval.approvedBy,
  });
  const followUp = decision === 'allow' ? 'simulated' : 'blocked';
  return {
    organizationId: lead.organizationId,
    leadId: lead.leadId,
    qualified,
    decision,
    followUp,
    costCents: followUp === 'simulated' ? 5 : 0,
    converted: followUp === 'simulated' && lead.score >= 80,
  };
}

export function assertTenantIsolation(results: DemoResult[], organizationId: string) {
  if (results.some((result) => result.organizationId !== organizationId)) {
    throw new Error('Cruzamento entre empresas detectado.');
  }
}

export interface DemoDashboardLead extends DemoResult {
  name: string;
  company: string;
  segment: string;
  source: string;
  need: string;
  expectedValueCents: number;
  score: number;
  consent: boolean;
  agentId: string;
  evidence: string[];
}

export interface GovernanceEvidence {
  label: string;
  status: 'passed' | 'blocked' | 'pending';
  detail: string;
}

export interface DemoDashboard {
  organizationId: string;
  leads: DemoDashboardLead[];
  qualifiedLeads: number;
  simulatedFollowUps: number;
  convertedLeads: number;
  conversionRate: number;
  totalCostCents: number;
  costByAgent: Record<string, number>;
  pendingApprovals: number;
  blockedLeads: number;
  expectedPipelineCents: number;
  simulatedRevenueCents: number;
  costPerQualifiedLeadCents: number;
  costPerConversionCents: number;
  evidence: GovernanceEvidence[];
}

const syntheticLeads = [
  {
    leadId: 'demo-lead-ana',
    name: 'Ana Demonstração',
    company: 'Clínica Horizonte (fictícia)',
    segment: 'Saúde e estética',
    source: 'Formulário do site com consentimento',
    need: 'Responder pedidos de avaliação fora do horário comercial',
    expectedValueCents: 180000,
    consent: true,
    score: 92,
  },
  {
    leadId: 'demo-lead-bruno',
    name: 'Bruno Demonstração',
    company: 'Oficina Vetor (fictícia)',
    segment: 'Serviços automotivos',
    source: 'QR Code no balcão com consentimento',
    need: 'Confirmar revisões e recuperar orçamentos parados',
    expectedValueCents: 95000,
    consent: true,
    score: 74,
  },
  {
    leadId: 'demo-lead-carla',
    name: 'Carla Demonstração',
    company: 'Loja Prisma (fictícia)',
    segment: 'Varejo local',
    source: 'Lista importada sem prova de consentimento',
    need: 'Campanha promocional',
    expectedValueCents: 120000,
    consent: false,
    score: 88,
  },
  {
    leadId: 'demo-lead-diego',
    name: 'Diego Demonstração',
    company: 'Imobiliária Farol (fictícia)',
    segment: 'Imobiliário',
    source: 'Anúncio com consentimento',
    need: 'Qualificar interessados antes da visita',
    expectedValueCents: 240000,
    consent: true,
    score: 45,
  },
] as const;

function leadEvidence(lead: (typeof syntheticLeads)[number], result: DemoResult): string[] {
  const evidence = [
    lead.consent ? 'Consentimento sintético registrado' : 'Sem consentimento: contato bloqueado',
    result.qualified ? 'Score e consentimento qualificaram o lead' : 'Lead não qualificado',
  ];
  if (result.decision === 'needs_human_approval')
    evidence.push('Aguardando aprovador humano diferente');
  if (result.decision === 'allow') evidence.push('Política, permissão, limite e risco aprovados');
  if (result.decision === 'deny') evidence.push('Governança negou a ação externa');
  evidence.push(
    result.followUp === 'simulated'
      ? 'Follow-up apenas simulado, sem envio real'
      : 'Nenhum follow-up executado',
  );
  return evidence;
}

export function buildGovernedDemoDashboard(
  organizationId: string,
  approval: { requestedBy: string; approvedBy?: string },
): DemoDashboard {
  if (!organizationId) throw new Error('Organização da demonstração é obrigatória.');

  const leads = syntheticLeads.map((lead) => {
    const result = runDemoFlow({ organizationId, ...lead }, approval);
    return {
      ...result,
      name: lead.name,
      company: lead.company,
      segment: lead.segment,
      source: lead.source,
      need: lead.need,
      expectedValueCents: lead.expectedValueCents,
      score: lead.score,
      consent: lead.consent,
      agentId: 'follow-up-agent',
      evidence: leadEvidence(lead, result),
    };
  });
  assertTenantIsolation(leads, organizationId);

  const convertedLeads = leads.filter((lead) => lead.converted).length;
  const costByAgent = leads.reduce<Record<string, number>>((totals, lead) => {
    totals[lead.agentId] = (totals[lead.agentId] ?? 0) + lead.costCents;
    return totals;
  }, {});

  const qualifiedLeads = leads.filter((lead) => lead.qualified).length;
  const totalCostCents = leads.reduce((total, lead) => total + lead.costCents, 0);
  const pendingApprovals = leads.filter((lead) => lead.decision === 'needs_human_approval').length;
  const blockedLeads = leads.filter((lead) => lead.decision === 'deny').length;

  return {
    organizationId,
    leads,
    qualifiedLeads,
    simulatedFollowUps: leads.filter((lead) => lead.followUp === 'simulated').length,
    convertedLeads,
    conversionRate: leads.length ? (convertedLeads / leads.length) * 100 : 0,
    totalCostCents,
    costByAgent,
    pendingApprovals,
    blockedLeads,
    expectedPipelineCents: leads
      .filter((lead) => lead.qualified)
      .reduce((total, lead) => total + lead.expectedValueCents, 0),
    simulatedRevenueCents: leads
      .filter((lead) => lead.converted)
      .reduce((total, lead) => total + lead.expectedValueCents, 0),
    costPerQualifiedLeadCents: qualifiedLeads ? totalCostCents / qualifiedLeads : 0,
    costPerConversionCents: convertedLeads ? totalCostCents / convertedLeads : 0,
    evidence: [
      {
        label: 'Isolamento por empresa',
        status: 'passed',
        detail: 'Todos os registros sintéticos carregam o organization_id autenticado.',
      },
      {
        label: 'Consentimento',
        status: blockedLeads ? 'blocked' : 'passed',
        detail: 'Lead sem prova de consentimento não recebe follow-up.',
      },
      {
        label: 'Aprovação humana',
        status: pendingApprovals ? 'pending' : 'passed',
        detail: pendingApprovals
          ? `${pendingApprovals} ações aguardam aprovador diferente do solicitante.`
          : 'Ações de risco alto foram aprovadas por pessoa diferente na simulação.',
      },
      {
        label: 'Custo e limite',
        status: 'passed',
        detail: 'Custo simulado registrado por agente e limitado pelo teto diário.',
      },
      {
        label: 'Envio externo',
        status: 'blocked',
        detail: 'WhatsApp real permanece desligado até staging e consentimento real.',
      },
    ],
  };
}
