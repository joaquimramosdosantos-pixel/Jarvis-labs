import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const projectRefPattern = /^[a-z0-9]{20}$/;

function databaseUrlMatchesProject(rawUrl, projectRef) {
  try {
    const parsed = new URL(rawUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) return false;
    return `${parsed.hostname} ${parsed.username}`.includes(projectRef);
  } catch {
    return false;
  }
}

export function validateStagingEnvironment(environment, runtime = {}) {
  const errors = [];
  const targetRef = environment.SUPABASE_PROJECT_REF ?? '';
  const stagingRef = environment.SUPABASE_STAGING_PROJECT_REF ?? '';
  const productionRef = environment.SUPABASE_PRODUCTION_PROJECT_REF ?? '';
  const nodeMajor = Number((runtime.nodeVersion ?? process.versions.node).split('.')[0]);
  const packageManager = runtime.packageManager ?? environment.npm_config_user_agent ?? '';

  if (environment.JARVIS_TARGET_ENVIRONMENT !== 'staging') {
    errors.push('JARVIS_TARGET_ENVIRONMENT deve ser exatamente staging.');
  }
  if (!projectRefPattern.test(targetRef) || targetRef !== stagingRef) {
    errors.push('SUPABASE_PROJECT_REF deve coincidir com o project ref permitido para staging.');
  }
  if (productionRef && productionRef === targetRef) {
    errors.push('O project ref de staging não pode coincidir com o de produção.');
  }
  if (nodeMajor !== 22) errors.push('Use Node.js 22 LTS.');
  if (!packageManager.includes('pnpm/9.15.9')) errors.push('Use pnpm 9.15.9.');
  if (environment.JARVIS_EXPECTED_IS_PAUSED !== 'true') {
    errors.push('O preflight exige JARVIS_EXPECTED_IS_PAUSED=true.');
  }
  if (environment.JARVIS_EXPECTED_DRY_RUN !== 'true') {
    errors.push('O preflight exige JARVIS_EXPECTED_DRY_RUN=true.');
  }
  for (const variable of ['SUPABASE_DB_URL', 'TEST_DATABASE_URL']) {
    const value = environment[variable] ?? '';
    if (!databaseUrlMatchesProject(value, targetRef)) {
      errors.push(`${variable} deve ser uma URL PostgreSQL do project ref de staging.`);
    }
  }
  return errors;
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? resolve(process.argv[1]) : '';

if (currentFile === invokedFile) {
  const errors = validateStagingEnvironment(process.env);
  if (errors.length > 0) {
    console.error('Preflight de staging bloqueado:');
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
  console.log('Preflight local de staging aprovado. Nenhum valor secreto foi exibido.');
}
