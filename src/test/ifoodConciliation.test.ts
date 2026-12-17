import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildConciliation, conciliationBlock, conciliationKind, conciliationPayload, isConciliationSheet, matchConciliationStore, parseConciliation } from '@/lib/ifoodConciliation';
import { weekPostingLines, weeklyStatement, profitIndicators } from '@/lib/ifoodProfit';

const HEADER = ['competencia', 'fato_gerador', 'tipo_lancamento', 'descricao_lancamento', 'valor', 'pedido_associado_ifood', 'pedido_associado_ifood_curto', 'data_criacao_pedido_associado', 'data_repasse_esperada', 'valor_transacao', 'loja_id', 'cnpj', 'data_apuracao_inicio', 'data_apuracao_fim', 'impacto_no_repasse', 'id_saldo', 'metodo_pagamento'];
const L = (fact: string, desc: string, value: number, order: [string, string] | null, impact: 'SIM' | 'NÃO', method = 'Pix', total = -145.16) =>
  ['2026-07', fact, '', desc, value, order?.[0] ?? '', order?.[1] ?? '', order ? '2026-07-02T15:00:00.000Z' : '', '2026-07-29', total, 'loja-blv', '35353021000175', '2026-07-01', '2026-07-05', impact, 'S1', method];
const A: [string, string] = ['uuid-a', '1220'], B: [string, string] = ['uuid-b', '1227'], C: [string, string] = ['uuid-c', '7378'];
const ROWS: unknown[][] = [
  HEADER,
  // Pedido pago pelo app: tudo passa pelo iFood
  L('Venda', 'Entrada Financeira', 13.89, A, 'SIM'),
  L('Venda', 'Promoção custeada pelo iFood', 3.99, A, 'SIM'),
  L('Venda', 'Comissão do iFood (entrega própria da loja)', -1.86, A, 'SIM'),
  L('Venda', 'Taxa de transação', -0.47, A, 'SIM'),
  L('Venda', 'Taxa de serviço iFood cobrada do cliente', -0.99, A, 'SIM'),
  L('Venda', 'Promoção custeada pela loja', -5, A, 'NÃO'),
  // Pedido pago na entrega: o dinheiro ficou na loja
  L('Venda', 'Entrada Financeira', 13.89, B, 'NÃO', 'Crédito'),
  L('Venda', 'Promoção custeada pela loja', -5, B, 'NÃO', 'Crédito'),
  L('Venda', 'Reembolso taxa de serviço iFood cobrada do cliente', 0.03, B, 'SIM', 'Crédito'),
  L('Venda', 'Comissão do iFood (entrega própria da loja)', -1.75, B, 'SIM', 'Crédito'),
  L('Venda', 'Taxa de serviço iFood cobrada do cliente', -0.99, B, 'SIM', 'Crédito'),
  L('Venda', 'Promoção custeada pelo iFood', 2.99, B, 'SIM', 'Crédito'),
  // Pedido cancelado: venda e estorno se anulam
  L('Venda', 'Entrada Financeira', 37.89, C, 'SIM'),
  L('Venda', 'Comissão do iFood', -4.5, C, 'SIM'),
  L('Cancelamento Total', 'Entrada Financeira', -37.89, C, 'SIM'),
  L('Cancelamento Total', 'Comissão do iFood', 4.5, C, 'SIM'),
  // Débitos sem pedido
  L('Ocorrência Avulsa', 'ocorrência de débito para contratação do pacote de anúncios por parte do parceiro.', -50, null, 'SIM', ''),
  L('Fechamento', 'Mensalidade', -110, null, 'SIM', ''),
];
const conc = () => buildConciliation(parseConciliation(ROWS));

describe('Relatório de Conciliação do iFood', () => {
  it('reconhece o relatório pelo cabeçalho e classifica os lançamentos', () => {
    expect(isConciliationSheet(ROWS)).toBe(true);
    expect(isConciliationSheet([['ID do pedido', 'Valor bruto', 'Valor líquido']])).toBe(false);
    expect(conciliationKind('Promoção custeada pela loja no delivery')).toBe('promoLoja');
    expect(conciliationKind('Promoção custeada pela Indústria')).toBe('promoIfood');
    expect(conciliationKind('Taxa de conveniência por pagamento parcelado')).toBe('taxaPagamento');
    expect(conciliationKind('Solicitação de entrega Sob Demanda On')).toBe('entregaIfood');
    expect(conciliationKind('Lançamento que ainda não existe')).toBe('outros');
  });

  it('o repasse soma só as linhas que impactam o repasse: promoção da loja e pagamento na loja ficam fora', () => {
    const c = conc();
    const a = c.orders.find((o) => o.id === 'uuid-a')!;
    expect(a).toMatchObject({ display: '1220', net: 14.56, commission: 1.86, paymentFee: 0.47, merchantPromo: 5, ifoodPromo: 3.99, paidAtStore: 0, cancelled: false, payoutDate: '2026-07-29' });
    const b = c.orders.find((o) => o.id === 'uuid-b')!;
    expect(b).toMatchObject({ net: 0.28, commission: 1.75, paidAtStore: 13.89, merchantPromo: 5, method: 'Crédito' });
    for (const o of [a, b]) expect(Math.round((o.gross - o.merchantPromo - o.paidAtStore - o.commission - o.paymentFee - o.delivery) * 100) / 100).toBe(o.net);
  });

  it('pedido cancelado não entra nas vendas e os débitos sem pedido reduzem o repasse da data', () => {
    const c = conc();
    expect(c.orders.find((o) => o.id === 'uuid-c')).toMatchObject({ cancelled: true, net: 0 });
    expect(c.totals).toMatchObject({ orders: 2, cancelled: 1, ads: -50, monthly: -110, otherCharges: 0, paidAtStore: 13.89, net: -145.16 });
    expect(c.payouts).toEqual([expect.objectContaining({ date: '2026-07-29', periodStart: '2026-07-01', periodEnd: '2026-07-05', net: -145.16, ordersNet: 14.84, charges: -160, ads: -50, monthly: -110, deposits: [{ id: 'S1', net: -145.16 }] })]);
    expect(c.payoutGap).toBe(0);
  });

  it('a loja vem do código do relatório e arquivo de loja desconhecida, incompleto ou misturado é barrado', () => {
    const stores = [{ id: '1', name: 'Café', merchant_id: 'loja-cafe' }, { id: '2', name: 'Boulevard', merchant_id: 'LOJA-BLV ' }];
    const c = conc();
    expect(matchConciliationStore(stores, c.merchantIds[0])?.name).toBe('Boulevard');
    expect(matchConciliationStore(stores, 'outra')).toBeNull();
    expect(conciliationBlock(c)).toBeNull();
    expect(conciliationBlock(buildConciliation(parseConciliation(ROWS.slice(0, -1))))).toMatch(/incompleto/);
    const other = [...ROWS, L('Venda', 'Entrada Financeira', 10, ['uuid-z', '9'], 'SIM').map((v, i) => (i === HEADER.indexOf('loja_id') ? 'loja-cafe' : v))];
    expect(conciliationBlock(buildConciliation(parseConciliation(other)))).toMatch(/mais de uma loja/);
  });

  it('monta a gravação por loja e mês, com cancelado marcado e os débitos do repasse', () => {
    const p = conciliationPayload('store-1', conc());
    expect(p).toMatchObject({ store_id: 'store-1', competencia: '2026-07' });
    expect(p.orders).toHaveLength(3);
    expect(p.orders.find((o) => o.id === 'uuid-c')?.status).toBe('CANCELLED');
    expect(p.orders.find((o) => o.id === 'uuid-b')).toMatchObject({ paid_store: 13.89, net: 0.28, payout: '2026-07-29', ordered_at: '2026-07-02T15:00:00.000Z' });
    expect(p.payouts).toEqual([expect.objectContaining({ pay_date: '2026-07-29', net: -145.16, raw: expect.objectContaining({ charges: -160 }) })]);
  });

  it('a cópia para o SQL Editor tem o mesmo SQL da migração 0042', () => {
    const clean = (f: string) => readFileSync(f, 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim();
    expect(clean('scripts/producao/20-ifood-conciliacao.sql')).toBe(clean('drizzle/migrations/0042_ifood_conciliation_import.sql'));
  });
});

describe('Repasses semanais com o relatório de conciliação', () => {
  const fin = (net: number, paid: number) => ({ gross_value: 100, commission: 12, payment_fee: 3, delivery_cost: 0, merchant_promo: 10, ifood_promo: 0, net_value: net, expected_payout_date: '2026-07-29', paid_at_store: paid });
  const orders = [
    { id: '1', store_id: 's', ordered_at: '2026-07-02T15:00:00Z', status: 'CONCLUDED', delivery_fee: 0, financial: fin(75, 0) },
    { id: '2', store_id: 's', ordered_at: '2026-07-03T15:00:00Z', status: 'CONCLUDED', delivery_fee: 0, financial: fin(-15, 90) },
  ];
  const charges = [{ payoutDate: '2026-07-29', periodStart: '2026-07-01', amount: -50 }];

  it('anúncios entram na semana do período e o líquido previsto bate com o crédito do banco', () => {
    const [w] = weeklyStatement(orders, [{ id: 'b', posted_at: '2026-07-29', amount: 10, memo: 'IFOOD' }], '2026-08-01', charges);
    expect(w).toMatchObject({ start: '2026-06-29', gross: 200, paidAtStore: 90, other: 50, net: 10, received: 10, status: 'conferido' });
  });

  it('o lançamento não cobra do iFood o que foi pago na loja e fecha no líquido do banco', () => {
    const [w] = weeklyStatement(orders, [], '2026-07-10', charges);
    const p = weekPostingLines(w);
    expect(p.revenue).toBe(110);
    expect(p.expenses).toEqual([{ kind: 'fees', label: 'Comissão e taxas iFood', amount: 80 }, { kind: 'promo', label: 'Promoções da loja no iFood', amount: 20 }]);
    expect(p.revenue - 80 - 20).toBe(p.net);
  });

  it('o repasse do mês desconta anúncios e ajustes', () => {
    expect(profitIndicators(orders, { rider: 0, product: 0 }, -50).net).toBe(10);
  });
});
