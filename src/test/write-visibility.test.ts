import { describe, expect, it } from 'vitest';
import { isReadOnlyProfile } from '@/lib/writeVisibility';

describe('Consulta total: write action visibility', () => {
  it('hides write actions for consulta', () => expect(isReadOnlyProfile(['consulta'])).toBe(true));
  it('does not grant write visibility through an additional role', () => expect(isReadOnlyProfile(['consulta', 'admin'])).toBe(true));
  it('keeps existing write visibility for other profiles', () => {
    for (const role of ['admin', 'financeiro', 'gerente_unidade', 'operador', 'vendedor']) {
      expect(isReadOnlyProfile([role])).toBe(false);
    }
  });
  it('does not flash write actions while permissions load', () => expect(isReadOnlyProfile([], true)).toBe(true));
  it('keeps write actions hidden when no role could be loaded', () => expect(isReadOnlyProfile([])).toBe(true));
});