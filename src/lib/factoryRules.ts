// Ficha técnica, sugestão de produção e custo de pedidos. Só planejamento: não lança no financeiro.
/** loss_pct: perda esperada da batelada de um preparo (%); o rendimento aproveitável é package_size × (1 − perda). cost_issue: o custo do preparo não é confiável (ciclo, profundidade acima do limite ou componente ausente/sem tamanho); preenchido por withPreparationCosts. */
export interface Ingredient { id: string; name: string; unit: string; package_size: number; package_cost: number; cost_issue?: boolean; loss_pct?: number }
export interface RecipeItem { ingredient_id: string; quantity: number }
export interface Recipe { product_id: string; yield_units: number; items: RecipeItem[]; labor_cost?: number; overhead_cost?: number; loss_pct?: number }
export interface Forecast { unit_id: string; product_id: string; quantity: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Custo de 1 unidade de medida do ingrediente (ex.: R$ por grama). */
/** Lê um preço digitado no padrão brasileiro ou com ponto ("12,50", "1.234,56", "12.5", "R$ 8"); null quando vazio, inválido ou negativo. */
export function parsePriceInput(text: string): number | null {
  const t = String(text ?? '').replace(/R\$/gi, '').replace(/\s/g, '');
  if (!t || !/^\d[\d.,]*$/.test(t)) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
/** Lê o tamanho de embalagem digitado ("1000", "1.000", "2,5", "2.5"); null quando vazio, inválido ou não maior que zero. */
export function parsePackageSizeInput(text: string): number | null {
  const t = String(text ?? '').replace(/\s/g, '');
  if (!t || !/^\d[\d.,]*$/.test(t)) return null;
  const n = Number(t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : null;
}
export const ingredientCostPerUnit = (i: Ingredient) => (Number(i.package_size) > 0 ? Number(i.package_cost) / Number(i.package_size) : 0);

/** Custo da receita: perUnit considera perdas esperadas; perProducedUnit usa rendimento bruto para perdas reais. */
export function recipeCost(recipe: Recipe, ingredients: Ingredient[]) {
  const map = new Map(ingredients.map(i => [i.id, i]));
  const total = recipe.items.reduce((s, it) => { const ing = map.get(it.ingredient_id); return s + (ing ? ingredientCostPerUnit(ing) * Number(it.quantity) : 0); }, 0);
  const labor = Number(recipe.labor_cost ?? 0), overhead = Number(recipe.overhead_cost ?? 0);
  const loss = Math.min(Math.max(Number(recipe.loss_pct ?? 0), 0), 99);
  const grossYield = Number(recipe.yield_units) > 0 ? Number(recipe.yield_units) : 1;
  const y = grossYield * (1 - loss / 100);
  const all = total + labor + overhead;
  return { total: r2(all), perUnit: r4(all / y), perProducedUnit: all / grossYield, ingredients: r2(total), labor: r2(labor), overhead: r2(overhead), goodYield: r2(y) };
}

/** Soma a previsão por produto, calcula receitas necessárias e ingredientes a separar/comprar. */
export function productionPlan(forecasts: Forecast[], recipes: Recipe[], ingredients: Ingredient[]) {
  const byProduct = new Map<string, number>();
  forecasts.forEach(f => byProduct.set(f.product_id, (byProduct.get(f.product_id) ?? 0) + Number(f.quantity)));
  const recipeMap = new Map(recipes.map(r => [r.product_id, r]));
  const needs = new Map<string, number>();
  const products = [...byProduct].map(([product_id, units]) => {
    const rec = recipeMap.get(product_id);
    if (!rec) return { product_id, units, batches: 0, cost: 0, missingRecipe: true };
    const cost = recipeCost(rec, ingredients);
    const batches = units / cost.goodYield;
    rec.items.forEach(it => needs.set(it.ingredient_id, (needs.get(it.ingredient_id) ?? 0) + Number(it.quantity) * batches));
    return { product_id, units, batches: r2(batches), cost: r2(cost.total * batches), missingRecipe: false };
  });
  const map = new Map(ingredients.map(i => [i.id, i]));
  const shopping = [...needs].map(([ingredient_id, qty]) => {
    const ing = map.get(ingredient_id);
    const packages = ing && Number(ing.package_size) > 0 ? Math.ceil(r4(qty / Number(ing.package_size))) : 0;
    return { ingredient_id, name: ing?.name ?? '—', unit: ing?.unit ?? '', quantity: r2(qty), packages, cost: r2(ing ? ingredientCostPerUnit(ing) * qty : 0) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { products, shopping, totalCost: r2(products.reduce((s, p) => s + p.cost, 0)) };
}

/** Custo de fábrica de 1 embalagem do produto: custo por cookie da ficha × cookies por embalagem. */
export function productPackageCost(product: { id: string; cookies_per_package: number }, recipes: Recipe[], ingredients: Ingredient[]) {
  const rec = recipes.find(r => r.product_id === product.id);
  if (!rec) return null;
  return r2(recipeCost(rec, ingredients).perUnit * Number(product.cookies_per_package || 1));
}

export interface OrderLine { packages: number; cookies_per_package: number; unit_price: number; unit_cost: number }
/** Totais do pedido a partir das linhas: caixas, cookies, valor, custo de fábrica e margem. */
export function orderLinesTotals(lines: OrderLine[]) {
  const boxes = lines.reduce((s, l) => s + Number(l.packages), 0);
  const cookies = lines.reduce((s, l) => s + Number(l.packages) * Number(l.cookies_per_package), 0);
  const total = r2(lines.reduce((s, l) => s + Number(l.packages) * Number(l.unit_price), 0));
  const cost = r2(lines.reduce((s, l) => s + Number(l.packages) * Number(l.unit_cost), 0));
  return { boxes, cookies, total, cost, margin: r2(total - cost), marginPct: total ? r2(((total - cost) / total) * 100) : 0 };
}

/** Custo real a partir de uma compra do Contas a Pagar: valor pago ÷ quantidade comprada (na medida do ingrediente). */
export function purchaseToIngredient(amount: number, quantityBought: number) {
  if (!(quantityBought > 0) || !(amount >= 0)) return null;
  return { package_size: quantityBought, package_cost: r2(amount), costPerUnit: r4(amount / quantityBought) };
}

/** Demanda dos pedidos para a fornada: cookies por unidade e produto (caixas × cookies por caixa). */
export function ordersDemand(orders: { unit_id: string; items: { product_id: string; packages: number; cookies_per_package: number }[] }[]): Forecast[] {
  const map = new Map<string, Forecast>();
  orders.forEach(o => o.items.forEach(it => {
    const k = `${o.unit_id}|${it.product_id}`;
    const f = map.get(k) ?? { unit_id: o.unit_id, product_id: it.product_id, quantity: 0 };
    f.quantity += Number(it.packages) * Number(it.cookies_per_package);
    map.set(k, f);
  }));
  return [...map.values()];
}

/** Custo real: custo por unidade bruta × (boas + perdidas); perdas esperadas não são reaplicadas. */
export function batchRealCost(perProducedUnit: number, produced: number, lost: number) {
  const total = r2(perProducedUnit * (Number(produced) + Number(lost)));
  return { total, perGoodUnit: Number(produced) > 0 ? r4(total / Number(produced)) : 0 };
}

/** Resumo das fornadas: produzido, perdas, custo e % de perda (só concluídas contam). */
export function batchesSummary(batches: { status: string; produced_units: number; lost_units: number; real_cost: number; planned_units: number }[]) {
  const done = batches.filter(b => b.status === 'concluida');
  const produced = done.reduce((s, b) => s + Number(b.produced_units), 0);
  const lost = done.reduce((s, b) => s + Number(b.lost_units), 0);
  const cost = r2(done.reduce((s, b) => s + Number(b.real_cost), 0));
  return { done: done.length, open: batches.filter(b => b.status === 'planejada' || b.status === 'produzindo').length, produced, lost, cost,
    lossPct: produced + lost ? r2((lost / (produced + lost)) * 100) : 0, perUnit: produced ? r4(cost / produced) : 0 };
}

/** Faixas de margem bruta do produto (definidas pelo negócio): saudável a partir de 60%, atenção a partir de 40%. */
export const HEALTHY_MARGIN_PCT = 60;
export const ATTENTION_MARGIN_PCT = 40;
export type MarginLevel = 'boa' | 'atencao' | 'baixa';
export const marginLevel = (pct: number): MarginLevel => (pct >= HEALTHY_MARGIN_PCT ? 'boa' : pct >= ATTENTION_MARGIN_PCT ? 'atencao' : 'baixa');

export type RecipeStatus = 'pronta' | 'incompleta' | 'sem_ficha';
/** Pronta: tem ingredientes, todos com quantidade e ainda ativos. Sem ingredientes ou com pendência = incompleta. */
export function recipeStatus(recipe: Recipe | undefined, ingredients: Ingredient[]): RecipeStatus {
  if (!recipe) return 'sem_ficha';
  const ids = new Set(ingredients.map(i => i.id));
  const withIssue = new Set(ingredients.filter(i => i.cost_issue).map(i => i.id));
  return recipe.items.length && recipe.items.every(it => Number(it.quantity) > 0 && ids.has(it.ingredient_id) && !withIssue.has(it.ingredient_id)) ? 'pronta' : 'incompleta';
}

export interface CatalogProduct { id: string; name: string; code?: string | null; cookies_per_package: number; price: number }
/** Visão geral das fichas: custo por cookie e por embalagem de cada produto; margem só para ficha pronta com preço. */
export function recipeCatalog(products: CatalogProduct[], recipes: Recipe[], ingredients: Ingredient[]) {
  const map = new Map(recipes.map(r => [r.product_id, r]));
  return products.map(p => {
    const rec = map.get(p.id);
    const status = recipeStatus(rec, ingredients);
    const cost = rec ? recipeCost(rec, ingredients) : null;
    const packageCost = cost ? r2(cost.perUnit * Number(p.cookies_per_package || 1)) : null;
    const price = Number(p.price) || 0;
    const marginPct = status === 'pronta' && packageCost !== null && price > 0 ? r2(((price - packageCost) / price) * 100) : null;
    return { product_id: p.id, name: p.name, code: p.code ?? null, status, goodYield: cost?.goodYield ?? null, perUnit: cost?.perUnit ?? null, packageCost, price, marginPct, margin: marginPct === null ? null : marginLevel(marginPct) };
  });
}
export type CatalogRow = ReturnType<typeof recipeCatalog>[number];

/** Só recebe uma cópia o produto sem ficha ou com ficha ainda sem ingredientes — duplicar nunca apaga uma ficha preenchida. */
export const canReceiveCopy = (recipe: Recipe | undefined) => !recipe || recipe.items.length === 0;
/** Cópia da ficha de origem: rendimento, custos, perda e todos os ingredientes com as mesmas quantidades. */
export function recipeCopy(source: Recipe) {
  return { yield_units: Number(source.yield_units), labor_cost: Number(source.labor_cost ?? 0), overhead_cost: Number(source.overhead_cost ?? 0), loss_pct: Number(source.loss_pct ?? 0),
    items: source.items.map(it => ({ ingredient_id: it.ingredient_id, quantity: Number(it.quantity) })) };
}

export interface PreparationItem { preparation_id: string; ingredient_id: string; quantity: number }
const MAX_PREPARATION_DEPTH = 5;
/** Perda do preparo limitada a 0–99%: 100% ou mais zeraria o rendimento aproveitável. */
const prepLoss = (i?: { loss_pct?: number }) => Math.min(Math.max(Number(i?.loss_pct ?? 0) || 0, 0), 99);
/** Rendimento aproveitável da batelada de um preparo: tamanho × (1 − perda). */
export const preparationGoodYield = (i: { package_size: number; loss_pct?: number }) => Number(i.package_size) * (1 - prepLoss(i) / 100);

/**
 * Preparos (massas e recheios): o custo da batelada é sempre a soma dos insumos que a compõem, nunca um valor digitado.
 * Devolve os ingredientes com o custo de cada preparo calculado; o tamanho da embalagem do preparo é o rendimento da batelada.
 */
export function withPreparationCosts<T extends Ingredient>(ingredients: T[], items: PreparationItem[]): T[] {
  const byId = new Map(ingredients.map(i => [i.id, i]));
  const byPrep = new Map<string, PreparationItem[]>();
  items.forEach(it => byPrep.set(it.preparation_id, [...(byPrep.get(it.preparation_id) ?? []), it]));
  // Custo da batelada + se algum ponto do caminho é inválido: ciclo, profundidade acima do limite, componente ausente ou sem tamanho.
  const batchCost = (id: string, depth: number, path: Set<string>): { cost: number; bad: boolean } => {
    const ing = byId.get(id);
    if (!ing) return { cost: 0, bad: true };
    const parts = byPrep.get(id);
    if (!parts) return { cost: Number(ing.package_cost), bad: false };
    if (depth >= MAX_PREPARATION_DEPTH || path.has(id)) return { cost: 0, bad: true };
    const next = new Set(path).add(id);
    let bad = false;
    const cost = parts.reduce((sum, p) => {
      const part = byId.get(p.ingredient_id);
      if (!part || !(Number(part.package_size) > 0)) { bad = true; return sum; }
      const sub = batchCost(part.id, depth + 1, next);
      if (sub.bad) bad = true;
      // Um preparo dentro de outro rende só a parte aproveitável da batelada dele.
      return sum + (sub.cost / (byPrep.has(part.id) ? preparationGoodYield(part) : Number(part.package_size))) * Number(p.quantity);
    }, 0);
    return { cost, bad };
  };
  return ingredients.map(i => {
    if (!byPrep.has(i.id)) return i;
    const { cost, bad } = batchCost(i.id, 0, new Set());
    // O custo da batelada se divide só pelo rendimento aproveitável: package_cost embute a perda, e o custo por medida (custo ÷ tamanho) fica certo.
    return { ...i, package_cost: r4(cost / (1 - prepLoss(i) / 100)), cost_issue: bad };
  });
}

/**
 * Troca cada preparo da ficha pelos insumos que o compõem, na proporção do rendimento da batelada,
 * para que compras e baixa de estoque usem só o que é comprado. O custo da ficha não muda.
 */
export function expandPreparations(items: RecipeItem[], ingredients: Ingredient[], prepItems: PreparationItem[]): RecipeItem[] {
  const byId = new Map(ingredients.map(i => [i.id, i]));
  const byPrep = new Map<string, PreparationItem[]>();
  prepItems.forEach(it => byPrep.set(it.preparation_id, [...(byPrep.get(it.preparation_id) ?? []), it]));
  const out = new Map<string, number>();
  const add = (id: string, quantity: number, depth: number) => {
    const parts = byPrep.get(id);
    const prep = byId.get(id);
    const batch = prep ? (parts ? preparationGoodYield(prep) : Number(prep.package_size)) : 0;
    if (!parts || !(batch > 0) || depth >= MAX_PREPARATION_DEPTH) { out.set(id, (out.get(id) ?? 0) + quantity); return; }
    parts.forEach(p => add(p.ingredient_id, (quantity * Number(p.quantity)) / batch, depth + 1));
  };
  items.forEach(it => add(it.ingredient_id, Number(it.quantity), 0));
  return [...out].map(([ingredient_id, quantity]) => ({ ingredient_id, quantity: r4(quantity) }));
}

/** Resumo de um preparo: custo da batelada, custo por medida e por quilo/litro, e se há insumo sem quantidade ou arquivado. */
export function preparationSummary(preparation: Ingredient, items: PreparationItem[], ingredients: Ingredient[]) {
  const mine = items.filter(it => it.preparation_id === preparation.id);
  const ids = new Set(ingredients.map(i => i.id));
  const costed = withPreparationCosts(ingredients, items).find(i => i.id === preparation.id);
  const loss = prepLoss(preparation);
  // Custo da batelada = soma dos insumos (package_cost já embute a perda).
  const batchCost = (costed?.package_cost ?? 0) * (1 - loss / 100);
  const batch = Number(preparation.package_size);
  const perUnit = batch > 0 && mine.length ? batchCost / (batch * (1 - loss / 100)) : 0;
  return { items: mine.length, batchCost: r2(mine.length ? batchCost : 0), perUnit, perThousand: r2(perUnit * 1000),
    lossPct: loss, goodYield: r2(batch * (1 - loss / 100)),
    costIssue: !!costed?.cost_issue,
    complete: mine.length > 0 && !costed?.cost_issue && mine.every(it => Number(it.quantity) > 0 && ids.has(it.ingredient_id)) };
}
