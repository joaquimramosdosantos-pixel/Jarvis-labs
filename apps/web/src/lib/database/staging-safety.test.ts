import { describe, expect, it } from 'vitest';
import { validateStagingEnvironment } from '../../../../../scripts/check-staging-target.mjs';

const stagingRef = 'abcdefghijklmnopqrst';
const safeEnvironment = {
  JARVIS_TARGET_ENVIRONMENT: 'staging',
  JARVIS_EXPECTED_IS_PAUSED: 'true',
  JARVIS_EXPECTED_DRY_RUN: 'true',
  SUPABASE_PROJECT_REF: stagingRef,
  SUPABASE_STAGING_PROJECT_REF: stagingRef,
  SUPABASE_PRODUCTION_PROJECT_REF: 'zyxwvutsrqponmlkjihg',
  SUPABASE_DB_URL: `postgresql://postgres.${stagingRef}:placeholder@pooler.supabase.com:5432/postgres`,
  TEST_DATABASE_URL: `postgresql://postgres:placeholder@db.${stagingRef}.supabase.co:5432/postgres`,
};
const safeRuntime = { nodeVersion: '22.18.0', packageManager: 'pnpm/9.15.9 npm/? node/v22.18.0' };

describe('preflight seguro de staging', () => {
  it('aceita somente o destino staging permitido em dry-run e pausado', () => {
    expect(validateStagingEnvironment(safeEnvironment, safeRuntime)).toEqual([]);
  });

  it('bloqueia produção, destino divergente e dry-run desativado', () => {
    const errors = validateStagingEnvironment(
      {
        ...safeEnvironment,
        JARVIS_TARGET_ENVIRONMENT: 'production',
        JARVIS_EXPECTED_DRY_RUN: 'false',
        SUPABASE_PROJECT_REF: safeEnvironment.SUPABASE_PRODUCTION_PROJECT_REF,
      },
      safeRuntime,
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        'JARVIS_TARGET_ENVIRONMENT deve ser exatamente staging.',
        'SUPABASE_PROJECT_REF deve coincidir com o project ref permitido para staging.',
        'O project ref de staging não pode coincidir com o de produção.',
        'O preflight exige JARVIS_EXPECTED_DRY_RUN=true.',
      ]),
    );
  });

  it('bloqueia URLs de outro projeto e toolchain diferente do oficial', () => {
    const errors = validateStagingEnvironment(
      {
        ...safeEnvironment,
        TEST_DATABASE_URL: 'postgresql://postgres:placeholder@localhost/postgres',
      },
      { nodeVersion: '24.0.0', packageManager: 'pnpm/11.0.0' },
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        'Use Node.js 22 LTS.',
        'Use pnpm 9.15.9.',
        'TEST_DATABASE_URL deve ser uma URL PostgreSQL do project ref de staging.',
      ]),
    );
  });
});
