// Leitura do "Relatório de Conciliação" do Portal do Parceiro iFood (uma linha por lançamento).
// Só lê e resume; a gravação é feita pela função apply_ifood_conciliation depois da conferência.
// Regra central: o repasse é a soma das linhas com impacto_no_repasse = SIM. As demais são informativas
// (promoção bancada pela loja já vem descontada do que o cliente pagou; pedido pago na loja não passa pelo iFood).
import { parseMoney, parseSheetDate } from '@/lib/ifoodSheet';

export type ConcKind = 'entrada' | 'promoLoja' | 'promoIfood' | 'comissao' | 'taxaPagamento' | 'taxaServico' | 'entregaIfood' | 'anuncios' | 'mensalidade' | 'ressarcimento' | 'outros';

export interface ConcLine {
  competencia: string; fact: string; description: string; kind: ConcKind; value: number; impacts: boolean;
  orderId: string; displayId: string; orderedAt: string | null; payoutDate: string | null;
  periodStart: string | null; periodEnd: string | null; payoutId: string; payoutTotal: number;
  merchantId: string; cnpj: string; method: string;
}

export interface ConcOrder {
  id: string; display: string; orderedAt: string | null; cancelled: boolean; method: string;
  gross: number; paidAtStore: number; commission: number; paymentFee: number; delivery: number;
  merchantPromo: number; ifoodPromo: number; net: number; payoutDate: string | null;
}

export interface ConcPayout {
  date: string; periodStart: string | null; periodEnd: string | null;
  gross: number; net: number; ordersNet: number; charges: number;
  ads: number; monthly: number; other: number; deposits: { id: string; net: number }[];
}

export interface Conciliation {
  merchantIds: string[]; cnpjs: string[]; competencias: string[];
  orders: ConcOrder[]; payouts: ConcPayout[];
  totals: {
    orders: number; cancelled: number; gross: number; merchantPromo: number; ifoodPromo: number;
    commission: number; paymentFee: number; delivery: number; ads: number; monthly: number;
    otherCharges: number; paidAtStore: number; net: number;
  };
  /** Diferença entre a soma das linhas e o valor do repasse informado pelo iFood; diferente de zero indica arquivo incompleto. */
  payoutGap: number;
}

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const r2 = (v: number) => Math.round(v * 100) / 100;
const REQUIRED = ['descricao_lancamento', 'valor', 'impacto_no_repasse', 'data_repasse_esperada', 'loja_id'] as const;

export function conciliationKind(description: string): ConcKind {
  const d = norm(description);
  if (d === 'entrada financeira') return 'entrada';
  if (d.startsWith('promocao custeada pela loja')) return 'promoLoja';
  if (d.startsWith('promocao custeada')) return 'promoIfood';
  if (d.startsWith('comissao')) return 'comissao';
  if (d.includes('taxa de transacao') || d.includes('taxa de conveniencia')) return 'taxaPagamento';
  if (d.includes('taxa de servico')) return 'taxaServico';
  if (d.startsWith('solicitacao de frete') || d.startsWith('solicitacao de entrega') || d.startsWith('frota garantida')) return 'entregaIfood';
  if (d.includes('anuncio')) return 'anuncios';
  if (d.includes('mensalidade')) return 'mensalidade';
  if (d.includes('ressarcimento') || d.includes('indenizacao')) return 'ressarcimento';
  return 'outros';
}

const headerIndex = (rows: unknown[][]) => rows.slice(0, 15).findIndex((r) => { const c = (r ?? []).map(norm); return REQUIRED.every((k) => c.includes(k)); });

/** Verdadeiro quando a planilha é o Relatório de Conciliação (e não o relatório de pedidos do portal). */
export const isConciliationSheet = (rows: unknown[][]) => headerIndex(rows) >= 0;

const timestamp = (v: unknown): string | null => {
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return /(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}-03:00`;
  const d = parseSheetDate(v);
  return d ? `${d}T12:00:00-03:00` : null;
};

export function parseConciliation(rows: unknown[][]): ConcLine[] {
  const h = headerIndex(rows);
  if (h < 0) return [];
  const header = rows[h].map(norm);
  const col = (name: string) => header.indexOf(name);
  const c = {
    competencia: col('competencia'), fact: col('fato_gerador'), description: col('descricao_lancamento'), value: col('valor'),
    impacts: col('impacto_no_repasse'), orderId: col('pedido_associado_ifood'), displayId: col('pedido_associado_ifood_curto'),
    orderedAt: col('data_criacao_pedido_associado'), payoutDate: col('data_repasse_esperada'), periodStart: col('data_apuracao_inicio'),
    periodEnd: col('data_apuracao_fim'), payoutId: col('id_saldo'), payoutTotal: col('valor_transacao'), merchantId: col('loja_id'),
    cnpj: col('cnpj'), method: col('metodo_pagamento'),
  };
  const text = (r: unknown[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '');
  const lines: ConcLine[] = [];
  for (const r of rows.slice(h + 1)) {
    const description = text(r, c.description);
    if (!description) continue;
    const payoutDate = parseSheetDate(r[c.payoutDate]);
    lines.push({
      competencia: text(r, c.competencia) || (payoutDate ?? '').slice(0, 7), fact: text(r, c.fact), description, kind: conciliationKind(description),
      value: parseMoney(r[c.value]), impacts: norm(r[c.impacts]) === 'sim',
      orderId: text(r, c.orderId), displayId: text(r, c.displayId), orderedAt: c.orderedAt >= 0 ? timestamp(r[c.orderedAt]) : null,
      payoutDate, periodStart: c.periodStart >= 0 ? parseSheetDate(r[c.periodStart]) : null, periodEnd: c.periodEnd >= 0 ? parseSheetDate(r[c.periodEnd]) : null,
      payoutId: text(r, c.payoutId), payoutTotal: c.payoutTotal >= 0 ? parseMoney(r[c.payoutTotal]) : 0,
      merchantId: text(r, c.merchantId), cnpj: text(r, c.cnpj), method: text(r, c.method),
    });
  }
  return lines;
}

const uniq = (v: string[]) => [...new Set(v.filter(Boolean))].sort();

export function buildConciliation(lines: ConcLine[]): Conciliation {
  const byOrder = new Map<string, ConcLine[]>();
  lines.filter((l) => l.orderId).forEach((l) => byOrder.set(l.orderId, [...(byOrder.get(l.orderId) ?? []), l]));
  const sum = (ls: ConcLine[], f: (l: ConcLine) => boolean) => ls.reduce((s, l) => (f(l) ? s + l.value : s), 0);

  const orders: ConcOrder[] = [...byOrder].map(([id, ls]) => {
    const sale = ls.find((l) => /^venda$/i.test(l.fact)) ?? ls[0];
    const paid = (k: ConcKind) => r2(-sum(ls, (l) => l.impacts && l.kind === k));
    const net = r2(sum(ls, (l) => l.impacts));
    const paidAtStore = r2(sum(ls, (l) => !l.impacts && l.kind === 'entrada'));
    const commission = paid('comissao'), paymentFee = paid('taxaPagamento'), delivery = paid('entregaIfood');
    const merchantPromo = r2(-sum(ls, (l) => l.kind === 'promoLoja'));
    return {
      id, display: sale.displayId, orderedAt: ls.find((l) => l.orderedAt)?.orderedAt ?? null,
      cancelled: ls.some((l) => /^cancelamento total$/i.test(l.fact)), method: ls.find((l) => l.kind === 'entrada')?.method ?? sale.method,
      // Bruto fecha a conta do pedido: bruto − promoção da loja − pago na loja − comissão − taxas − entrega iFood = repasse.
      gross: r2(net + commission + paymentFee + delivery + paidAtStore + merchantPromo),
      paidAtStore, commission, paymentFee, delivery, merchantPromo,
      ifoodPromo: r2(sum(ls, (l) => l.impacts && l.kind === 'promoIfood')), net, payoutDate: sale.payoutDate,
    };
  });

  const dates = uniq(lines.map((l) => l.payoutDate ?? ''));
  const live = orders.filter((o) => !o.cancelled);
  const payouts: ConcPayout[] = dates.map((date) => {
    const ls = lines.filter((l) => l.payoutDate === date);
    const net = r2(sum(ls, (l) => l.impacts));
    const ordersNet = r2(live.filter((o) => o.payoutDate === date).reduce((s, o) => s + o.net, 0));
    const charges = r2(net - ordersNet);
    const loose = (k: ConcKind) => r2(sum(ls, (l) => l.impacts && !l.orderId && l.kind === k));
    const ads = loose('anuncios'), monthly = loose('mensalidade');
    const ids = uniq(ls.map((l) => l.payoutId));
    return {
      date, periodStart: uniq(ls.map((l) => l.periodStart ?? ''))[0] ?? null, periodEnd: uniq(ls.map((l) => l.periodEnd ?? '')).at(-1) ?? null,
      gross: r2(sum(ls, (l) => l.impacts && l.kind === 'entrada')), net, ordersNet, charges, ads, monthly, other: r2(charges - ads - monthly),
      deposits: ids.map((id) => ({ id, net: r2(sum(ls, (l) => l.impacts && l.payoutId === id)) })),
    };
  });

  const informed = new Map<string, number>();
  lines.filter((l) => l.payoutId).forEach((l) => informed.set(l.payoutId, l.payoutTotal));
  const net = r2(payouts.reduce((s, p) => s + p.net, 0));
  const t = (k: keyof ConcOrder) => r2(live.reduce((s, o) => s + (o[k] as number), 0));
  const ads = r2(payouts.reduce((s, p) => s + p.ads, 0)), monthly = r2(payouts.reduce((s, p) => s + p.monthly, 0));
  return {
    merchantIds: uniq(lines.map((l) => l.merchantId)), cnpjs: uniq(lines.map((l) => l.cnpj)), competencias: uniq(lines.map((l) => l.competencia)),
    orders, payouts,
    totals: {
      orders: live.length, cancelled: orders.length - live.length, gross: t('gross'), merchantPromo: t('merchantPromo'), ifoodPromo: t('ifoodPromo'),
      commission: t('commission'), paymentFee: t('paymentFee'), delivery: t('delivery'), ads, monthly,
      otherCharges: r2(payouts.reduce((s, p) => s + p.other, 0)), paidAtStore: t('paidAtStore'), net,
    },
    payoutGap: informed.size ? r2(net - [...informed.values()].reduce((s, v) => s + v, 0)) : 0,
  };
}

export interface ConcStore { id: string; name: string; merchant_id: string | null }

/** A loja é reconhecida pelo código da loja no iFood que vem no próprio relatório; nunca pelo nome do arquivo. */
export const matchConciliationStore = <T extends ConcStore>(stores: T[], merchantId: string | undefined): T | null =>
  (merchantId && stores.find((s) => norm(s.merchant_id) === norm(merchantId))) || null;

/** Motivo que impede a importação, ou null quando o arquivo pode ser gravado. */
export function conciliationBlock(c: Conciliation): string | null {
  if (!c.orders.length) return 'O relatório não tem pedidos.';
  if (c.merchantIds.length !== 1) return 'O arquivo traz mais de uma loja. Exporte um relatório por loja.';
  if (c.competencias.length !== 1) return 'O arquivo traz mais de um mês. Exporte um relatório por mês.';
  if (Math.abs(c.payoutGap) > 0.05) return 'A soma das linhas não fecha com o repasse informado pelo iFood. O arquivo parece incompleto.';
  return null;
}

export function conciliationPayload(storeId: string, c: Conciliation) {
  return {
    store_id: storeId, competencia: c.competencias[0],
    orders: c.orders.map((o) => ({
      id: o.id, display: o.display || null, ordered_at: o.orderedAt, status: o.cancelled ? 'CANCELLED' : 'CONCLUDED', method: o.method || null,
      gross: o.gross, paid_store: o.paidAtStore, commission: o.commission, fee: o.paymentFee, delivery: o.delivery,
      promo_store: o.merchantPromo, promo_ifood: o.ifoodPromo, net: o.net, payout: o.payoutDate,
    })),
    payouts: c.payouts.map((p) => ({
      pay_date: p.date, period_start: p.periodStart, period_end: p.periodEnd, gross: p.gross, net: p.net,
      raw: { origem: 'relatório de conciliação', charges: p.charges, ads: p.ads, monthly: p.monthly, other: p.other, orders_net: p.ordersNet, deposits: p.deposits },
    })),
  };
}
