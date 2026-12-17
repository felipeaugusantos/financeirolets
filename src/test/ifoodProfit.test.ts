import { describe, it, expect } from 'vitest';
import { profitIndicators, payoutReconciliation, weeklyStatement, cancelRate } from '@/lib/ifoodProfit';

const mk = (id: string, at: string, net: number, status = 'CONCLUDED') => ({ id, store_id: 's', ordered_at: at, status, delivery_fee: 5,
  financial: { gross_value: 100, commission: 10, payment_fee: 2, delivery_cost: 0, merchant_promo: 5, ifood_promo: 3, net_value: net, expected_payout_date: '2026-10-21' } });

describe('iFood — rentabilidade', () => {
  it('calcula os 5 indicadores sem contar cancelados', () => {
    const r = profitIndicators([mk('1', '2026-10-12T15:00:00Z', 80), mk('2', '2026-10-13T15:00:00Z', 80, 'CANCELLED')], { rider: 20, product: 30 });
    expect(r).toMatchObject({ gross: 100, discountStore: 5, discountIfood: 3, rider: 20, riderAfterFees: 15, product: 30, net: 80, left: 30, margin: 30 });
  });
  it('marca divergência acima de R$ 1 e sem crédito após a data', () => {
    const o = [mk('1', '2026-10-12T15:00:00Z', 80)];
    expect(payoutReconciliation(o, [{ id: 'b', posted_at: '2026-10-22', amount: 78, memo: 'PIX IFOOD' }], '2026-10-24')[0].status).toBe('divergente');
    expect(payoutReconciliation(o, [], '2026-10-24')[0].status).toBe('sem_credito');
    expect(payoutReconciliation(o, [], '2026-10-20')[0].status).toBe('a_receber');
  });
  it('taxa de cancelamento', () => {
    expect(cancelRate([mk('1', 'x', 1), mk('2', 'x', 1, 'CANCELLED')])).toBe(50);
  });
  it('agrupa vendas de 12 a 18/10 numa semana com repasse em 21/10 conferido', () => {
    const [w] = weeklyStatement([mk('1', '2026-10-12T15:00:00Z', 80), mk('2', '2026-10-18T20:00:00Z', 32.5)],
      [{ id: 'b', posted_at: '2026-10-21', amount: 112.5, memo: 'IFOOD' }], '2026-10-24');
    expect(w).toMatchObject({ start: '2026-10-12', end: '2026-10-18', orders: 2, gross: 200, commission: 20, paymentFee: 4, promo: 10, net: 112.5, payoutDate: '2026-10-21', received: 112.5, status: 'conferido' });
  });
});

import { weekPostingLines } from '@/lib/ifoodProfit';
describe('iFood — repasse semanal no financeiro', () => {
  it('receita bruta menos despesas fecha no líquido do banco, com ajuste nas taxas', () => {
    const p = weekPostingLines({ gross: 200, commission: 20, paymentFee: 4, promo: 10, net: 160 });
    expect(p.revenue).toBe(200);
    expect(p.expenses).toEqual([{ kind: 'fees', label: 'Comissão e taxas iFood', amount: 30 }, { kind: 'promo', label: 'Promoções da loja no iFood', amount: 10 }]);
    expect(p.revenue - p.expenses.reduce((s, e) => s + e.amount, 0)).toBe(p.net);
  });
});

import { closingStep, closingSummary, payoutPostingPayload } from '@/lib/ifoodProfit';
describe('iFood — fechamento em 2 OKs', () => {
  it('importar não é OK nenhum; Lançar é o 1º OK; só a baixa pelo extrato é o 2º OK', () => {
    expect(closingStep(null)).toBe('importado');
    expect(closingStep({ status: 'pendente', bankLinked: false })).toBe('lancado');
    expect(closingStep({ status: 'recebido', bankLinked: true })).toBe('conciliado');
  });
  it('baixa feita à mão, sem extrato, não vale como conciliado; cancelado não conta', () => {
    expect(closingStep({ status: 'recebido', bankLinked: false })).toBe('baixado_sem_extrato');
    expect(closingStep({ status: 'cancelado', bankLinked: true })).toBe('cancelado');
  });
  it('o período só fecha quando todas as semanas estão conciliadas', () => {
    expect(closingSummary(['conciliado', 'lancado', 'importado', 'cancelado'])).toEqual({ weeks: 4, posted: 2, reconciled: 1, closed: false });
    expect(closingSummary(['conciliado', 'conciliado'])).toMatchObject({ posted: 2, reconciled: 2, closed: true });
    expect(closingSummary([]).closed).toBe(false);
  });
  it('a gravação única leva receita, despesas e líquido que fecham entre si', () => {
    const p = payoutPostingPayload('loja', { start: '2026-10-12', payoutDate: '2026-10-21', gross: 200, commission: 20, paymentFee: 4, promo: 10, net: 160, paidAtStore: 0 }, { revenue: 'r', fees: 'f', promo: 'p' });
    expect(p).toEqual({ store_id: 'loja', week_start: '2026-10-12', payout_date: '2026-10-21', revenue: 200, net: 160, revenue_category: 'r',
      expenses: [{ kind: 'fees', amount: 30, category: 'f' }, { kind: 'promo', amount: 10, category: 'p' }] });
    expect(p.revenue - p.expenses.reduce((s, e) => s + e.amount, 0)).toBe(p.net);
  });
});

import { payoutAccounts } from '@/lib/ifoodProfit';
describe('iFood — contas onde o repasse é conferido', () => {
  const acc = (id: string, unit: string | null, type = 'banco', active = true) => ({ id, name: id, type, active, default_unit_id: unit });
  const all = [acc('blv', 'u-blv'), acc('cafe', 'u-cafe'), acc('carteira', 'u-blv', 'carteira'), acc('velha', 'u-blv', 'banco', false), acc('xp', null)];
  it('usa só a conta bancária ativa da unidade da loja', () => {
    expect(payoutAccounts([{ unit_id: 'u-blv' }], all).map(a => a.id)).toEqual(['blv']);
    expect(payoutAccounts([{ unit_id: 'u-blv' }, { unit_id: 'u-cafe' }], all).map(a => a.id)).toEqual(['blv', 'cafe']);
  });
  it('loja sem unidade ou sem conta não confere com nenhum extrato', () => {
    expect(payoutAccounts([{ unit_id: null }], all)).toEqual([]);
    expect(payoutAccounts([{ unit_id: 'u-outra' }], all)).toEqual([]);
  });
});
