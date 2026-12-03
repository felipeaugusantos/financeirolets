import { describe, it, expect } from 'vitest';
import { abcCurve, flavorRanking, itemsSummary, parseItemsSold } from '@/lib/itemSalesRules';

const rows: unknown[][] = [
  ['Data Inicial:', 'Data Final:'], ['01/10/2026', '31/10/2026'], [],
  ['Itens', 'Quantidade', 'Valor Total', 'Percentual'], [],
  ['Combo', 10, 700, 50], ['Nutella', 20, 200, 30], ['Água', 10, 100, 20], [],
  ['Opções', 'Quantidade', 'Valor Total', 'Percentual'], [], ['Escolha 2 Cookie:'],
  ['- Trad Nutella Bem Gostoso', 5, 0, 50], ['- Black Duo', 3, 0, 30], [], ['Escolha até 4 cookies:'], ['- Trad Nutella', 4, 0, 40],
];

describe('itens vendidos', () => {
  it('separa itens principais das opções dos combos', () => {
    const r = parseItemsSold(rows);
    expect(r.from).toBe('01/10/2026');
    expect(r.items.map(i => i.name)).toEqual(['Combo', 'Nutella', 'Água']);
    expect(r.options).toHaveLength(3);
    expect(r.options[2].group).toBe('Escolha até 4 cookies');
  });
  it('curva ABC: item entra em A enquanto o acumulado anterior está abaixo de 80%, B abaixo de 95%', () => {
    const c = abcCurve(parseItemsSold(rows).items);
    expect(c.map(i => i.abc)).toEqual(['A', 'A', 'B']);
    expect(c[1].avgPrice).toBe(10);
  });
  it('resumo soma receita e unidades', () => {
    expect(itemsSummary(parseItemsSold(rows).items)).toMatchObject({ revenue: 1000, units: 40, skus: 3, avgPrice: 25 });
  });
  it('sabores somam variações do mesmo nome entre grupos', () => {
    expect(flavorRanking(parseItemsSold(rows).options)[0]).toMatchObject({ quantity: 9 });
  });
});
