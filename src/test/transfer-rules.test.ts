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
