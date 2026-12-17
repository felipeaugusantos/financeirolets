// Cálculos da tela iFood (modo sombra): só leitura, nunca lança no financeiro/DRE.
export interface IfoodFinancial { gross_value: number; commission: number; payment_fee: number; delivery_cost: number; merchant_promo: number; ifood_promo: number; net_value: number; expected_payout_date: string | null; paid_at_store?: number }
export interface IfoodOrderRow { id: string; store_id: string; ordered_at: string | null; status: string | null; delivery_fee: number; financial: IfoodFinancial | null }
export interface BankLine { id: string; posted_at: string; amount: number; memo: string | null }
/** Débito ou crédito do repasse que não pertence a um pedido (anúncios, mensalidade, ajustes); valor com sinal, como entra no repasse. */
export interface PayoutCharge { payoutDate: string | null; periodStart: string | null; amount: number }
export type PayoutStatus = 'conferido' | 'divergente' | 'sem_credito' | 'a_receber';

const n = (v: unknown) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
export const isCancelled = (s: string | null) => /CANCEL/i.test(s ?? '');
export const addDays = (iso: string, d: number) => { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
export const weekStart = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
export const spDate = (ts: string) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** 5 indicadores: faturamento, descontos (loja/iFood), motoqueiro, produto, líquido recebido. */
export function profitIndicators(orders: IfoodOrderRow[], costs: { rider: number; product: number }, charges = 0) {
  const ok = orders.filter(o => !isCancelled(o.status));
  const f = ok.map(o => o.financial).filter(Boolean) as IfoodFinancial[];
  const gross = r2(f.reduce((s, x) => s + n(x.gross_value), 0));
  const deliveryFees = r2(ok.reduce((s, o) => s + n(o.delivery_fee), 0));
  const net = r2(f.reduce((s, x) => s + n(x.net_value), 0) + charges);
  const left = r2(net - costs.rider - costs.product);
  return {
    gross,
    discountStore: r2(f.reduce((s, x) => s + n(x.merchant_promo), 0)),
    discountIfood: r2(f.reduce((s, x) => s + n(x.ifood_promo), 0)),
    rider: r2(costs.rider), riderAfterFees: r2(costs.rider - deliveryFees),
    product: r2(costs.product),
    net, left, margin: gross ? r2((left / gross) * 100) : 0,
    missingFinancial: ok.length - f.length,
  };
}

export interface PayoutAccount { id: string; name: string; type: string; active: boolean; default_unit_id: string | null }
/** Contas onde o repasse de uma loja pode cair: só contas bancárias ativas da unidade da loja. Sem unidade ou sem conta, não há onde conferir. */
export function payoutAccounts(stores: { unit_id: string | null }[], accounts: PayoutAccount[]) {
  const units = new Set(stores.map(s => s.unit_id).filter(Boolean));
  return accounts.filter(a => a.active && a.type === 'banco' && !!a.default_unit_id && units.has(a.default_unit_id));
}

/** Repasse previsto por data x créditos "iFood" no extrato até 3 dias depois. Diferença > R$1 = divergente. */
export function payoutReconciliation(orders: IfoodOrderRow[], bank: BankLine[], today: string, charges: PayoutCharge[] = []) {
  const byDate = new Map<string, number>();
  orders.filter(o => !isCancelled(o.status) && o.financial?.expected_payout_date).forEach(o => {
    const d = o.financial!.expected_payout_date!; byDate.set(d, n(byDate.get(d)) + n(o.financial!.net_value));
  });
  charges.filter(c => c.payoutDate && c.amount).forEach(c => byDate.set(c.payoutDate!, n(byDate.get(c.payoutDate!)) + n(c.amount)));
  const credits = bank.filter(b => b.amount > 0 && /ifood/i.test(b.memo ?? ''));
  const used = new Set<string>();
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, exp]) => {
    const expected = r2(exp);
    const hits = credits.filter(c => !used.has(c.id) && c.posted_at >= date && c.posted_at <= addDays(date, 3));
    hits.forEach(c => used.add(c.id));
    const received = r2(hits.reduce((s, c) => s + n(c.amount), 0));
    const status: PayoutStatus = hits.length ? (Math.abs(received - expected) > 1 ? 'divergente' : 'conferido') : date > today ? 'a_receber' : 'sem_credito';
    return { date, expected, received, diff: r2(received - expected), status };
  });
}

/** Extrato semanal (vendas de segunda a domingo) com repasse conferido no extrato. */
export function weeklyStatement(orders: IfoodOrderRow[], bank: BankLine[], today: string, charges: PayoutCharge[] = []) {
  const payouts = new Map(payoutReconciliation(orders, bank, today, charges).map(p => [p.date, p]));
  const weeks = new Map<string, { gross: number; commission: number; paymentFee: number; promo: number; net: number; orders: number; paidAtStore: number; other: number; dates: Set<string> }>();
  const blank = () => ({ gross: 0, commission: 0, paymentFee: 0, promo: 0, net: 0, orders: 0, paidAtStore: 0, other: 0, dates: new Set<string>() });
  orders.filter(o => !isCancelled(o.status) && o.ordered_at && o.financial).forEach(o => {
    const k = weekStart(spDate(o.ordered_at!)), f = o.financial!;
    const w = weeks.get(k) ?? blank();
    w.gross += n(f.gross_value); w.commission += n(f.commission); w.paymentFee += n(f.payment_fee); w.promo += n(f.merchant_promo); w.net += n(f.net_value); w.orders++;
    w.paidAtStore += n(f.paid_at_store); w.other += n(f.delivery_cost);
    if (f.expected_payout_date) w.dates.add(f.expected_payout_date);
    weeks.set(k, w);
  });
  // Anúncios, mensalidade e ajustes entram na semana do período de apuração e mudam o líquido que cai no banco.
  charges.filter(c => c.periodStart && c.amount).forEach(c => {
    const k = weekStart(c.periodStart!), w = weeks.get(k) ?? blank();
    w.net += n(c.amount); w.other -= n(c.amount);
    if (c.payoutDate) w.dates.add(c.payoutDate);
    weeks.set(k, w);
  });
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([start, w]) => {
    const linked = [...w.dates].map(d => payouts.get(d)).filter(Boolean) as ReturnType<typeof payoutReconciliation>;
    const received = r2(linked.reduce((s, p) => s + p.received, 0));
    const status: PayoutStatus = !linked.length ? 'a_receber'
      : linked.some(p => p.status === 'divergente') ? 'divergente'
      : linked.some(p => p.status === 'sem_credito') ? 'sem_credito'
      : linked.every(p => p.status === 'conferido') ? 'conferido' : 'a_receber';
    return { start, end: addDays(start, 6), orders: w.orders, gross: r2(w.gross), commission: r2(w.commission), paymentFee: r2(w.paymentFee), promo: r2(w.promo), paidAtStore: r2(w.paidAtStore), other: r2(w.other), net: r2(w.net), payoutDate: [...w.dates].sort().at(-1) ?? null, received, status };
  });
}

export const cancelRate = (orders: IfoodOrderRow[]) => orders.length ? r2((orders.filter(o => isCancelled(o.status)).length / orders.length) * 100) : 0;

/**
 * Lançamentos de um repasse semanal: receita pelo bruto e despesas (comissão + taxa + ajustes; promoções da loja).
 * A soma fecha exatamente no líquido que cai no banco, para a conciliação dar baixa sem diferença.
 * O que o cliente pagou direto na loja não é a receber do iFood: sai da receita lançada aqui.
 */
export function weekPostingLines(w: { gross: number; commission: number; paymentFee: number; promo: number; net: number; paidAtStore?: number }) {
  const fees = r2(w.commission + w.paymentFee);
  const receivable = r2(w.gross - n(w.paidAtStore));
  const adjust = r2(receivable - fees - w.promo - w.net);
  const feesTotal = r2(fees + adjust);
  return {
    revenue: receivable,
    expenses: [{ kind: 'fees' as const, label: 'Comissão e taxas iFood', amount: feesTotal }, { kind: 'promo' as const, label: 'Promoções da loja no iFood', amount: r2(w.promo) }].filter(e => e.amount > 0),
    net: r2(w.net),
  };
}

/**
 * Fechamento de uma semana: importado (só conferência) → 1º OK, lançado no financeiro → 2º OK, baixado pelo extrato.
 * Baixa feita à mão, sem linha do extrato vinculada, não vale como 2º OK.
 */
export type ClosingStep = 'importado' | 'lancado' | 'conciliado' | 'baixado_sem_extrato' | 'cancelado';
export function closingStep(posting: { status: string | null; bankLinked: boolean } | null | undefined): ClosingStep {
  if (!posting) return 'importado';
  if (posting.status === 'cancelado') return 'cancelado';
  if (posting.status === 'recebido' || posting.status === 'pago') return posting.bankLinked ? 'conciliado' : 'baixado_sem_extrato';
  return 'lancado';
}

/** Resumo do fechamento: o período só está fechado quando todas as semanas têm os 2 OKs. */
export function closingSummary(steps: ClosingStep[]) {
  const posted = steps.filter(s => s === 'lancado' || s === 'conciliado' || s === 'baixado_sem_extrato').length;
  const reconciled = steps.filter(s => s === 'conciliado').length;
  return { weeks: steps.length, posted, reconciled, closed: steps.length > 0 && reconciled === steps.length };
}

/** Dados enviados à gravação única do Lançar (post_ifood_payout_week). */
export function payoutPostingPayload(storeId: string, w: { start: string; payoutDate: string | null } & Parameters<typeof weekPostingLines>[0], cat: { revenue: string; fees: string; promo: string }) {
  const l = weekPostingLines(w);
  return { store_id: storeId, week_start: w.start, payout_date: w.payoutDate, revenue: l.revenue, net: l.net, revenue_category: cat.revenue, expenses: l.expenses.map(e => ({ kind: e.kind, amount: e.amount, category: cat[e.kind] })) };
}
