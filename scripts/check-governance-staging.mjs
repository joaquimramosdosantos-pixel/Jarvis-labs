import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const requiredFiles = [
  'supabase/migrations/20260811120000_governance_approvals_costs.sql',
  'supabase/migrations/20260811130000_governance_grants_immutability.sql',
  'supabase/tests/governance_rls.sql',
  'supabase/migrations/20260811140000_growth_engine_governed.sql',
  'supabase/tests/growth_rls.sql',
  'docs/GROWTH_ENGINE_INTEGRATION.md',
  'supabase/tests/commercial_engine_production_rls.sql',
  'docs/GOVERNED_DEMO_STAGING_WHATSAPP.md',
  'docs/SUPABASE_STAGING_HOMOLOGATION_CHECKLIST.md',
  'docs/SUPABASE_STAGING_DEPLOY_MOBILE.md',
  'docs/COMMERCIAL_DEMO_PILOT_KIT.md',
];

const missing = requiredFiles.filter((file) => !existsSync(resolve(file)));
if (missing.length > 0) {
  console.error('Governance staging files missing:');
  for (const file of missing) console.error(`- ${file}`);
  process.exit(1);
}

const governanceSql = readFileSync(requiredFiles[1], 'utf8');
for (const expected of [
  'grant select, insert, update on table public.agent_action_approvals',
  'grant select, insert on table public.agent_cost_ledger',
  'agent_action_approvals_immutable',
]) {
  if (!governanceSql.includes(expected)) {
    console.error(`Governance migration is missing: ${expected}`);
    process.exit(1);
  }
}

console.log('Governance staging local preflight approved.');
console.log('Next, only with Carlos approval and a confirmed staging project:');
console.log('1. pnpm staging:preflight');
console.log('2. supabase migration list');
console.log('3. supabase db lint --linked');
console.log('4. supabase db push --dry-run');
console.log('5. Review the dry-run before any supabase db push.');
console.log('6. psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/governance_rls.sql');
console.log('7. psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/growth_rls.sql');
console.log('No secret value was read or printed by this check.');
