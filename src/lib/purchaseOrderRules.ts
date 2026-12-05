// Ordens de compra da fábrica. A OC é só planejamento: não lança no financeiro.
// O recebimento pela NF-e gera entradas no estoque; as contas a pagar vêm das parcelas da nota.
import type { PurchaseSuggestion } from './stockRules';

export type PoStatus = 'rascunho' | 'enviada' | 'recebida' | 'cancelada';
export interface PoItem { ingredient_id: string; packages: number; quantity: number; package_cost: number }
export interface PoOrder { id: string; status: PoStatus | string; partner_id: string | null; total: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** Itens da OC a partir da sugestão de compras; custo por embalagem = custo sugerido ÷ embalagens. */
export function itemsFromSuggestions(list: PurchaseSuggestion[]): PoItem[] {
  return list.filter(s => s.packages > 0).map(s => ({ ingredient_id: s.id, packages: s.packages, quantity: s.quantity, package_cost: r2(s.cost / s.packages) }));
}

export const itemTotal = (i: PoItem) => r2(Number(i.packages) * Number(i.package_cost));
export const orderTotal = (items: PoItem[]) => r2(items.reduce((a, i) => a + itemTotal(i), 0));

/** Quantidade em unidade do insumo ao mudar o nº de embalagens. */
export const quantityFor = (packages: number, packageSize: number) => r4(Number(packages) * (Number(packageSize) > 0 ? Number(packageSize) : 1));

/** Só OCs enviadas ou em rascunho podem ser recebidas ou canceladas. */
export const isOpen = (s: string) => s === 'rascunho' || s === 'enviada';

/** OCs abertas do fornecedor com o CNPJ da nota. */
export function openOrdersForSupplier<T extends PoOrder>(orders: T[], partners: { id: string; document: string | null }[], doc: string): T[] {
  const d = doc.replace(/\D/g, '');
  if (!d) return [];
  const ids = new Set(partners.filter(p => (p.document ?? '').replace(/\D/g, '') === d).map(p => p.id));
  return orders.filter(o => isOpen(o.status) && o.partner_id && ids.has(o.partner_id));
}

/** Diferença entre o total da nota e o da OC; divergente acima de 1% ou R$ 1,00. */
export function invoiceDivergence(orderTot: number, invoiceTot: number) {
  const diff = r2(invoiceTot - orderTot);
  const pct = orderTot > 0 ? r2((diff / orderTot) * 100) : 0;
  return { diff, pct, divergent: Math.abs(diff) > Math.max(1, orderTot * 0.01) };
}

/** Entradas de estoque do recebimento, com custo unitário = valor do item ÷ quantidade. */
export function receiptMovements(orderId: string, items: PoItem[], date: string, note: string) {
  return items.filter(i => Number(i.quantity) > 0).map(i => ({
    ingredient_id: i.ingredient_id, movement_date: date, kind: 'entrada' as const, quantity: Number(i.quantity),
    unit_cost: r4(itemTotal(i) / Number(i.quantity)), purchase_order_id: orderId, notes: note,
  }));
}
