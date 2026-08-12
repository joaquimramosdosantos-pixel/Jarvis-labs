import { describe, expect, it } from 'vitest';

import { createCsv, escapeCsv } from './csv';

describe('exportação CSV', () => {
  it('escapa fórmulas, aspas e quebras de linha', () => {
    expect(escapeCsv('=IMPORTXML("x")')).toBe('"\'=IMPORTXML(""x"")"');
    expect(escapeCsv('Carlos, Silva')).toBe('"Carlos, Silva"');
    expect(createCsv(['Nome'], [['Ana']])).toContain('Nome\r\nAna');
  });
});
