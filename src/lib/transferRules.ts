/** Transferências fábrica → lojas: operacionais, nunca lançam no financeiro. */
export type TransferItem = { product_id: string; requested_qty: number; dispatched_qty: number | null; received_qty: number | null };
export type TransferStatus = 'solicitada' | 'despachada' | 'recebida' | 'cancelada';

const NEXT: Record<TransferStatus, TransferStatus[]> = {
  solicitada: ['despachada', 'cancelada'],
  despachada: ['recebida'],
  recebida: [],
  cancelada: [],
};
export const canMoveTo = (from: string, to: TransferStatus) => (NEXT[from as TransferStatus] ?? []).includes(to);

/** Quantidade enviada padrão = pedida; recebida padrão = enviada. */
export const defaultDispatch = (i: TransferItem) => i.dispatched_qty ?? i.requested_qty;
export const defaultReceipt = (i: TransferItem) => i.received_qty ?? defaultDispatch(i);

/** Diferenças por item: enviado vs pedido e recebido vs enviado. */
export function transferDivergences(items: TransferItem[]) {
  return items.flatMap(i => {
    const sent = i.dispatched_qty; const got = i.received_qty;
    const out: { product_id: string; kind: 'envio' | 'recebimento'; diff: number }[] = [];
    if (sent != null && sent !== i.requested_qty) out.push({ product_id: i.product_id, kind: 'envio', diff: sent - i.requested_qty });
    if (sent != null && got != null && got !== sent) out.push({ product_id: i.product_id, kind: 'recebimento', diff: got - sent });
    return out;
  });
}

export const totalQty = (items: TransferItem[], key: 'requested_qty' | 'dispatched_qty' | 'received_qty') =>
  items.reduce((s, i) => s + Number(i[key] ?? 0), 0);

export type ProductMovement = { product_id: string; unit_id: string | null; kind: string; quantity: number };
/** Saldo por produto e local (unit_id null = Fábrica): entrada soma, saída subtrai, ajuste soma com sinal. */
export function productBalances(movs: ProductMovement[]) {
  const map = new Map<string, number>();
  for (const m of movs) {
    const k = `${m.product_id}|${m.unit_id ?? ''}`;
    const q = Number(m.quantity);
    const delta = m.kind === 'saida' ? -Math.abs(q) : m.kind === 'entrada' ? Math.abs(q) : q;
    map.set(k, (map.get(k) ?? 0) + delta);
  }
  return map;
}
export const balanceKey = (productId: string, unitId: string | null) => `${productId}|${unitId ?? ''}`;

/** Margem padrão da fábrica sobre o custo da ficha ao "vender" para as lojas. Só gerencial. */
export const TRANSFER_MARKUP_PCT = 30;

export interface PricedTransfer { unit_id: string; status: string; dispatched_at: string | null; items: TransferItem[] }
/**
 * Valor do que a fábrica despachou no mês, por loja: a custo da ficha e a preço de transferência
 * (custo + margem). Produto sem ficha entra na quantidade e é contado em `semCusto`.
 */
export function transferPricing(transfers: PricedTransfer[], unitCost: Map<string, number>, markupPct: number, month: string) {
  const factor = 1 + Math.max(0, Number(markupPct) || 0) / 100;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const per = new Map<string, { quantidade: number; custo: number; semCusto: number }>();
  for (const t of transfers) {
    if (!t.dispatched_at || t.status === 'cancelada' || t.dispatched_at.slice(0, 7) !== month) continue;
    const row = per.get(t.unit_id) ?? { quantidade: 0, custo: 0, semCusto: 0 };
    for (const i of t.items) {
      const q = Number(i.dispatched_qty ?? 0);
      if (!(q > 0)) continue;
      row.quantidade += q;
      const c = unitCost.get(i.product_id);
      if (c && c > 0) row.custo += q * c; else row.semCusto += q;
    }
    per.set(t.unit_id, row);
  }
  const rows = [...per].map(([unit_id, r]) => {
    const custo = r2(r.custo), valor = r2(r.custo * factor);
    return { unit_id, quantidade: r.quantidade, semCusto: r.semCusto, custo, valor, margem: r2(valor - custo) };
  });
  const sum = (k: 'quantidade' | 'semCusto' | 'custo' | 'valor' | 'margem') => r2(rows.reduce((s, r) => s + r[k], 0));
  return { rows, total: { quantidade: sum('quantidade'), semCusto: sum('semCusto'), custo: sum('custo'), valor: sum('valor'), margem: sum('margem') } };
}
