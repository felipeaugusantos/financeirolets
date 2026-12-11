import { describe, expect, it } from 'vitest';
import { expandPreparations, recipeCost, withPreparationCosts } from '@/lib/factoryRules';
import fixture from './fixtures/factory-final-products.json';

// Composições unitárias da aba Produtos Finais (11/02/26).
const ingredients = Object.entries(fixture.ingredientPrices).map(([id, package_cost]) => ({
  id, name: id, unit: 'g', package_size: 1, package_cost,
}));

describe('Etapa 3 — Produtos Finais', () => {
  for (const product of fixture.products) {
    it(`linha ${product.row}: custo da composição de ${product.sheetName}`, () => {
      const items = product.items.map(item => ({ ingredient_id: item.ingredientName, quantity: item.quantity }));
      expect(recipeCost({ product_id: String(product.row), yield_units: product.yieldUnits, items }, ingredients).perUnit)
        .toBe(product.expectedCost);
    });
  }

  it('pasta a R$ 599,90 gera brigadeiro a R$ 0,043239/g e cookie a R$ 1,9367', () => {
    const raw = [
      { id: 'condensado', name: 'Leite condensado', unit: 'g', package_size: 5000, package_cost: 70.91 },
      { id: 'margarina', name: 'Margarina', unit: 'g', package_size: 15000, package_cost: 162.62 },
      { id: 'creme', name: 'Creme de leite', unit: 'g', package_size: 200, package_cost: 2.69 },
      { id: 'pasta', name: 'Pasta de pistache', unit: 'g', package_size: 1200, package_cost: 599.90 },
      { id: 'brigadeiro', name: 'Brigadeiro', unit: 'g', package_size: 2786, package_cost: 0 },
      { id: 'white', name: 'Massa White', unit: 'g', package_size: 1, package_cost: fixture.ingredientPrices['MASSA TRADICIONAL WHITE'] },
    ];
    const parts = [
      { preparation_id: 'brigadeiro', ingredient_id: 'condensado', quantity: 2500 },
      { preparation_id: 'brigadeiro', ingredient_id: 'margarina', quantity: 180 },
      { preparation_id: 'brigadeiro', ingredient_id: 'creme', quantity: 600 },
      { preparation_id: 'brigadeiro', ingredient_id: 'pasta', quantity: 150 },
    ];
    const priced = withPreparationCosts(raw, parts);
    const recipe = { product_id: 'pistache', yield_units: 1, items: [
      { ingredient_id: 'white', quantity: 90 }, { ingredient_id: 'brigadeiro', quantity: 20 },
    ] };
    expect(recipeCost(recipe, priced).perUnit).toBe(1.9367);
    expect(recipeCost({ ...recipe, items: expandPreparations(recipe.items, raw, parts) }, priced).perUnit).toBe(1.9367);
    const higherPrice = withPreparationCosts(raw.map(i => i.id === 'pasta' ? { ...i, package_cost: 699.90 } : i), parts);
    expect(recipeCost(recipe, higherPrice).perUnit).toBe(2.0264);
  });

  it('o brownie unitário de 80 g é distinto do cookie brownie de 110 g', () => {
    expect(fixture.products.find(p => p.row === 50)?.items).toEqual([{ ingredientName: 'BROWNIE', quantity: 80 }]);
    expect(fixture.products.find(p => p.row === 37)?.items).toEqual([
      { ingredientName: 'MASSA BROWNIE', quantity: 90 },
      { ingredientName: 'BARRA CHOCOLATE MEIO AMARGO', quantity: 20 },
    ]);
  });
});