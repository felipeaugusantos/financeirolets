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
