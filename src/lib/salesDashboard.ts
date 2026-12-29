// Aba Vendas do Dashboard: resume as vendas importadas da Saipos e os relatórios de itens. Somente leitura — nunca lança no financeiro.
import { recipeCatalog, withPreparationCosts, type Ingredient, type PreparationItem, type Recipe } from '@/lib/factoryRules';
import { pricingRow } from '@/lib/pricingRules';
import type { SoldItem, SoldOption } from '@/lib/itemSalesRules';

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (v: unknown) => Number(v) || 0;
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export interface SalesBucket { name: string; orders: number; gross: number; sharePct: number }
export interface SalesSummary {
  orders: number; gross: number; discount: number; deliveryFee: number; net: number;
  cancelledOrders: number; cancelledGross: number;
  /** Faturamento ÷ pedidos; null sem pedidos. */
  ticket: number | null;
  /** Faturamento ÷ dias que tiveram venda; null sem vendas. */
  dailyAverage: number | null;
  /** Contra o período anterior de mesmo tamanho; null quando ele não tem vendas. */
  variationPct: number | null;
  leader: SalesBucket | null;
  byChannel: SalesBucket[]; byPayment: SalesBucket[];
  byDay: { day: string; orders: number; gross: number }[];
  byUnit: { unitId: string | null; orders: number; gross: number; sharePct: number }[];
}

/** Interpreta a resposta de `sales_dashboard` (já sem cancelados) e deriva ticket, média, variação e participações. */
export function salesSummary(raw: unknown): SalesSummary {
  type Row = Record<string, unknown>;
  const o = (raw ?? {}) as { totals?: Row; cancelled?: Row; previous?: Row; by_channel?: unknown; by_payment?: unknown; by_day?: unknown; by_unit?: unknown };
  const gross = r2(num(o.totals?.gross)), orders = num(o.totals?.orders);
  const share = (g: number) => (gross > 0 ? r2((g / gross) * 100) : 0);
  const buckets = (list: unknown): SalesBucket[] => (Array.isArray(list) ? list : []).map((b: Row) => ({ name: String(b.name), orders: num(b.orders), gross: r2(num(b.gross)), sharePct: share(num(b.gross)) }));
  const byChannel = buckets(o.by_channel), byPayment = buckets(o.by_payment);
  const byDay = (Array.isArray(o.by_day) ? o.by_day : []).map((d: Row) => ({ day: String(d.day), orders: num(d.orders), gross: r2(num(d.gross)) }));
  const prev = num(o.previous?.gross);
  return {
    orders, gross, discount: r2(num(o.totals?.discount)), deliveryFee: r2(num(o.totals?.delivery_fee)), net: r2(num(o.totals?.net)),
    cancelledOrders: num(o.cancelled?.orders), cancelledGross: r2(num(o.cancelled?.gross)),
    ticket: orders > 0 ? r2(gross / orders) : null,
    dailyAverage: byDay.length ? r2(gross / byDay.length) : null,
    variationPct: prev > 0 ? r2(((gross - prev) / prev) * 100) : null,
    leader: byChannel[0] ?? null,
    byChannel, byPayment, byDay,
    byUnit: (Array.isArray(o.by_unit) ? o.by_unit : []).map((u: Row) => ({ unitId: (u.unit_id as string | null) ?? null, orders: num(u.orders), gross: r2(num(u.gross)), sharePct: share(num(u.gross)) })),
  };
}

/** Meses (AAAA-MM) tocados pelo período: os relatórios de itens são salvos por mês inteiro. */
export function monthsInPeriod(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  for (let i = 0; i < 240; i++) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    if (k > end) break;
    out.push(k);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

/** Junta relatórios de itens de vários meses/lojas: mesmo item (pelo nome) soma quantidade e faturamento. */
export function mergeItemReports(reports: { items: SoldItem[] | null; options: SoldOption[] | null }[]) {
  const map = new Map<string, SoldItem>();
  const options: SoldOption[] = [];
  for (const r of reports) {
    for (const i of r.items ?? []) {
      const k = norm(i.name); const b = map.get(k) ?? { name: i.name, quantity: 0, total: 0 };
      b.quantity += num(i.quantity); b.total = r2(b.total + num(i.total)); map.set(k, b);
    }
    options.push(...(r.options ?? []));
  }
  return { items: [...map.values()], options };
}

export interface CostProduct { id: string; name: string; code?: string | null; cookies_per_package: number; price: number; factory_price: number | null; transport_pack_cost: number; store_finish_cost: number; store_pack_cost: number }
/** Custo de cada produto na loja, pela mesma cadeia do painel de Precificação (ficha → preço da fábrica → finalização e embalagem). */
export function productStoreCosts(products: CostProduct[], recipes: Recipe[], ingredients: Ingredient[], prepItems: PreparationItem[]) {
  const catalog = new Map(recipeCatalog(products, recipes, withPreparationCosts(ingredients, prepItems)).map(c => [c.product_id, c]));
  return products.map(p => {
    const c = catalog.get(p.id);
    const unitCost = c?.status === 'pronta' && c.perUnit !== null ? Math.round(c.perUnit * Number(p.cookies_per_package || 1) * 10000) / 10000 : null;
    return { name: p.name, storeCost: pricingRow({ packageCost: unitCost, transport_pack_cost: p.transport_pack_cost, factory_price: p.factory_price, store_finish_cost: p.store_finish_cost, store_pack_cost: p.store_pack_cost, price: p.price }).storeCost };
  });
}

/**
 * Margem bruta estimada dos itens vendidos: só entra o item cujo nome é igual ao de um produto com custo na loja conhecido.
 * `coveragePct` diz quanto do faturamento teve custo ligado; sem nenhum item ligado, a margem fica desconhecida (null).
 */
export function itemsMargin(items: SoldItem[], costs: { name: string; storeCost: number | null }[]) {
  const byName = new Map(costs.filter(c => c.storeCost !== null && c.storeCost > 0).map(c => [norm(c.name), c.storeCost as number]));
  let revenue = 0, matched = 0, cost = 0;
  for (const i of items) {
    revenue += num(i.total);
    const c = byName.get(norm(i.name));
    if (c === undefined || num(i.total) <= 0) continue;
    matched += num(i.total); cost += num(i.quantity) * c;
  }
  return {
    revenue: r2(revenue), matchedRevenue: r2(matched), cost: r2(cost), profit: r2(matched - cost),
    marginPct: matched > 0 ? r2(((matched - cost) / matched) * 100) : null,
    coveragePct: revenue > 0 ? r2((matched / revenue) * 100) : 0,
  };
}
