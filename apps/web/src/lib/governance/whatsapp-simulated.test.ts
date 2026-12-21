import { describe, expect, it } from 'vitest';

import { simulateGovernedWhatsApp, type SimulatedWhatsAppRequest } from './whatsapp-simulated';

const request: SimulatedWhatsAppRequest = {
  organizationId: 'org-a',
  leadId: 'lead-a',
  agentId: 'follow-up-agent',
  requestedBy: 'agent-requester',
  approvedBy: 'human-approver',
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
  spentTodayCents: 0,
  policyEnabled: true,
  permissionGranted: true,
  killSwitchOn: false,
  idempotencyKey: 'org-a:lead-a:follow-up:1',
};

describe('governed WhatsApp simulation', () => {
  it('simulates only after consent proof, template and different human approval', () => {
    expect(simulateGovernedWhatsApp(request)).toMatchObject({
      delivery: 'simulated',
      reason: 'simulated_only',
      costCents: 5,
      externalMessageSent: false,
    });
  });

  it('blocks opt-out and incomplete consent proof', () => {
    expect(
      simulateGovernedWhatsApp({
        ...request,
        consent: { ...request.consent, optedOut: true },
      }).reason,
    ).toBe('opted_out');
    expect(
      simulateGovernedWhatsApp({
        ...request,
        consent: { granted: true, optedOut: false },
      }).reason,
    ).toBe('missing_consent_proof');
  });

  it('requires an approved template outside the conversation window', () => {
    expect(simulateGovernedWhatsApp({ ...request, approvedTemplateName: undefined }).reason).toBe(
      'missing_approved_template',
    );
  });

  it('blocks duplicate idempotency keys and self-approval', () => {
    expect(simulateGovernedWhatsApp(request, new Set([request.idempotencyKey])).reason).toBe(
      'duplicate_idempotency_key',
    );
    expect(simulateGovernedWhatsApp({ ...request, approvedBy: request.requestedBy })).toMatchObject(
      { decision: 'needs_human_approval', delivery: 'blocked' },
    );
  });
});
