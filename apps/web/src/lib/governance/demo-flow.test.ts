import { describe, expect, it } from 'vitest';

import { assertTenantIsolation, decideGovernedAction, runDemoFlow } from './demo-flow';

describe('governance demo flow', () => {
  it('blocks without consent', () => {
    const result = runDemoFlow(
      { organizationId: 'org-a', leadId: 'lead-1', consent: false, score: 90 },
      { requestedBy: 'agent', approvedBy: 'human' },
    );
    expect(result.followUp).toBe('blocked');
    expect(result.costCents).toBe(0);
  });

  it('requires a different human approver for high risk', () => {
    const result = runDemoFlow(
      { organizationId: 'org-a', leadId: 'lead-1', consent: true, score: 90 },
      { requestedBy: 'same', approvedBy: 'same' },
    );
    expect(result.decision).toBe('needs_human_approval');
  });

  it('simulates follow-up, records cost and conversion', () => {
    const result = runDemoFlow(
      { organizationId: 'org-a', leadId: 'lead-1', consent: true, score: 90 },
      { requestedBy: 'agent', approvedBy: 'human' },
    );
    expect(result).toMatchObject({ followUp: 'simulated', costCents: 5, converted: true });
  });

  it('denies cost above daily limit and kill switch', () => {
    const base = {
      organizationId: 'org-a',
      agentId: 'agent',
      action: 'send',
      risk: 'low' as const,
      estimatedCostCents: 600,
      dailyCostLimitCents: 500,
      spentTodayCents: 0,
      hasConsent: true,
      policyEnabled: true,
      permissionGranted: true,
      killSwitchOn: false,
      requestedBy: 'agent',
    };
    expect(decideGovernedAction(base)).toBe('deny');
    expect(decideGovernedAction({ ...base, estimatedCostCents: 1, killSwitchOn: true })).toBe(
      'deny',
    );
  });

  it('detects tenant crossing A/B', () => {
    const a = runDemoFlow(
      { organizationId: 'org-a', leadId: 'lead-a', consent: true, score: 90 },
      { requestedBy: 'agent', approvedBy: 'human' },
    );
    const b = runDemoFlow(
      { organizationId: 'org-b', leadId: 'lead-b', consent: true, score: 90 },
      { requestedBy: 'agent', approvedBy: 'human' },
    );
    expect(() => assertTenantIsolation([a], 'org-a')).not.toThrow();
    expect(() => assertTenantIsolation([a, b], 'org-a')).toThrow();
  });
});

import { buildGovernedDemoDashboard } from './demo-flow';

describe('governed demo dashboard', () => {
  it('runs the synthetic end-to-end flow with cost and conversion', () => {
    const dashboard = buildGovernedDemoDashboard('org-a', {
      requestedBy: 'follow-up-agent',
      approvedBy: 'human-approver',
    });

    expect(dashboard.leads).toHaveLength(4);
    expect(dashboard.qualifiedLeads).toBe(2);
    expect(dashboard.simulatedFollowUps).toBe(2);
    expect(dashboard.convertedLeads).toBe(1);
    expect(dashboard.conversionRate).toBe(25);
    expect(dashboard.totalCostCents).toBe(10);
    expect(dashboard.costByAgent).toEqual({ 'follow-up-agent': 10 });
    expect(dashboard.pendingApprovals).toBe(0);
  });

  it('keeps approvals pending without a different human approver', () => {
    const dashboard = buildGovernedDemoDashboard('org-a', {
      requestedBy: 'follow-up-agent',
    });

    expect(dashboard.pendingApprovals).toBe(2);
    expect(dashboard.simulatedFollowUps).toBe(0);
    expect(dashboard.totalCostCents).toBe(0);
  });

  it('scopes every synthetic record to the selected organization A/B', () => {
    const a = buildGovernedDemoDashboard('org-a', {
      requestedBy: 'agent',
      approvedBy: 'human',
    });
    const b = buildGovernedDemoDashboard('org-b', {
      requestedBy: 'agent',
      approvedBy: 'human',
    });

    expect(a.leads.every((lead) => lead.organizationId === 'org-a')).toBe(true);
    expect(b.leads.every((lead) => lead.organizationId === 'org-b')).toBe(true);
    expect(() => assertTenantIsolation([...a.leads, ...b.leads], 'org-a')).toThrow();
  });
});

describe('commercial demo evidence', () => {
  it('explains governance, pipeline, cost and conversion with synthetic data', () => {
    const dashboard = buildGovernedDemoDashboard('org-a', {
      requestedBy: 'follow-up-agent',
      approvedBy: 'human-approver',
    });

    expect(dashboard.blockedLeads).toBe(2);
    expect(dashboard.expectedPipelineCents).toBe(275000);
    expect(dashboard.simulatedRevenueCents).toBe(180000);
    expect(dashboard.costPerQualifiedLeadCents).toBe(5);
    expect(dashboard.costPerConversionCents).toBe(10);
    expect(dashboard.leads[0]).toMatchObject({
      company: 'Clínica Horizonte (fictícia)',
      source: 'Formulário do site com consentimento',
    });
    expect(dashboard.leads[2]?.evidence).toContain('Sem consentimento: contato bloqueado');
    expect(dashboard.evidence.map((item) => item.label)).toEqual([
      'Isolamento por empresa',
      'Consentimento',
      'Aprovação humana',
      'Custo e limite',
      'Envio externo',
    ]);
  });
});
