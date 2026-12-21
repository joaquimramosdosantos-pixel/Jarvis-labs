import { decideGovernedAction, type Decision } from './demo-flow';

export interface SimulatedWhatsAppRequest {
  organizationId: string;
  leadId: string;
  agentId: string;
  requestedBy: string;
  approvedBy?: string;
  consent: {
    granted: boolean;
    optedOut: boolean;
    source?: string;
    capturedAt?: string;
    purpose?: string;
  };
  conversationWindowOpen: boolean;
  approvedTemplateName?: string;
  estimatedCostCents: number;
  dailyCostLimitCents: number;
  spentTodayCents: number;
  policyEnabled: boolean;
  permissionGranted: boolean;
  killSwitchOn: boolean;
  idempotencyKey: string;
}

export interface SimulatedWhatsAppResult {
  organizationId: string;
  leadId: string;
  decision: Decision;
  delivery: 'simulated' | 'blocked';
  reason:
    | 'simulated_only'
    | 'missing_consent_proof'
    | 'opted_out'
    | 'missing_approved_template'
    | 'governance_blocked'
    | 'duplicate_idempotency_key';
  costCents: number;
  idempotencyKey: string;
  externalMessageSent: false;
}

/**
 * Local-only WhatsApp gate. It never calls Meta, never accepts a phone number
 * or credential, and only records what a future official integration may do
 * after consent, template/window, governance and human approval checks.
 */
export function simulateGovernedWhatsApp(
  request: SimulatedWhatsAppRequest,
  processedIdempotencyKeys: ReadonlySet<string> = new Set(),
): SimulatedWhatsAppResult {
  const base = {
    organizationId: request.organizationId,
    leadId: request.leadId,
    costCents: 0,
    idempotencyKey: request.idempotencyKey,
    externalMessageSent: false as const,
  };

  if (!request.idempotencyKey || processedIdempotencyKeys.has(request.idempotencyKey)) {
    return {
      ...base,
      decision: 'deny',
      delivery: 'blocked',
      reason: 'duplicate_idempotency_key',
    };
  }
  if (request.consent.optedOut) {
    return { ...base, decision: 'deny', delivery: 'blocked', reason: 'opted_out' };
  }
  if (
    !request.consent.granted ||
    !request.consent.source ||
    !request.consent.capturedAt ||
    !request.consent.purpose
  ) {
    return {
      ...base,
      decision: 'deny',
      delivery: 'blocked',
      reason: 'missing_consent_proof',
    };
  }
  if (!request.conversationWindowOpen && !request.approvedTemplateName) {
    return {
      ...base,
      decision: 'deny',
      delivery: 'blocked',
      reason: 'missing_approved_template',
    };
  }

  const decision = decideGovernedAction({
    organizationId: request.organizationId,
    agentId: request.agentId,
    action: 'whatsapp_follow_up_simulated',
    risk: 'high',
    estimatedCostCents: request.estimatedCostCents,
    dailyCostLimitCents: request.dailyCostLimitCents,
    spentTodayCents: request.spentTodayCents,
    hasConsent: true,
    policyEnabled: request.policyEnabled,
    permissionGranted: request.permissionGranted,
    killSwitchOn: request.killSwitchOn,
    requestedBy: request.requestedBy,
    approvedBy: request.approvedBy,
  });

  if (decision !== 'allow') {
    return { ...base, decision, delivery: 'blocked', reason: 'governance_blocked' };
  }

  return {
    ...base,
    decision,
    delivery: 'simulated',
    reason: 'simulated_only',
    costCents: request.estimatedCostCents,
  };
}
