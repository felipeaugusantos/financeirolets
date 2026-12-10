import { describe, expect, it } from 'vitest';
import { expandPreparations, preparationSummary, recipeCost, withPreparationCosts } from '@/lib/factoryRules';

// Massa Tradicional ao Leite da planilha de 11/02/26: batelada de 18.786 g custa R$ 225,94.
const ings = [
  { id: 'margarina', name: 'Margarina', unit: 'g', package_size: 15000, package_cost: 162.62 },
  { id: 'mascavo', name: 'Açúcar mascavo', unit: 'g', package_size: 1000, package_cost: 6.5 },
  { id: 'refinado', name: 'Açúcar refinado', unit: 'g', package_size: 1000, package_cost: 3.85 },
  { id: 'baunilha', name: 'Essência de baunilha', unit: 'ml', package_size: 960, package_cost: 12.62 },
  { id: 'ninho', name: 'Leite ninho', unit: 'g', package_size: 25000, package_cost: 757.19 },
  { id: 'ovo', name: 'Ovo', unit: 'un', package_size: 30, package_cost: 15 },
  { id: 'gotas', name: 'Gotas ao leite', unit: 'g', package_size: 2005, package_cost: 61.06 },
  { id: 'farinha', name: 'Farinha', unit: 'g', package_size: 5000, package_cost: 26.9 },
  { id: 'bicarbonato', name: 'Bicarbonato', unit: 'g', package_size: 1000, package_cost: 12.9 },
  { id: 'fermento', name: 'Fermento', unit: 'g', package_size: 2000, package_cost: 54.94 },
  { id: 'massa', name: 'Massa tradicional ao leite', unit: 'g', package_size: 18786, package_cost: 0 },
];
const qty: Record<string, number> = { margarina: 3000, mascavo: 2000, refinado: 2000, baunilha: 130, ninho: 2280, ovo: 36, gotas: 1500, farinha: 6100, bicarbonato: 135, fermento: 135 };
const items = Object.entries(qty).map(([ingredient_id, quantity]) => ({ preparation_id: 'massa', ingredient_id, quantity }));
const massa = ings[ings.length - 1];

describe('Massas e recheios (produtos secundários)', () => {
  it('o custo da batelada é a soma dos insumos: R$ 225,94 e R$ 12,03 por quilo', () => {
    expect(preparationSummary(massa, items, ings)).toMatchObject({ items: 10, batchCost: 225.94, perThousand: 12.03, complete: true });
    expect(withPreparationCosts(ings, items).find(i => i.id === 'massa')?.package_cost).toBeCloseTo(225.9374, 3);
  });
  it('quando o preço de um insumo muda, o custo da massa muda junto', () => {
    const dearer = ings.map(i => (i.id === 'ovo' ? { ...i, package_cost: 30 } : i));
    expect(preparationSummary(massa, items, dearer).batchCost).toBe(243.94);
  });
  it('insumos comprados mantêm o próprio preço e preparo sem insumos custa zero', () => {
    expect(withPreparationCosts(ings, items).find(i => i.id === 'ovo')?.package_cost).toBe(15);
    expect(preparationSummary(massa, [], ings)).toMatchObject({ items: 0, batchCost: 0, perThousand: 0, complete: false });
  });
  it('insumo sem quantidade ou arquivado deixa o preparo incompleto', () => {
    expect(preparationSummary(massa, [{ preparation_id: 'massa', ingredient_id: 'ovo', quantity: 0 }], ings).complete).toBe(false);
    expect(preparationSummary(massa, [{ preparation_id: 'massa', ingredient_id: 'arquivado', quantity: 10 }], ings).complete).toBe(false);
  });
  it('cookie de 70 g de massa custa R$ 0,8419 e consome os insumos na proporção da batelada', () => {
    const priced = withPreparationCosts(ings, items);
    const cookie = { product_id: 'cookie', yield_units: 1, items: [{ ingredient_id: 'massa', quantity: 70 }] };
    expect(recipeCost(cookie, priced).perUnit).toBe(0.8419);
    const expanded = expandPreparations(cookie.items, ings, items);
    expect(expanded.find(i => i.ingredient_id === 'farinha')?.quantity).toBe(22.7297);
    expect(expanded.some(i => i.ingredient_id === 'massa')).toBe(false);
    expect(recipeCost({ ...cookie, items: expanded }, priced).perUnit).toBe(0.8419);
  });
  it('soma o mesmo insumo vindo do preparo e da própria ficha', () => {
    const expanded = expandPreparations([{ ingredient_id: 'massa', quantity: 18786 }, { ingredient_id: 'farinha', quantity: 100 }], ings, items);
    expect(expanded.find(i => i.ingredient_id === 'farinha')?.quantity).toBe(6200);
  });
});
