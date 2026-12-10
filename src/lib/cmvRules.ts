/** CMV real × teórico a partir do extrato de insumos. Operacional: nunca lança no financeiro. */
export interface CmvMove { ingredient_id: string; movement_date: string; kind: string; quantity: number | string; unit_cost: number | null; batch_id: string | null }
export interface CmvIngredient { ingredient_id: string; teorico: number; real: number; desvio: number }
export interface CmvSummary {
  estoqueInicial: number; compras: number; estoqueFinal: number;
  /** Baixas das fornadas pela ficha técnica. */
  teorico: number;
  /** Estoque inicial + compras − estoque final. */
  real: number;
  desvio: number; desvioPct: number | null; byIngredient: CmvIngredient[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Valor do movimento com sinal de estoque: entrada soma, saída subtrai, ajuste leva o próprio sinal. */
export function movementValue(m: CmvMove, costNow: Map<string, number>) {
  const q = Number(m.quantity) || 0, cost = Number(m.unit_cost ?? costNow.get(m.ingredient_id) ?? 0);
  return (m.kind === 'entrada' ? Math.abs(q) : m.kind === 'saida' ? -Math.abs(q) : q) * cost;
}

/**
 * Teórico = só o que as fornadas baixaram. Real = tudo o que saiu do estoque no período:
 * fornadas + saídas manuais + faltas apuradas na contagem (ajustes negativos); sobras abatem.
 */
export function cmvSummary(moves: CmvMove[], costNow: Map<string, number>, from: string, to: string): CmvSummary {
  let estoqueInicial = 0, compras = 0, teorico = 0, outras = 0;
  const per = new Map<string, { teorico: number; real: number }>();
  for (const m of moves) {
    const v = movementValue(m, costNow);
    if (m.movement_date < from) { estoqueInicial += v; continue; }
    if (m.movement_date > to) continue;
    if (m.kind === 'entrada') { compras += v; continue; }
    const p = per.get(m.ingredient_id) ?? { teorico: 0, real: 0 };
    if (m.kind === 'saida' && m.batch_id) { teorico += -v; p.teorico += -v; } else outras += -v;
    p.real += -v;
    per.set(m.ingredient_id, p);
  }
  const real = teorico + outras, desvio = real - teorico;
  return {
    estoqueInicial: r2(estoqueInicial), compras: r2(compras), estoqueFinal: r2(estoqueInicial + compras - real),
    teorico: r2(teorico), real: r2(real), desvio: r2(desvio), desvioPct: teorico > 0 ? Math.round((desvio / teorico) * 1000) / 10 : null,
    byIngredient: [...per].map(([ingredient_id, p]) => ({ ingredient_id, teorico: r2(p.teorico), real: r2(p.real), desvio: r2(p.real - p.teorico) }))
      .filter(p => p.desvio !== 0).sort((a, b) => Math.abs(b.desvio) - Math.abs(a.desvio)),
  };
}

/** Quantidade digitada na contagem; vazio, texto ou negativo = não contado. */
export function parseCount(text: string | undefined): number | null {
  const t = (text ?? '').trim();
  if (!t) return null;
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Ajustes que levam o saldo do sistema ao contado. Itens não contados ou sem diferença ficam de fora. */
export function countAdjustments(counts: Record<string, string>, balances: Map<string, number>) {
  return Object.entries(counts).flatMap(([ingredient_id, text]) => {
    const counted = parseCount(text);
    if (counted === null) return [];
    const quantity = Math.round((counted - (balances.get(ingredient_id) ?? 0)) * 10000) / 10000;
    return quantity === 0 ? [] : [{ ingredient_id, quantity }];
  });
}
