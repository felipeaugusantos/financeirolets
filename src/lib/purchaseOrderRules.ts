// Ordens de compra da fábrica. A OC é só planejamento: não lança no financeiro.
// O recebimento pela NF-e gera entradas no estoque; as contas a pagar vêm das parcelas da nota.
import type { PurchaseInput, PurchaseSuggestion } from './stockRules';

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

/** Linha nova de uma OC avulsa: 1 embalagem pelo último preço do insumo. */
export const blankItem = (i: PurchaseInput): PoItem => ({ ingredient_id: i.id, packages: 1, quantity: quantityFor(1, i.package_size), package_cost: r2(Number(i.package_cost || 0)) });

const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface IngredientForm { name: string; unit: string; kind: string; package_size: string; package_cost: string }
export const emptyIngredientForm = (name = ''): IngredientForm => ({ name, unit: 'g', kind: 'ingrediente', package_size: '1000', package_cost: '' });

/** Confere o insumo cadastrado de dentro da OC: nome único (sem acento/maiúsculas), tamanho > 0 e preço ≥ 0. */
export function newIngredientInput(form: IngredientForm, existing: { name: string }[]): { error: string } | { row: { name: string; unit: string; kind: string; package_size: number; package_cost: number } } {
  const name = form.name.trim().replace(/\s+/g, ' '), size = Number(String(form.package_size).replace(',', '.'));
  const cost = form.package_cost.trim() === '' ? NaN : Number(form.package_cost.replace(',', '.'));
  if (!name) return { error: 'Informe o nome do insumo' };
  if (existing.some(i => plain(i.name) === plain(name))) return { error: 'Já existe um insumo com esse nome' };
  if (!(size > 0)) return { error: 'Informe o tamanho da embalagem' };
  if (!(cost >= 0)) return { error: 'Informe o preço da embalagem' };
  return { row: { name, unit: form.unit, kind: form.kind, package_size: size, package_cost: r2(cost) } };
}

/** Insumos que ainda podem entrar na OC: uma linha por insumo, filtrados pela busca (sem acento). */
export function addableIngredients<T extends { id: string; name: string }>(ingredients: T[], items: PoItem[], search = ''): T[] {
  const used = new Set(items.map(i => i.ingredient_id)), q = plain(search);
  return ingredients.filter(i => !used.has(i.id) && (!q || plain(i.name).includes(q)));
}

/** Dias de atraso da entrega: só conta para OC enviada com data prevista já vencida. */
export function deliveryDelayDays(status: string, expectedDate: string | null, today: string): number {
  if (status !== 'enviada' || !expectedDate) return 0;
  const day = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd) / 86400000; };
  return Math.max(0, Math.round(day(today) - day(expectedDate)));
}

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

export interface ReceivedOrder { id: string; number: string; received_at: string | null; purchase_order_items: PoItem[] }
export interface CostIngredient { id: string; name: string; unit: string; kind: string; package_size: number; package_cost: number; last_purchase_order_id?: string | null; last_purchase_date?: string | null }
export interface CostProposal {
  ingredient_id: string; name: string; unit: string; order_id: string; order_number: string; received_date: string;
  oldSize: number; oldCost: number; newSize: number; newCost: number; oldPerUnit: number; newPerUnit: number; variationPct: number | null;
}

/**
 * Custo sugerido pelas compras recebidas: para cada ingrediente comprado, a linha da ordem recebida mais recente.
 * Só sugere (quem aplica é o operador). Fica de fora: preparo, linha sem preço, ordem já aplicada/mantida, compra anterior a uma
 * atualização mais nova do custo e linha que não muda nada. Maior variação primeiro.
 */
export function purchaseCostProposals(ingredients: CostIngredient[], orders: ReceivedOrder[]): CostProposal[] {
  const received = orders.filter(o => o.received_at).sort((a, b) => String(b.received_at).localeCompare(String(a.received_at)));
  const out: CostProposal[] = [];
  for (const ing of ingredients) {
    if (ing.kind === 'preparo') continue;
    for (const o of received) {
      const line = o.purchase_order_items.find(i => i.ingredient_id === ing.id && Number(i.packages) > 0 && Number(i.package_cost) > 0);
      if (!line) continue;
      const date = String(o.received_at).slice(0, 10);
      // A compra mais recente é a única que vale: se ela já foi tratada ou ficou para trás de uma atualização manual, não sugere uma mais antiga.
      if (ing.last_purchase_order_id === o.id || (ing.last_purchase_date && ing.last_purchase_date > date)) break;
      const oldSize = Number(ing.package_size), oldCost = Number(ing.package_cost);
      const newSize = Number(line.quantity) > 0 ? r4(Number(line.quantity) / Number(line.packages)) : oldSize;
      const newCost = r2(Number(line.package_cost));
      if (newSize === oldSize && newCost === oldCost) break;
      const oldPerUnit = oldSize > 0 ? r4(oldCost / oldSize) : 0, newPerUnit = newSize > 0 ? r4(newCost / newSize) : 0;
      out.push({ ingredient_id: ing.id, name: ing.name, unit: ing.unit, order_id: o.id, order_number: o.number, received_date: date, oldSize, oldCost, newSize, newCost, oldPerUnit, newPerUnit,
        variationPct: oldPerUnit > 0 ? r2(((newPerUnit - oldPerUnit) / oldPerUnit) * 100) : null });
      break;
    }
  }
  return out.sort((a, b) => Math.abs(b.variationPct ?? 0) - Math.abs(a.variationPct ?? 0) || a.name.localeCompare(b.name));
}
