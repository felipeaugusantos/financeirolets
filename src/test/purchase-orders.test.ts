import { describe, expect, it } from 'vitest';
import { invoiceDivergence, itemsFromSuggestions, openOrdersForSupplier, orderTotal, quantityFor, receiptMovements } from '@/lib/purchaseOrderRules';
import type { PurchaseSuggestion } from '@/lib/stockRules';

describe('ordens de compra', () => {
  it('cria itens da OC a partir da sugestão de compras', () => {
    const s = { id: 'farinha', packages: 2, quantity: 2000, cost: 20 } as PurchaseSuggestion;
    expect(itemsFromSuggestions([s])).toEqual([{ ingredient_id: 'farinha', packages: 2, quantity: 2000, package_cost: 10 }]);
  });
  it('soma o total por embalagens × custo', () => {
    expect(orderTotal([{ ingredient_id: 'a', packages: 2, quantity: 2000, package_cost: 10 }, { ingredient_id: 'b', packages: 3, quantity: 3, package_cost: 4.5 }])).toBe(33.5);
  });
  it('recalcula a quantidade pelo tamanho da embalagem', () => { expect(quantityFor(3, 1000)).toBe(3000); });
  it('só oferece OCs abertas do mesmo CNPJ da nota', () => {
    const orders = [{ id: '1', status: 'enviada', partner_id: 'p', total: 0 }, { id: '2', status: 'recebida', partner_id: 'p', total: 0 }, { id: '3', status: 'enviada', partner_id: 'q', total: 0 }];
    const partners = [{ id: 'p', document: '12.345.678/0001-90' }, { id: 'q', document: '99' }];
    expect(openOrdersForSupplier(orders, partners, '12345678000190').map(o => o.id)).toEqual(['1']);
  });
  it('aponta divergência entre nota e OC acima de 1%', () => {
    expect(invoiceDivergence(1000, 1005).divergent).toBe(false);
    expect(invoiceDivergence(1000, 1050)).toEqual({ diff: 50, pct: 5, divergent: true });
  });
  it('gera entradas no estoque com custo unitário', () => {
    const [m] = receiptMovements('oc', [{ ingredient_id: 'a', packages: 2, quantity: 2000, package_cost: 10 }], '2026-12-05', 'NF 1');
    expect(m).toMatchObject({ kind: 'entrada', quantity: 2000, unit_cost: 0.01, purchase_order_id: 'oc' });
  });
});
