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
