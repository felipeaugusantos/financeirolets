// Estoque de insumos da fábrica. Operacional: nunca lança no financeiro.
import type { Recipe } from './factoryRules';

export interface StockMovement { ingredient_id: string; kind: 'entrada' | 'saida' | 'ajuste' | string; quantity: number }
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Entrada soma, saída subtrai, ajuste soma com o próprio sinal. */
export const movementDelta = (m: StockMovement) => (m.kind === 'entrada' ? Math.abs(Number(m.quantity)) : m.kind === 'saida' ? -Math.abs(Number(m.quantity)) : Number(m.quantity));

export function stockBalances(movements: StockMovement[]) {
  const map = new Map<string, number>();
  movements.forEach(m => map.set(m.ingredient_id, r4((map.get(m.ingredient_id) ?? 0) + movementDelta(m))));
  return map;
}

/** 'zerado' quando ≤ 0, 'baixo' quando abaixo do mínimo, senão 'ok'. */
export function stockStatus(balance: number, minStock: number): 'zerado' | 'baixo' | 'ok' {
  if (balance <= 0) return 'zerado';
  if (balance < Number(minStock || 0)) return 'baixo';
  return 'ok';
}

/** Insumos consumidos por uma fornada: receita × (cookies produzidos + perdidos) ÷ rendimento. */
export function batchConsumption(recipe: Recipe | undefined, produced: number, lost: number) {
  if (!recipe) return [];
  const y = Number(recipe.yield_units) > 0 ? Number(recipe.yield_units) : 1;
  const factor = (Number(produced) + Number(lost)) / y;
  return recipe.items.map(it => ({ ingredient_id: it.ingredient_id, quantity: r4(Number(it.quantity) * factor) })).filter(x => x.quantity > 0);
}

export type PurchaseLevel = 'ruptura' | 'urgente' | 'atencao';
export interface PurchaseInput { id: string; name: string; unit: string; package_size: number; package_cost: number; min_stock?: number }
export interface PurchaseSuggestion { id: string; name: string; unit: string; balance: number; minStock: number; deficit: number; packages: number; quantity: number; cost: number; level: PurchaseLevel; daysLeft: number | null }

/** Compra sugerida para repor o mínimo, em embalagens inteiras. Só planejamento: nunca lança no financeiro. */
export function purchaseSuggestions(items: PurchaseInput[], balances: Map<string, number>, consumption30d: Map<string, number> = new Map()): PurchaseSuggestion[] {
  const order: Record<PurchaseLevel, number> = { ruptura: 0, urgente: 1, atencao: 2 };
  return items.flatMap(i => {
    const min = Number(i.min_stock ?? 0), bal = balances.get(i.id) ?? 0;
    if (!(min > 0) || bal >= min) return [];
    const deficit = r4(min - bal), size = Number(i.package_size) > 0 ? Number(i.package_size) : 1;
    const packages = Math.ceil(deficit / size);
    const daily = (consumption30d.get(i.id) ?? 0) / 30;
    const level: PurchaseLevel = bal <= 0 ? 'ruptura' : bal < min / 2 ? 'urgente' : 'atencao';
    return [{ id: i.id, name: i.name, unit: i.unit, balance: bal, minStock: min, deficit, packages, quantity: r4(packages * size), cost: Math.round(packages * Number(i.package_cost || 0) * 100) / 100, level, daysLeft: daily > 0 ? Math.max(0, Math.floor(bal / daily)) : null }];
  }).sort((a, b) => order[a.level] - order[b.level] || a.name.localeCompare(b.name));
}
