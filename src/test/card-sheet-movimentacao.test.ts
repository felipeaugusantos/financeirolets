import { describe, it, expect } from 'vitest';
import { parseCardSheets } from '@/lib/cardSheet';

describe('planilha de cartão com MOVIMENTAÇÃO e R$', () => {
  it('lê os dois blocos lado a lado (descrição sem cabeçalho e valor "R$")', () => {
    const matrix = [
      ['CARTÃO VISA - VENC. 09/11', '', '', '', 'CARTÃO BLACK - VENC. 09/11', '', '', ''],
      ['DATA', 'MOVIMENTAÇÃO', 'VALOR EM ', '', 'DATA', '', 'PARCELAS', 'R$'],
      ['13/03/2026', 'Mercado', 61.99, '', '28/10/2026', 'Assai', 'Parcela 1 de 2', 100],
    ];
    const r = parseCardSheets([{ name: 'P', matrix }], new Date('2026-11-15'));
    expect(r.blocks).toHaveLength(2);
    expect(r.blocks[0].rows[0]).toMatchObject({ description: 'Mercado', raw_amount: 61.99 });
    expect(r.blocks[1].rows[0]).toMatchObject({ posted_at: '2026-10-28', description: 'Assai', raw_amount: 100 });
  });
});
