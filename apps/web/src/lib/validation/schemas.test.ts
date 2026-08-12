import { describe, expect, it } from 'vitest';

import { passwordSchema } from './auth';
import { slugSchema } from './organization';

describe('validações de entrada', () => {
  it('aceita slug seguro e rejeita formatos ambíguos', () => {
    expect(slugSchema.safeParse('minha-empresa-2').success).toBe(true);
    expect(slugSchema.safeParse('Minha Empresa').success).toBe(false);
    expect(slugSchema.safeParse('../empresa').success).toBe(false);
  });

  it('exige senha longa com maiúscula, minúscula e número', () => {
    expect(passwordSchema.safeParse('SenhaForte2026').success).toBe(true);
    expect(passwordSchema.safeParse('senha-fraca').success).toBe(false);
  });
});
