/** Regras de custo de entregadores (fixo + por entrega). Não geram lançamentos financeiros. */
export interface RunCost { fixed_amount: number; per_delivery_amount: number; deliveries: number; extras?: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Total do acerto: fixo do dia + entregas × valor por entrega + extras (pode ser negativo, ex.: desconto). */
export function runTotal(r: RunCost): number {
  return r2(Number(r.fixed_amount || 0) + Number(r.deliveries || 0) * Number(r.per_delivery_amount || 0) + Number(r.extras || 0));
}

/** Custo médio por entrega; null quando não houve entregas. */
export function costPerDelivery(r: RunCost): number | null {
  return r.deliveries > 0 ? r2(runTotal(r) / r.deliveries) : null;
}

/** Normaliza o código/SKU para comparação (sem espaços nas pontas, maiúsculo). */
export function normalizeSku(code: string | null | undefined): string {
  return String(code ?? '').trim().toUpperCase();
}

/** Retorna true se o código já está em uso por outro produto ativo. */
export function skuTaken(code: string, products: { id: string; code: string | null; active: boolean }[], selfId?: string): boolean {
  const n = normalizeSku(code);
  return !!n && products.some(p => p.active && p.id !== selfId && normalizeSku(p.code) === n);
}
