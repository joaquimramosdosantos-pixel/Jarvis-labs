import { describe, expect, it } from 'vitest';

import { automationIdempotencyKey, matchesConditions, selectRules } from './engine';
import type { AutomationRule, CommercialEvent } from './types';

const event: CommercialEvent = {
  id: 'event-1',
  name: 'lead_created',
  organizationId: 'org-a',
  entityType: 'lead',
  entityId: 'lead-a',
  data: { temperature: 'hot', probability: 70, source: 'indicação' },
  chainId: 'chain-a',
  depth: 0,
};
const rule: AutomationRule = {
  id: 'rule-a',
  is_active: true,
  trigger_event: 'lead_created',
  conditions: [{ field: 'temperature', operator: 'eq', value: 'hot' }],
  actions: [{ type: 'qualify_lead' }],
  priority: 10,
};

describe('motor de regras', () => {
  it('avalia condições positivas e negativas', () => {
    expect(matchesConditions(event.data, rule.conditions)).toBe(true);
    expect(
      matchesConditions(event.data, [{ field: 'probability', operator: 'gt', value: 80 }]),
    ).toBe(false);
    expect(
      matchesConditions(event.data, [{ field: 'source', operator: 'contains', value: 'INDI' }]),
    ).toBe(true);
  });
  it('seleciona evento correto e respeita prioridade', () => {
    const later = { ...rule, id: 'rule-b', priority: 20 };
    expect(selectRules(event, [later, rule]).map((item) => item.id)).toEqual(['rule-a', 'rule-b']);
    expect(selectRules({ ...event, name: 'activity_created' }, [rule])).toEqual([]);
  });
  it('interrompe loops por profundidade e regra já visitada', () => {
    expect(selectRules({ ...event, depth: 8 }, [rule])).toEqual([]);
    expect(selectRules({ ...event, visitedRuleIds: ['rule-a'] }, [rule])).toEqual([]);
  });
  it('gera chave idempotente estável por regra e evento', () => {
    expect(automationIdempotencyKey('rule-a', 'event-1')).toBe(
      automationIdempotencyKey('rule-a', 'event-1'),
    );
    expect(automationIdempotencyKey('rule-a', 'event-1')).not.toBe(
      automationIdempotencyKey('rule-a', 'event-2'),
    );
  });
});
