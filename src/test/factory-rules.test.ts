import { describe, it, expect } from 'vitest';
import { recipeCost, productionPlan, productPackageCost, orderLinesTotals } from '@/lib/factoryRules';

const ings = [
  { id: 'farinha', name: 'Farinha', unit: 'g', package_size: 1000, package_cost: 5 },
  { id: 'choc', name: 'Chocolate', unit: 'g', package_size: 1000, package_cost: 40 },
];
const recipe = { product_id: 'trad', yield_units: 20, items: [{ ingredient_id: 'farinha', quantity: 1000 }, { ingredient_id: 'choc', quantity: 500 }] };

describe('Ficha técnica', () => {
  it('custo da receita e por unidade', () => {
    expect(recipeCost(recipe, ings)).toMatchObject({ total: 25, perUnit: 1.25 });
  });
  it('soma a previsão das unidades e calcula ingredientes e embalagens a comprar', () => {
    const p = productionPlan([{ unit_id: 'a', product_id: 'trad', quantity: 30 }, { unit_id: 'b', product_id: 'trad', quantity: 20 }, { unit_id: 'a', product_id: 'x', quantity: 5 }], [recipe], ings);
    expect(p.products.find(x => x.product_id === 'trad')).toMatchObject({ units: 50, batches: 2.5, cost: 62.5 });
    expect(p.products.find(x => x.product_id === 'x')?.missingRecipe).toBe(true);
    expect(p.shopping.find(s => s.ingredient_id === 'farinha')).toMatchObject({ quantity: 2500, packages: 3, cost: 12.5 });
    expect(p.totalCost).toBe(62.5);
  });
});

describe('Pedido com produtos', () => {
  it('custo da caixa vem da ficha técnica', () => {
    expect(productPackageCost({ id: 'trad', cookies_per_package: 6 }, [recipe], ings)).toBe(7.5);
    expect(productPackageCost({ id: 'sem', cookies_per_package: 6 }, [recipe], ings)).toBeNull();
  });
  it('soma caixas, cookies, total e margem', () => {
    expect(orderLinesTotals([{ packages: 10, cookies_per_package: 6, unit_price: 30, unit_cost: 7.5 }, { packages: 2, cookies_per_package: 12, unit_price: 50, unit_cost: 15 }]))
      .toEqual({ boxes: 12, cookies: 84, total: 400, cost: 105, margin: 295, marginPct: 73.75 });
  });
});

import { purchaseToIngredient } from '@/lib/factoryRules';
describe('Custo real pela compra', () => {
  it('conta de R$ 250 por 50 kg de farinha = R$ 0,005 por grama', () => {
    expect(purchaseToIngredient(250, 50000)).toEqual({ package_size: 50000, package_cost: 250, costPerUnit: 0.005 });
    expect(purchaseToIngredient(250, 0)).toBeNull();
  });
});

import { batchRealCost, batchesSummary } from '@/lib/factoryRules';
describe('Fornadas', () => {
  const lossIngredients = [{ id: 'f', name: 'Farinha', unit: 'g', package_size: 1000, package_cost: 100 }];
  const lossRecipe = { product_id: 'p', yield_units: 100, loss_pct: 10, items: [{ ingredient_id: 'f', quantity: 1000 }] };
  it('R$100 por 100 cookies com 10% esperado e 90 bons + 10 perdidos custa R$100, não R$111,11', () => {
    const c = recipeCost(lossRecipe, lossIngredients);
    expect(c.perUnit).toBe(1.1111);
    expect(batchRealCost(c.perProducedUnit, 90, 10)).toEqual({ total: 100, perGoodUnit: 1.1111 });
  });
  it('usa perdas reais diferentes das esperadas sem aumentar o custo bruto', () => {
    const c = recipeCost(lossRecipe, lossIngredients);
    expect(batchRealCost(c.perProducedUnit, 80, 20)).toEqual({ total: 100, perGoodUnit: 1.25 });
    expect(batchRealCost(c.perProducedUnit, 100, 0)).toEqual({ total: 100, perGoodUnit: 1 });
    expect(batchRealCost(c.perProducedUnit, 0, 100)).toEqual({ total: 100, perGoodUnit: 0 });
  });
  it('inclui mão de obra e indiretos uma vez e mantém a precisão antes de arredondar o total', () => {
    const c = recipeCost({ ...lossRecipe, yield_units: 300, labor_cost: 20, overhead_cost: 10 }, lossIngredients);
    expect(batchRealCost(c.perProducedUnit, 270, 30)).toEqual({ total: 130, perGoodUnit: 0.4815 });
  });
  it('planeja uma receita de R$100 e 1000g para entregar 90 bons com 10% de perda esperada', () => {
    const p = productionPlan([{ unit_id: 'a', product_id: 'p', quantity: 90 }], [lossRecipe], lossIngredients);
    expect(p.products[0]).toMatchObject({ units: 90, batches: 1, cost: 100 });
    expect(p.shopping[0]).toMatchObject({ quantity: 1000, cost: 100 });
    expect(p.totalCost).toBe(100);
  });
  it('custo previsto por embalagem considera a perda esperada uma vez', () => {
    expect(productPackageCost({ id: 'p', cookies_per_package: 9 }, [lossRecipe], lossIngredients)).toBe(10);
    expect(productPackageCost({ id: 'p', cookies_per_package: 9 }, [{ ...lossRecipe, labor_cost: 20, overhead_cost: 10 }], lossIngredients)).toBe(13);
  });
  it('resumo recebe o custo corrigido sem cobrar novamente as perdas', () => {
    const cost = batchRealCost(recipeCost(lossRecipe, lossIngredients).perProducedUnit, 90, 10);
    expect(batchesSummary([{ status: 'concluida', produced_units: 90, lost_units: 10, real_cost: cost.total, planned_units: 90 }]))
      .toMatchObject({ cost: 100, perUnit: 1.1111, lossPct: 10 });
  });
  it('custo real conta as perdas e divide pelos cookies bons', () => {
    expect(batchRealCost(1.25, 90, 10)).toEqual({ total: 125, perGoodUnit: 1.3889 });
  });
  it('resumo só soma fornadas concluídas', () => {
    expect(batchesSummary([
      { status: 'concluida', produced_units: 90, lost_units: 10, real_cost: 125, planned_units: 100 },
      { status: 'produzindo', produced_units: 0, lost_units: 0, real_cost: 0, planned_units: 50 },
    ])).toEqual({ done: 1, open: 1, produced: 90, lost: 10, cost: 125, lossPct: 10, perUnit: 1.3889 });
  });
});

import { recipeCatalog, recipeStatus, marginLevel, canReceiveCopy, recipeCopy } from '@/lib/factoryRules';
describe('Visão geral das fichas', () => {
  it('margem saudável a partir de 60%, atenção de 40% a 60%, baixa abaixo de 40%', () => {
    expect([60, 59.99, 40, 39.99].map(marginLevel)).toEqual(['boa', 'atencao', 'atencao', 'baixa']);
  });
  it('situação: sem ficha, incompleta (sem ingredientes, sem quantidade ou insumo arquivado) e pronta', () => {
    expect(recipeStatus(undefined, ings)).toBe('sem_ficha');
    expect(recipeStatus({ ...recipe, items: [] }, ings)).toBe('incompleta');
    expect(recipeStatus({ ...recipe, items: [{ ingredient_id: 'farinha', quantity: 0 }] }, ings)).toBe('incompleta');
    expect(recipeStatus({ ...recipe, items: [{ ingredient_id: 'arquivado', quantity: 10 }] }, ings)).toBe('incompleta');
    expect(recipeStatus(recipe, ings)).toBe('pronta');
  });
  it('calcula custo da embalagem e margem sobre o preço de venda', () => {
    const rows = recipeCatalog([
      { id: 'trad', name: 'Tradicional', cookies_per_package: 6, price: 30 },
      { id: 'sem', name: 'Sem ficha', cookies_per_package: 6, price: 30 },
    ], [recipe], ings);
    expect(rows[0]).toMatchObject({ status: 'pronta', goodYield: 20, perUnit: 1.25, packageCost: 7.5, marginPct: 75, margin: 'boa' });
    expect(rows[1]).toMatchObject({ status: 'sem_ficha', perUnit: null, packageCost: null, marginPct: null, margin: null });
  });
  it('não mostra margem sem preço de venda nem com ficha incompleta', () => {
    expect(recipeCatalog([{ id: 'trad', name: 'T', cookies_per_package: 6, price: 0 }], [recipe], ings)[0].marginPct).toBeNull();
    expect(recipeCatalog([{ id: 'trad', name: 'T', cookies_per_package: 6, price: 30 }], [{ ...recipe, items: [{ ingredient_id: 'farinha', quantity: 0 }] }], ings)[0]).toMatchObject({ status: 'incompleta', marginPct: null });
  });
  it('duplicar copia tudo e só para produto sem ingredientes na ficha', () => {
    const src = { ...recipe, labor_cost: 3, overhead_cost: 2, loss_pct: 5 };
    expect(recipeCopy(src)).toEqual({ yield_units: 20, labor_cost: 3, overhead_cost: 2, loss_pct: 5, items: recipe.items });
    expect(canReceiveCopy(undefined)).toBe(true);
    expect(canReceiveCopy({ ...recipe, items: [] })).toBe(true);
    expect(canReceiveCopy(recipe)).toBe(false);
  });
});

import { parsePriceInput } from '@/lib/factoryRules';
describe('parsePriceInput', () => {
  it('aceita vírgula, ponto de milhar e R$', () => {
    expect(parsePriceInput('12,50')).toBe(12.5);
    expect(parsePriceInput('1.234,56')).toBe(1234.56);
    expect(parsePriceInput('12.5')).toBe(12.5);
    expect(parsePriceInput('R$ 8')).toBe(8);
    expect(parsePriceInput('0')).toBe(0);
  });
  it('recusa vazio, texto e negativo em vez de gravar preço nulo', () => {
    for (const v of ['', '  ', 'abc', '-5', '12,5 kg']) expect(parsePriceInput(v)).toBeNull();
  });
});

import { parsePackageSizeInput } from '@/lib/factoryRules';
describe('parsePackageSizeInput', () => {
  it('aceita milhar com ponto e decimal com vírgula ou ponto', () => {
    expect(parsePackageSizeInput('1000')).toBe(1000);
    expect(parsePackageSizeInput('1.000')).toBe(1000);
    expect(parsePackageSizeInput('25.000')).toBe(25000);
    expect(parsePackageSizeInput('2,5')).toBe(2.5);
    expect(parsePackageSizeInput('2.5')).toBe(2.5);
  });
  it('recusa zero, vazio e texto — o custo por medida divide pelo tamanho', () => {
    for (const v of ['', '0', 'abc', '-1', '500 g']) expect(parsePackageSizeInput(v)).toBeNull();
  });
});

import { withPreparationCosts, preparationSummary, type Ingredient } from '@/lib/factoryRules';
describe('Preparos com custo não confiável', () => {
  const base: Ingredient[] = [
    { id: 'a', name: 'A', unit: 'g', package_size: 1000, package_cost: 10 },
    { id: 'p1', name: 'Massa', unit: 'g', package_size: 2000, package_cost: 0 },
    { id: 'p2', name: 'Recheio', unit: 'g', package_size: 1000, package_cost: 0 },
  ];
  const prodRecipe = (id: string) => ({ product_id: 'x', yield_units: 10, items: [{ ingredient_id: id, quantity: 100 }] });

  it('preparo válido: custo calculado e sem alerta', () => {
    const out = withPreparationCosts(base, [{ preparation_id: 'p1', ingredient_id: 'a', quantity: 1000 }]);
    const p1 = out.find(i => i.id === 'p1')!;
    expect(p1.package_cost).toBe(10);
    expect(p1.cost_issue).toBe(false);
    expect(recipeStatus(prodRecipe('p1'), out)).toBe('pronta');
  });

  it('ciclo entre preparos marca cost_issue e deixa a ficha incompleta', () => {
    const items = [
      { preparation_id: 'p1', ingredient_id: 'p2', quantity: 100 },
      { preparation_id: 'p2', ingredient_id: 'p1', quantity: 100 },
    ];
    const out = withPreparationCosts(base, items);
    expect(out.find(i => i.id === 'p1')!.cost_issue).toBe(true);
    expect(out.find(i => i.id === 'p2')!.cost_issue).toBe(true);
    expect(recipeStatus(prodRecipe('p1'), out)).toBe('incompleta');
    expect(preparationSummary(out[1], items, out)).toMatchObject({ costIssue: true, complete: false });
  });

  it('componente ausente (arquivado) marca cost_issue', () => {
    const out = withPreparationCosts(base, [{ preparation_id: 'p1', ingredient_id: 'sumiu', quantity: 5 }]);
    expect(out.find(i => i.id === 'p1')!.cost_issue).toBe(true);
  });

  it('componente com tamanho de embalagem zero marca cost_issue', () => {
    const zero = base.map(i => (i.id === 'a' ? { ...i, package_size: 0 } : i));
    const out = withPreparationCosts(zero, [{ preparation_id: 'p1', ingredient_id: 'a', quantity: 5 }]);
    expect(out.find(i => i.id === 'p1')!.cost_issue).toBe(true);
  });

  it('cadeia acima de 5 níveis marca cost_issue no topo', () => {
    const ids = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
    const chain: Ingredient[] = ids.map(id => ({ id, name: id, unit: 'g', package_size: 100, package_cost: 5 }));
    const items = ids.slice(0, -1).map((id, k) => ({ preparation_id: id, ingredient_id: ids[k + 1], quantity: 10 }));
    expect(withPreparationCosts(chain, items).find(i => i.id === 'n0')!.cost_issue).toBe(true);
  });

  it('a ficha só fica incompleta pelo preparo problemático, não por outros', () => {
    const out = withPreparationCosts(base, [{ preparation_id: 'p1', ingredient_id: 'a', quantity: 1000 }, { preparation_id: 'p2', ingredient_id: 'sumiu', quantity: 1 }]);
    expect(recipeStatus(prodRecipe('p1'), out)).toBe('pronta');
    expect(recipeStatus(prodRecipe('p2'), out)).toBe('incompleta');
  });
});

import { preparationGoodYield, expandPreparations } from '@/lib/factoryRules';
describe('perda do preparo', () => {
  // Massa: 10 kg de insumos a R$ 100 no total → batelada de 1000 g.
  const base: Ingredient[] = [
    { id: 'a', name: 'Insumo', unit: 'g', package_size: 1000, package_cost: 100 },
    { id: 'massa', name: 'Massa', unit: 'g', package_size: 1000, package_cost: 0 },
  ];
  const parts = [{ preparation_id: 'massa', ingredient_id: 'a', quantity: 1000 }];
  const withLoss = (loss: number) => base.map(i => (i.id === 'massa' ? { ...i, loss_pct: loss } : i));

  it('sem perda nada muda', () => {
    const m = withPreparationCosts(withLoss(0), parts).find(i => i.id === 'massa')!;
    expect(m.package_cost).toBe(100);
    expect(preparationSummary(m, parts, withLoss(0))).toMatchObject({ batchCost: 100, perUnit: 0.1, lossPct: 0, goodYield: 1000 });
  });
  it('perda de 20% divide o custo só pelo rendimento aproveitável', () => {
    const list = withLoss(20);
    const m = withPreparationCosts(list, parts).find(i => i.id === 'massa')!;
    expect(m.package_cost).toBe(125); // custo por medida = 125 ÷ 1000 = 0,125 (antes 0,10)
    expect(preparationGoodYield(m)).toBe(800);
    const s = preparationSummary(list[1], parts, list);
    expect(s).toMatchObject({ batchCost: 100, perUnit: 0.125, lossPct: 20, goodYield: 800 });
    expect(recipeCost({ product_id: 'x', yield_units: 1, items: [{ ingredient_id: 'massa', quantity: 100 }] }, withPreparationCosts(list, parts)).total).toBe(12.5);
  });
  it('a lista de compras e o estoque consomem mais insumo por grama aproveitável', () => {
    const out = expandPreparations([{ ingredient_id: 'massa', quantity: 800 }], withLoss(20), parts);
    expect(out).toEqual([{ ingredient_id: 'a', quantity: 1000 }]); // 800 g aproveitáveis = batelada inteira de insumos
    expect(expandPreparations([{ ingredient_id: 'massa', quantity: 800 }], withLoss(0), parts)).toEqual([{ ingredient_id: 'a', quantity: 800 }]);
  });
  it('preparo dentro de outro respeita a perda do interno', () => {
    const items = [...parts, { preparation_id: 'bolo', ingredient_id: 'massa', quantity: 500 }];
    const list: Ingredient[] = [...withLoss(20), { id: 'bolo', name: 'Bolo', unit: 'g', package_size: 500, package_cost: 0 }];
    const bolo = withPreparationCosts(list, items).find(i => i.id === 'bolo')!;
    expect(bolo.package_cost).toBe(62.5); // 500 g de massa × R$ 0,125/g
    expect(expandPreparations([{ ingredient_id: 'bolo', quantity: 500 }], list, items)).toEqual([{ ingredient_id: 'a', quantity: 625 }]);
  });
  it('perda fora de 0–99% é limitada: nunca zera o rendimento', () => {
    expect(preparationGoodYield({ package_size: 1000, loss_pct: 150 })).toBeCloseTo(10, 6);
    expect(preparationGoodYield({ package_size: 1000, loss_pct: -5 })).toBe(1000);
  });
});
