// Funil de distribuição e vendas por canal (Saipos/iFood). Somente leitura do financeiro.
import { parseMoney, parseSheetDate } from '@/lib/ifoodSheet';

export const FUNNEL_STAGES = [
  { key: 'pendente', label: 'Demanda', next: 'em_producao' },
  { key: 'em_producao', label: 'Em produção', next: 'enviado' },
  { key: 'enviado', label: 'Em rota / entregue', next: null },
  { key: 'faturado', label: 'Faturado', next: null },
] as const;

type FunnelOrder = { status: string; total_amount: number; quantity_boxes: number; active?: boolean };
export function funnelSummary(orders: FunnelOrder[]) {
  const out: Record<string, { count: number; amount: number; boxes: number }> = {};
  for (const s of FUNNEL_STAGES) out[s.key] = { count: 0, amount: 0, boxes: 0 };
  for (const o of orders) {
    if (o.active === false || !out[o.status]) continue;
    const b = out[o.status];
    b.count++; b.amount = Math.round((b.amount + Number(o.total_amount || 0)) * 100) / 100; b.boxes += Number(o.quantity_boxes || 0);
  }
  return out;
}

export interface SaiposSale { externalId: string; soldAt: string | null; gross: number; discount: number; deliveryFee: number; net: number; payment: string | null; saleType: string | null; status: string | null }
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const AL: Record<string, string[]> = {
  id: ['pedido', 'n pedido', 'numero do pedido', 'id do pedido', 'codigo', 'id venda', 'venda'],
  date: ['data', 'data do pedido', 'data da venda', 'data/hora', 'data abertura'],
  gross: ['total', 'valor total', 'valor bruto', 'subtotal', 'total itens', 'valor'],
  discount: ['desconto', 'descontos'],
  delivery: ['taxa de entrega', 'entrega', 'frete'],
  net: ['total liquido', 'valor liquido', 'liquido', 'total pago'],
  payment: ['forma de pagamento', 'pagamento', 'formas de pagamento'],
  type: ['tipo', 'tipo de pedido', 'canal', 'origem'],
  status: ['status', 'situacao'],
};
export function parseSaiposSheet(rows: unknown[][]): SaiposSale[] {
  const h = rows.findIndex(r => { const c = r.map(norm); return c.some(x => AL.id.includes(x)) && c.some(x => AL.gross.includes(x)); });
  if (h < 0) return [];
  const head = rows[h].map(norm);
  const col = (k: string) => AL[k].map(a => head.indexOf(a)).find(i => i >= 0) ?? -1;
  const c = Object.fromEntries(Object.keys(AL).map(k => [k, col(k)])) as Record<string, number>;
  const seen = new Set<string>(); const out: SaiposSale[] = [];
  for (const r of rows.slice(h + 1)) {
    const id = String(r[c.id] ?? '').trim();
    if (!id || /^total/i.test(id)) continue;
    // A Saipos reinicia o número do pedido todo dia: a chave junta data, canal e número.
    const day = c.date >= 0 ? String(r[c.date] ?? '').trim() : '';
    const kind = c.type >= 0 ? String(r[c.type] ?? '').trim() : '';
    const key = [day, kind, id].filter(Boolean).join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const m = (k: string) => (c[k] >= 0 ? Math.abs(parseMoney(r[c[k]])) : 0);
    const s = (k: string) => (c[k] >= 0 ? String(r[c[k]] ?? '').trim() || null : null);
    const gross = m('gross'), discount = m('discount'), deliveryFee = m('delivery');
    out.push({ externalId: key, soldAt: c.date >= 0 ? parseSheetDate(r[c.date]) : null, gross, discount, deliveryFee,
      net: c.net >= 0 ? m('net') : Math.round((gross - discount) * 100) / 100, payment: s('payment'), saleType: s('type'), status: s('status') });
  }
  return out;
}

const cancelled = (s: string | null) => !!s && /cancel/i.test(s);
export function channelTotals(sales: { channel: string; gross: number; net: number; status: string | null }[]) {
  const t: Record<string, { count: number; gross: number; net: number }> = {};
  for (const s of sales) {
    if (cancelled(s.status)) continue;
    const b = (t[s.channel] ??= { count: 0, gross: 0, net: 0 });
    b.count++; b.gross = Math.round((b.gross + Number(s.gross)) * 100) / 100; b.net = Math.round((b.net + Number(s.net)) * 100) / 100;
  }
  return t;
}
