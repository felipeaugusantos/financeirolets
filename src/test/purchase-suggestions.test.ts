import { describe, expect, it } from 'vitest';
import { purchaseSuggestions } from '@/lib/stockRules';

const ing = (id: string, min: number, size = 1000, cost = 10) => ({ id, name: id, unit: 'g', package_size: size, package_cost: cost, min_stock: min });

describe('purchaseSuggestions', () => {
  it('rounds the deficit up to whole packages and prices them', () => {
    const [s] = purchaseSuggestions([ing('farinha', 5000)], new Map([['farinha', 3500]]));
    expect(s).toMatchObject({ deficit: 1500, packages: 2, quantity: 2000, cost: 20, level: 'atencao' });
  });
  it('classifies out of stock and urgent levels, critical first', () => {
    const r = purchaseSuggestions([ing('b', 1000), ing('a', 1000)], new Map([['a', 400], ['b', 0]]));
    expect(r.map(x => [x.id, x.level])).toEqual([['b', 'ruptura'], ['a', 'urgente']]);
  });
  it('ignores items without minimum or at/above minimum', () => {
    expect(purchaseSuggestions([ing('x', 0), ing('y', 100)], new Map([['y', 100]]))).toEqual([]);
  });
  it('projects days left from 30-day consumption', () => {
    const [s] = purchaseSuggestions([ing('c', 1000)], new Map([['c', 300]]), new Map([['c', 3000]]));
    expect(s.daysLeft).toBe(3);
  });
});
