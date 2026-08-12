import type { AutomationCondition, AutomationRule, CommercialEvent } from './types';

function compare(actual: unknown, condition: AutomationCondition) {
  const expected = condition.value;
  switch (condition.operator) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
      return Number(actual) > Number(expected);
    case 'gte':
      return Number(actual) >= Number(expected);
    case 'lt':
      return Number(actual) < Number(expected);
    case 'lte':
      return Number(actual) <= Number(expected);
    case 'contains':
      return String(actual ?? '')
        .toLocaleLowerCase()
        .includes(String(expected ?? '').toLocaleLowerCase());
    case 'exists':
      return actual !== null && actual !== undefined && actual !== '';
  }
}

export function matchesConditions(
  data: Record<string, unknown>,
  conditions: AutomationCondition[],
) {
  return conditions.every((condition) => compare(data[condition.field], condition));
}

export function selectRules(event: CommercialEvent, rules: AutomationRule[]) {
  if (event.depth >= 8) return [];
  const visited = new Set(event.visitedRuleIds ?? []);
  return rules
    .filter(
      (rule) =>
        rule.is_active &&
        rule.trigger_event === event.name &&
        !visited.has(rule.id) &&
        matchesConditions(event.data, rule.conditions),
    )
    .sort((a, b) => a.priority - b.priority);
}

export function automationIdempotencyKey(ruleId: string, eventId: string) {
  return `${ruleId}:${eventId}`.slice(0, 240);
}
