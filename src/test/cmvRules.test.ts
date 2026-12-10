import { describe, it, expect } from 'vitest';
import { cmvSummary, countAdjustments, parseCount } from '@/lib/cmvRules';

const cost = new Map([['far', 0.01], ['choc', 0.05]]);
const mv = (ingredient_id: string, movement_date: string, kind: string, quantity: number, batch_id: string | null = null) =>
  ({ ingredient_id, movement_date, kind, quantity, unit_cost: null, batch_id });

describe('cmvSummary', () => {
  const moves = [
    mv('choc', '2026-10-20', 'entrada', 10000), // estoque inicial R$ 500
    mv('choc', '2026-11-05', 'entrada', 4000), // compra R$ 200
    mv('choc', '2026-11-10', 'saida', 6000, 'b1'), // fornada R$ 300
    mv('choc', '2026-11-12', 'saida', 400), // saída manual R$ 20
    mv('choc', '2026-11-30', 'ajuste', -1000), // falta na contagem R$ 50
    mv('far', '2026-11-10', 'saida', 5000, 'b1'), // fornada R$ 50
    mv('far', '2026-11-30', 'ajuste', 1000), // sobra na contagem R$ 10
    mv('choc', '2026-12-02', 'saida', 9999, 'b2'), // fora do período
  ];
  const s = cmvSummary(moves, cost, '2026-11-01', '2026-11-30');

  it('teórico soma só as baixas das fornadas', () => expect(s.teorico).toBe(350));
  it('real inclui saídas manuais e faltas, e abate sobras', () => {
    expect(s.real).toBe(410);
    expect(s.desvio).toBe(60);
    expect(s.desvioPct).toBe(17.1);
  });
  it('real bate com estoque inicial + compras − estoque final', () => {
    expect(s).toMatchObject({ estoqueInicial: 500, compras: 200, estoqueFinal: 290 });
    expect(s.estoqueInicial + s.compras - s.estoqueFinal).toBe(s.real);
  });
  it('lista o desvio por insumo, maior primeiro', () => {
    expect(s.byIngredient).toEqual([
      { ingredient_id: 'choc', teorico: 300, real: 370, desvio: 70 },
      { ingredient_id: 'far', teorico: 50, real: 40, desvio: -10 },
    ]);
  });
  it('sem fornada no período não há percentual', () => expect(cmvSummary([], cost, '2026-11-01', '2026-11-30').desvioPct).toBeNull());
});

describe('contagem de inventário', () => {
  it('aceita vírgula e milhar; vazio e negativo não contam', () => {
    expect(parseCount('1.250,5')).toBe(1250.5);
    expect(parseCount('0')).toBe(0);
    expect(parseCount('')).toBeNull();
    expect(parseCount('-3')).toBeNull();
    expect(parseCount('abc')).toBeNull();
  });
  it('gera ajuste só para o que foi contado e tem diferença', () => {
    const balances = new Map([['a', 1000], ['b', 500], ['c', 200]]);
    expect(countAdjustments({ a: '900', b: '500', c: '', d: '30' }, balances)).toEqual([
      { ingredient_id: 'a', quantity: -100 },
      { ingredient_id: 'd', quantity: 30 },
    ]);
  });
});
