import { describe, expect, it } from 'vitest';
import { addableIngredients, emptyIngredientForm, newIngredientInput, blankItem, deliveryDelayDays, invoiceDivergence, itemsFromSuggestions, openOrdersForSupplier, orderTotal, quantityFor, receiptMovements } from '@/lib/purchaseOrderRules';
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
  it('item avulso entra com 1 embalagem pelo último preço', () => {
    expect(blankItem({ id: 'acucar', name: 'Açúcar', unit: 'g', package_size: 5000, package_cost: 22.9 })).toEqual({ ingredient_id: 'acucar', packages: 1, quantity: 5000, package_cost: 22.9 });
  });
  it('só oferece insumos que ainda não estão na ordem, buscando sem acento', () => {
    const ings = [{ id: 'a', name: 'Açúcar' }, { id: 'b', name: 'Farinha' }, { id: 'c', name: 'Açúcar mascavo' }];
    const items = [{ ingredient_id: 'a', packages: 1, quantity: 1, package_cost: 1 }];
    expect(addableIngredients(ings, items).map(i => i.id)).toEqual(['b', 'c']);
    expect(addableIngredients(ings, items, 'acuc').map(i => i.id)).toEqual(['c']);
  });
  it('entrega atrasada só para ordem enviada com data vencida', () => {
    expect(deliveryDelayDays('enviada', '2026-12-05', '2026-12-09')).toBe(4);
    expect(deliveryDelayDays('enviada', '2026-12-09', '2026-12-09')).toBe(0);
    expect(deliveryDelayDays('rascunho', '2026-12-05', '2026-12-09')).toBe(0);
    expect(deliveryDelayDays('recebida', '2026-12-05', '2026-12-09')).toBe(0);
    expect(deliveryDelayDays('enviada', null, '2026-12-09')).toBe(0);
  });
  it('cadastro de insumo pela ordem exige nome único, tamanho e preço', () => {
    const existing = [{ name: 'Açúcar' }];
    const form = { ...emptyIngredientForm('  Gotas de  chocolate '), package_size: '2500', package_cost: '89,90' };
    expect(newIngredientInput(form, existing)).toEqual({ row: { name: 'Gotas de chocolate', unit: 'g', kind: 'ingrediente', package_size: 2500, package_cost: 89.9 } });
    expect(newIngredientInput({ ...form, name: 'ACUCAR' }, existing)).toEqual({ error: 'Já existe um insumo com esse nome' });
    expect(newIngredientInput({ ...form, name: ' ' }, existing)).toHaveProperty('error');
    expect(newIngredientInput({ ...form, package_size: '0' }, existing)).toHaveProperty('error');
    expect(newIngredientInput({ ...form, package_cost: '' }, existing)).toHaveProperty('error');
  });
});

import { purchaseCostProposals, type CostIngredient, type ReceivedOrder } from '@/lib/purchaseOrderRules';
import { readFileSync } from 'node:fs';
describe('custo sugerido pelas compras recebidas', () => {
  const ing = (o: Partial<CostIngredient> = {}): CostIngredient => ({ id: 'f', name: 'Farinha', unit: 'g', kind: 'ingrediente', package_size: 1000, package_cost: 5, ...o });
  const po = (id: string, received_at: string | null, cost: number, o: { packages?: number; quantity?: number; ingredient_id?: string } = {}): ReceivedOrder =>
    ({ id, number: `OC-${id}`, received_at, purchase_order_items: [{ ingredient_id: o.ingredient_id ?? 'f', packages: o.packages ?? 10, quantity: o.quantity ?? 10000, package_cost: cost }] });

  it('sugere o preço da compra recebida quando difere do custo cadastrado', () => {
    const [p] = purchaseCostProposals([ing()], [po('1', '2026-12-05T10:00:00Z', 6)]);
    expect(p).toMatchObject({ ingredient_id: 'f', order_id: '1', received_date: '2026-12-05', oldCost: 5, newCost: 6, newSize: 1000, oldPerUnit: 0.005, newPerUnit: 0.006, variationPct: 20 });
  });
  it('usa só a compra mais recente do ingrediente', () => {
    const list = purchaseCostProposals([ing()], [po('1', '2026-11-01T10:00:00Z', 4), po('2', '2026-12-05T10:00:00Z', 7)]);
    expect(list).toHaveLength(1);
    expect(list[0].order_id).toBe('2');
  });
  it('não repete a ordem já aplicada ou mantida, nem cai para uma compra mais antiga', () => {
    expect(purchaseCostProposals([ing({ last_purchase_order_id: '2' })], [po('1', '2026-11-01T10:00:00Z', 4), po('2', '2026-12-05T10:00:00Z', 7)])).toEqual([]);
  });
  it('respeita uma atualização de custo mais nova que a compra', () => {
    expect(purchaseCostProposals([ing({ last_purchase_date: '2026-12-10' })], [po('1', '2026-12-05T10:00:00Z', 7)])).toEqual([]);
  });
  it('não sugere quando nada muda, sem preço, sem recebimento, preparo ou ordem de outro insumo', () => {
    expect(purchaseCostProposals([ing()], [po('1', '2026-12-05T10:00:00Z', 5)])).toEqual([]);
    expect(purchaseCostProposals([ing()], [po('1', '2026-12-05T10:00:00Z', 0)])).toEqual([]);
    expect(purchaseCostProposals([ing()], [po('1', null, 9)])).toEqual([]);
    expect(purchaseCostProposals([ing({ kind: 'preparo' })], [po('1', '2026-12-05T10:00:00Z', 9)])).toEqual([]);
    expect(purchaseCostProposals([ing()], [po('1', '2026-12-05T10:00:00Z', 9, { ingredient_id: 'outro' })])).toEqual([]);
  });
  it('tamanho de embalagem diferente muda o custo por medida, não só o preço', () => {
    const [p] = purchaseCostProposals([ing()], [po('1', '2026-12-05T10:00:00Z', 5, { packages: 4, quantity: 8000 })]);
    expect(p).toMatchObject({ newSize: 2000, newCost: 5, oldPerUnit: 0.005, newPerUnit: 0.0025, variationPct: -50 });
  });
  it('ordena pela maior variação', () => {
    const list = purchaseCostProposals([ing({ id: 'a', name: 'A' }), ing({ id: 'b', name: 'B' })], [po('1', '2026-12-05T10:00:00Z', 5.5, { ingredient_id: 'a' }), po('2', '2026-12-05T11:00:00Z', 8, { ingredient_id: 'b' })]);
    expect(list.map(p => p.name)).toEqual(['B', 'A']);
  });
  it('a migração só adiciona o controle da ordem aplicada', () => {
    const sql = readFileSync('drizzle/migrations/0033_ingredient_cost_from_purchase_order.sql', 'utf8').replace(/--.*$/gm, '');
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS last_purchase_order_id uuid REFERENCES public\.purchase_orders\(id\)/);
    expect(sql).not.toMatch(/\b(UPDATE|INSERT|DELETE|DROP)\b/i);
  });
});
