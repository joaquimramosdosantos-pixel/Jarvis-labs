import { describe, expect, it } from 'vitest';

import { retryDelaySeconds } from './worker';

describe('worker comercial', () => {
  it('aplica backoff exponencial com teto de uma hora', () => {
    expect([0, 1, 2, 3, 8].map(retryDelaySeconds)).toEqual([30, 60, 120, 240, 3600]);
    expect(retryDelaySeconds(20)).toBe(3600);
  });

  it('não produz atraso negativo para tentativas inválidas', () => {
    expect(retryDelaySeconds(-10)).toBe(30);
  });
});
