import { describe, it, expect } from 'vitest';
import { stockBalances, stockStatus, batchConsumption } from '@/lib/stockRules';
import { recipeCost } from '@/lib/factoryRules';

describe('estoque de insumos', () => {
  it('entrada soma, saída subtrai e ajuste usa o sinal', () => {
    const b = stockBalances([{ ingredient_id: 'a', kind: 'entrada', quantity: 1000 }, { ingredient_id: 'a', kind: 'saida', quantity: 300 }, { ingredient_id: 'a', kind: 'ajuste', quantity: -50 }]);
    expect(b.get('a')).toBe(650);
  });
  it('status pelo mínimo', () => {
    expect(stockStatus(0, 10)).toBe('zerado');
    expect(stockStatus(5, 10)).toBe('baixo');
    expect(stockStatus(10, 10)).toBe('ok');
  });
  it('fornada consome proporcional ao produzido + perdido', () => {
    const c = batchConsumption({ product_id: 'p', yield_units: 50, items: [{ ingredient_id: 'f', quantity: 1000 }] }, 90, 10);
    expect(c).toEqual([{ ingredient_id: 'f', quantity: 2000 }]);
  });
  it('custo inclui mão de obra, indiretos e perda', () => {
    const c = recipeCost({ product_id: 'p', yield_units: 100, items: [{ ingredient_id: 'f', quantity: 1000 }], labor_cost: 20, overhead_cost: 10, loss_pct: 20 }, [{ id: 'f', name: 'F', unit: 'g', package_size: 1000, package_cost: 50 }]);
    expect(c.total).toBe(80);
    expect(c.perUnit).toBe(1);
  });
});
