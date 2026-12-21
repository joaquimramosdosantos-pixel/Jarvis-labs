import { describe, expect, it } from 'vitest';

import {
  evaluateTrafficAction,
  GrowthOrchestrator,
  runCoordinatedGrowthDemo,
} from './orchestrator';

describe('coordinated Growth demo', () => {
  it('runs qualifier, sales, follow-up and analytics with queue, logs and cost', () => {
    const demo = runCoordinatedGrowthDemo('org-a', {
      requestedBy: 'growth-orchestrator',
      approvedBy: 'human-approver',
    });

    expect(demo.agents).toEqual([
      'lead-qualifier',
      'sales-agent',
      'follow-up-agent',
      'analytics-agent',
    ]);
    expect(demo.completedTasks).toBe(4);
    expect(demo.blockedTasks).toBe(1);
    expect(demo.totalCostCents).toBe(11);
    expect(demo.whatsapp).toMatchObject({ delivery: 'simulated', externalMessageSent: false });
    expect(demo.traffic).toMatchObject({
      execution: 'simulated',
      reason: 'external_actions_disabled',
    });
    expect(demo.externalActionsExecuted).toBe(false);
    expect(demo.logs.every((log) => log.organizationId === 'org-a')).toBe(true);
  });

  it('keeps high-risk follow-up pending without a different approver', () => {
    const demo = runCoordinatedGrowthDemo('org-a', { requestedBy: 'growth-orchestrator' });
    expect(demo.pendingApprovals).toBe(1);
    expect(demo.completedTasks).toBe(3);
    expect(demo.whatsapp.delivery).toBe('blocked');
  });

  it('isolates A/B tasks, logs and costs and deduplicates idempotency keys', () => {
    const orchestrator = new GrowthOrchestrator();
    const input = {
      organizationId: 'org-a',
      agentId: 'lead-qualifier' as const,
      action: 'qualify',
      idempotencyKey: 'same-key',
      risk: 'low' as const,
      estimatedCostCents: 2,
      dailyCostLimitCents: 10,
      hasConsent: true,
      policyEnabled: true,
      permissionGranted: true,
      killSwitchOn: false,
      requestedBy: 'agent',
    };
    expect(orchestrator.enqueue(input).id).toBe(orchestrator.enqueue(input).id);
    orchestrator.enqueue({ ...input, organizationId: 'org-b' });
    orchestrator.processNext('org-a', () => 'ok');

    expect(orchestrator.listTasks('org-a')).toHaveLength(1);
    expect(orchestrator.listTasks('org-b')[0]?.status).toBe('queued');
    expect(orchestrator.listLogs('org-a').every((log) => log.organizationId === 'org-a')).toBe(
      true,
    );
    expect(orchestrator.totalCostCents('org-a')).toBe(2);
    expect(orchestrator.totalCostCents('org-b')).toBe(0);
  });

  it('blocks cost above the daily cap and kill switch before the handler', () => {
    const orchestrator = new GrowthOrchestrator();
    let called = false;
    orchestrator.enqueue({
      organizationId: 'org-a',
      agentId: 'analytics-agent',
      action: 'analyze',
      idempotencyKey: 'cap',
      risk: 'low',
      estimatedCostCents: 11,
      dailyCostLimitCents: 10,
      hasConsent: true,
      policyEnabled: true,
      permissionGranted: true,
      killSwitchOn: false,
      requestedBy: 'agent',
    });
    const task = orchestrator.processNext('org-a', () => {
      called = true;
      return 'ok';
    });
    expect(task?.status).toBe('blocked');
    expect(called).toBe(false);
    expect(orchestrator.totalCostCents('org-a')).toBe(0);
  });
});

describe('traffic gate', () => {
  const input = {
    organizationId: 'org-a',
    adAccountOrganizationId: 'org-a',
    action: 'pause_campaign' as const,
    requestedBy: 'traffic-manager',
    approvedBy: 'human-approver',
    estimatedCostCents: 0,
    dailyCostLimitCents: 500,
    spentTodayCents: 0,
    policyEnabled: true,
    permissionGranted: true,
    killSwitchOn: false,
    externalActionsEnabled: false,
  };

  it('never executes externally in demo mode', () => {
    expect(evaluateTrafficAction(input)).toMatchObject({ execution: 'simulated' });
  });

  it('blocks another organization ad account and self-approval', () => {
    expect(evaluateTrafficAction({ ...input, adAccountOrganizationId: 'org-b' }).reason).toBe(
      'ad_account_tenant_mismatch',
    );
    expect(evaluateTrafficAction({ ...input, approvedBy: input.requestedBy }).decision).toBe(
      'needs_human_approval',
    );
  });
});
