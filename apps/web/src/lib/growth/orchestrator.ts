import { decideGovernedAction, type Decision, type Risk } from '../governance/demo-flow';
import { simulateGovernedWhatsApp } from '../governance/whatsapp-simulated';

export const GROWTH_PRIORITY_AGENTS = [
  'lead-qualifier',
  'sales-agent',
  'follow-up-agent',
  'analytics-agent',
] as const;

export type GrowthAgentId = (typeof GROWTH_PRIORITY_AGENTS)[number] | 'traffic-manager';
export type GrowthTaskStatus =
  'queued' | 'running' | 'completed' | 'blocked' | 'needs_human_approval' | 'failed';

export interface GrowthTaskInput {
  organizationId: string;
  agentId: GrowthAgentId;
  action: string;
  idempotencyKey: string;
  risk: Risk;
  estimatedCostCents: number;
  dailyCostLimitCents: number;
  hasConsent: boolean;
  policyEnabled: boolean;
  permissionGranted: boolean;
  killSwitchOn: boolean;
  requestedBy: string;
  approvedBy?: string;
  payload?: Readonly<Record<string, unknown>>;
}

export interface GrowthTask extends GrowthTaskInput {
  id: string;
  status: GrowthTaskStatus;
  decision?: Decision;
  output?: string;
  error?: string;
  attempts: number;
}

export interface GrowthLog {
  organizationId: string;
  taskId: string;
  agentId: GrowthAgentId;
  event: string;
  costCents: number;
  idempotencyKey: string;
}

export interface GrowthCost {
  organizationId: string;
  agentId: GrowthAgentId;
  action: string;
  costCents: number;
  idempotencyKey: string;
}

/**
 * Deterministic, local-only queue used to prove the coordinated Growth flow.
 * It deliberately has no network, credential, database or provider client.
 * Production persistence must use the growth_* tables and RLS in staging.
 */
export class GrowthOrchestrator {
  private readonly tasks = new Map<string, GrowthTask>();
  private readonly logs: GrowthLog[] = [];
  private readonly costs: GrowthCost[] = [];
  private sequence = 0;

  enqueue(input: GrowthTaskInput): GrowthTask {
    if (!input.organizationId || !input.idempotencyKey || !input.action) {
      throw new Error('organizationId, action e idempotencyKey são obrigatórios.');
    }
    const key = `${input.organizationId}:${input.idempotencyKey}`;
    const existing = this.tasks.get(key);
    if (existing) return existing;

    const task: GrowthTask = {
      ...input,
      id: `growth-task-${++this.sequence}`,
      status: 'queued',
      attempts: 0,
    };
    this.tasks.set(key, task);
    this.log(task, 'queued', 0);
    return task;
  }

  processNext(organizationId: string, handler: (task: GrowthTask) => string): GrowthTask | null {
    const task = [...this.tasks.values()].find(
      (candidate) => candidate.organizationId === organizationId && candidate.status === 'queued',
    );
    if (!task) return null;

    const spentTodayCents = this.costs
      .filter((cost) => cost.organizationId === organizationId)
      .reduce((total, cost) => total + cost.costCents, 0);
    const decision = decideGovernedAction({
      organizationId: task.organizationId,
      agentId: task.agentId,
      action: task.action,
      risk: task.risk,
      estimatedCostCents: task.estimatedCostCents,
      dailyCostLimitCents: task.dailyCostLimitCents,
      spentTodayCents,
      hasConsent: task.hasConsent,
      policyEnabled: task.policyEnabled,
      permissionGranted: task.permissionGranted,
      killSwitchOn: task.killSwitchOn,
      requestedBy: task.requestedBy,
      approvedBy: task.approvedBy,
    });
    task.decision = decision;

    if (decision !== 'allow') {
      task.status = decision === 'needs_human_approval' ? 'needs_human_approval' : 'blocked';
      this.log(task, task.status, 0);
      return task;
    }

    task.status = 'running';
    task.attempts += 1;
    this.log(task, 'running', 0);
    try {
      task.output = handler(task);
      task.status = 'completed';
      if (
        !this.costs.some(
          (cost) =>
            cost.idempotencyKey === task.idempotencyKey && cost.organizationId === organizationId,
        )
      ) {
        this.costs.push({
          organizationId,
          agentId: task.agentId,
          action: task.action,
          costCents: task.estimatedCostCents,
          idempotencyKey: task.idempotencyKey,
        });
      }
      this.log(task, 'completed', task.estimatedCostCents);
    } catch (error) {
      task.status = 'failed';
      task.error = error instanceof Error ? error.message : 'Falha sintética do agente.';
      this.log(task, 'failed', 0);
    }
    return task;
  }

  listTasks(organizationId: string): GrowthTask[] {
    return [...this.tasks.values()].filter((task) => task.organizationId === organizationId);
  }

  listLogs(organizationId: string): GrowthLog[] {
    return this.logs.filter((log) => log.organizationId === organizationId);
  }

  listCosts(organizationId: string): GrowthCost[] {
    return this.costs.filter((cost) => cost.organizationId === organizationId);
  }

  totalCostCents(organizationId: string): number {
    return this.listCosts(organizationId).reduce((total, cost) => total + cost.costCents, 0);
  }

  private log(task: GrowthTask, event: string, costCents: number) {
    this.logs.push({
      organizationId: task.organizationId,
      taskId: task.id,
      agentId: task.agentId,
      event,
      costCents,
      idempotencyKey: task.idempotencyKey,
    });
  }
}

export interface TrafficGateInput {
  organizationId: string;
  adAccountOrganizationId: string;
  action: 'create_campaign' | 'pause_campaign' | 'increase_budget';
  requestedBy: string;
  approvedBy?: string;
  estimatedCostCents: number;
  dailyCostLimitCents: number;
  spentTodayCents: number;
  policyEnabled: boolean;
  permissionGranted: boolean;
  killSwitchOn: boolean;
  externalActionsEnabled: boolean;
}

export function evaluateTrafficAction(input: TrafficGateInput) {
  if (!input.organizationId || input.organizationId !== input.adAccountOrganizationId) {
    return {
      decision: 'deny' as Decision,
      execution: 'blocked' as const,
      reason: 'ad_account_tenant_mismatch',
    };
  }
  const decision = decideGovernedAction({
    organizationId: input.organizationId,
    agentId: 'traffic-manager',
    action: input.action,
    risk: 'financial',
    estimatedCostCents: input.estimatedCostCents,
    dailyCostLimitCents: input.dailyCostLimitCents,
    spentTodayCents: input.spentTodayCents,
    hasConsent: true,
    policyEnabled: input.policyEnabled,
    permissionGranted: input.permissionGranted,
    killSwitchOn: input.killSwitchOn,
    requestedBy: input.requestedBy,
    approvedBy: input.approvedBy,
  });
  if (decision !== 'allow') {
    return { decision, execution: 'blocked' as const, reason: 'governance_blocked' };
  }
  if (!input.externalActionsEnabled) {
    return { decision, execution: 'simulated' as const, reason: 'external_actions_disabled' };
  }
  return { decision, execution: 'simulated' as const, reason: 'provider_not_connected_in_demo' };
}

export function runCoordinatedGrowthDemo(
  organizationId: string,
  approval: { requestedBy: string; approvedBy?: string },
) {
  if (!organizationId) throw new Error('Organização é obrigatória.');
  const orchestrator = new GrowthOrchestrator();
  const base = {
    organizationId,
    dailyCostLimitCents: 500,
    hasConsent: true,
    policyEnabled: true,
    permissionGranted: true,
    killSwitchOn: false,
    requestedBy: approval.requestedBy,
    approvedBy: approval.approvedBy,
  };
  const definitions: Array<
    Pick<GrowthTaskInput, 'agentId' | 'action' | 'estimatedCostCents' | 'risk'>
  > = [
    {
      agentId: 'lead-qualifier',
      action: 'qualify_synthetic_lead',
      estimatedCostCents: 2,
      risk: 'low',
    },
    {
      agentId: 'sales-agent',
      action: 'prepare_synthetic_proposal',
      estimatedCostCents: 3,
      risk: 'medium',
    },
    {
      agentId: 'follow-up-agent',
      action: 'whatsapp_follow_up_simulated',
      estimatedCostCents: 5,
      risk: 'high',
    },
    {
      agentId: 'analytics-agent',
      action: 'record_synthetic_conversion',
      estimatedCostCents: 1,
      risk: 'low',
    },
  ];

  for (const definition of definitions) {
    orchestrator.enqueue({
      ...base,
      ...definition,
      idempotencyKey: `${organizationId}:demo-lead:${definition.agentId}:v1`,
    });
  }
  // Duplicate enqueue is intentionally idempotent.
  const firstDefinition = definitions[0];
  if (firstDefinition) {
    orchestrator.enqueue({
      ...base,
      ...firstDefinition,
      idempotencyKey: `${organizationId}:demo-lead:lead-qualifier:v1`,
    });
  }
  orchestrator.enqueue({
    ...base,
    agentId: 'follow-up-agent',
    action: 'whatsapp_follow_up_simulated',
    estimatedCostCents: 5,
    risk: 'high',
    hasConsent: false,
    idempotencyKey: `${organizationId}:demo-lead-no-consent:follow-up:v1`,
  });

  const whatsapp = simulateGovernedWhatsApp({
    organizationId,
    leadId: 'demo-lead',
    agentId: 'follow-up-agent',
    requestedBy: approval.requestedBy,
    approvedBy: approval.approvedBy,
    consent: {
      granted: true,
      optedOut: false,
      source: 'synthetic-form',
      capturedAt: '2026-12-21T12:00:00.000Z',
      purpose: 'follow_up',
    },
    conversationWindowOpen: false,
    approvedTemplateName: 'synthetic_follow_up_v1',
    estimatedCostCents: 5,
    dailyCostLimitCents: 500,
    spentTodayCents: 5,
    policyEnabled: true,
    permissionGranted: true,
    killSwitchOn: false,
    idempotencyKey: `${organizationId}:demo-lead:whatsapp:v1`,
  });

  while (orchestrator.processNext(organizationId, (task) => `${task.agentId}:simulated`)) {
    // Deterministic queue drain; no provider is called.
  }

  const traffic = evaluateTrafficAction({
    organizationId,
    adAccountOrganizationId: organizationId,
    action: 'create_campaign',
    requestedBy: approval.requestedBy,
    approvedBy: approval.approvedBy,
    estimatedCostCents: 100,
    dailyCostLimitCents: 500,
    spentTodayCents: orchestrator.totalCostCents(organizationId),
    policyEnabled: true,
    permissionGranted: true,
    killSwitchOn: false,
    externalActionsEnabled: false,
  });

  const tasks = orchestrator.listTasks(organizationId);
  return {
    organizationId,
    agents: [...GROWTH_PRIORITY_AGENTS],
    tasks,
    logs: orchestrator.listLogs(organizationId),
    costs: orchestrator.listCosts(organizationId),
    totalCostCents: orchestrator.totalCostCents(organizationId),
    completedTasks: tasks.filter((task) => task.status === 'completed').length,
    blockedTasks: tasks.filter((task) => task.status === 'blocked').length,
    pendingApprovals: tasks.filter((task) => task.status === 'needs_human_approval').length,
    whatsapp,
    traffic,
    externalActionsExecuted: false as const,
  };
}
