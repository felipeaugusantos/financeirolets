import { describe, it, expect } from 'vitest';
import { canMoveTo, defaultDispatch, defaultReceipt, transferDivergences } from '@/lib/transferRules';

describe('transferências fábrica → lojas', () => {
  it('segue solicitada → despachada → recebida e só cancela antes do envio', () => {
    expect(canMoveTo('solicitada', 'despachada')).toBe(true);
    expect(canMoveTo('despachada', 'recebida')).toBe(true);
    expect(canMoveTo('solicitada', 'recebida')).toBe(false);
    expect(canMoveTo('despachada', 'cancelada')).toBe(false);
    expect(canMoveTo('recebida', 'cancelada')).toBe(false);
  });
  it('envio padrão é o pedido e recebimento padrão é o enviado', () => {
    expect(defaultDispatch({ product_id: 'a', requested_qty: 10, dispatched_qty: null, received_qty: null })).toBe(10);
    expect(defaultReceipt({ product_id: 'a', requested_qty: 10, dispatched_qty: 8, received_qty: null })).toBe(8);
  });
  it('aponta falta no envio e no recebimento', () => {
    const d = transferDivergences([{ product_id: 'a', requested_qty: 10, dispatched_qty: 8, received_qty: 7 }]);
    expect(d).toEqual([{ product_id: 'a', kind: 'envio', diff: -2 }, { product_id: 'a', kind: 'recebimento', diff: -1 }]);
  });
});

import { productBalances, balanceKey } from '@/lib/transferRules';
describe('estoque de produtos prontos', () => {
  it('despacho baixa na fábrica e recebimento entra na loja', () => {
    const b = productBalances([
      { product_id: 'p', unit_id: null, kind: 'entrada', quantity: 100 },
      { product_id: 'p', unit_id: null, kind: 'saida', quantity: 30 },
      { product_id: 'p', unit_id: 'loja', kind: 'entrada', quantity: 28 },
      { product_id: 'p', unit_id: 'loja', kind: 'ajuste', quantity: -3 },
    ]);
    expect(b.get(balanceKey('p', null))).toBe(70);
    expect(b.get(balanceKey('p', 'loja'))).toBe(25);
  });
});

import { transferPricing, TRANSFER_MARKUP_PCT } from '@/lib/transferRules';
describe('preço de transferência fábrica → lojas', () => {
  const item = (product_id: string, dispatched_qty: number | null) => ({ product_id, requested_qty: 100, dispatched_qty, received_qty: null });
  const cost = new Map([['cookie', 2], ['brownie', 3]]);
  const transfers = [
    { unit_id: 'loja1', status: 'recebida', dispatched_at: '2026-12-03T10:00:00Z', items: [item('cookie', 100), item('brownie', 50)] }, // custo 350
    { unit_id: 'loja1', status: 'despachada', dispatched_at: '2026-12-08T10:00:00Z', items: [item('cookie', 25), item('semficha', 10)] }, // custo 50
    { unit_id: 'loja2', status: 'solicitada', dispatched_at: null, items: [item('cookie', null)] }, // ainda não saiu
    { unit_id: 'loja2', status: 'recebida', dispatched_at: '2026-11-30T10:00:00Z', items: [item('cookie', 999)] }, // outro mês
  ];

  it('margem padrão é 30% sobre o custo da ficha', () => expect(TRANSFER_MARKUP_PCT).toBe(30));
  it('valoriza só o que foi despachado no mês, a custo mais margem', () => {
    const p = transferPricing(transfers, cost, 30, '2026-12');
    expect(p.rows).toEqual([{ unit_id: 'loja1', quantidade: 185, semCusto: 10, custo: 400, valor: 520, margem: 120 }]);
    expect(p.total).toMatchObject({ custo: 400, valor: 520, margem: 120 });
  });
  it('margem zero iguala o preço ao custo', () => expect(transferPricing(transfers, cost, 0, '2026-12').total).toMatchObject({ valor: 400, margem: 0 }));
});
