// Painel de precificação: do custo da ficha ao preço da fábrica e ao preço de balcão. Só consulta e cadastro de preços: não lança no financeiro.
import { marginLevel, type MarginLevel } from './factoryRules';

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const n = (v: unknown) => Number(v) || 0;

/** Faixas da margem da fábrica ao vender para as lojas: saudável a partir de 35%, atenção a partir de 30%. */
export const FACTORY_HEALTHY_MARGIN_PCT = 35;
export const FACTORY_MIN_MARGIN_PCT = 30;
export const factoryMarginLevel = (pct: number): MarginLevel => (pct >= FACTORY_HEALTHY_MARGIN_PCT ? 'boa' : pct >= FACTORY_MIN_MARGIN_PCT ? 'atencao' : 'baixa');

/** Lê um custo por unidade com até 4 casas ("0,0763", "1.234,56", "R$ 2"); vazio vale zero; null quando inválido. */
export function parseUnitCostInput(text: string): number | null {
  const t = String(text ?? '').replace(/R\$/gi, '').replace(/\s/g, '');
  if (!t) return 0;
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(v) && v >= 0 ? r4(v) : null;
}

export interface PricingInput {
  /** Custo da ficha técnica por unidade vendida; null quando a ficha não está pronta. */
  packageCost: number | null;
  transport_pack_cost: number;
  factory_price: number | null;
  store_finish_cost: number;
  store_pack_cost: number;
  price: number;
}

/**
 * Cadeia de um produto: custo na fábrica (ficha + embalagem de transporte) → preço da fábrica para a loja →
 * custo na vitrine (preço da fábrica + finalização + embalagem individual) → preço de balcão.
 * Sem preço da fábrica definido, a loja é calculada a partir do custo da fábrica.
 */
export function pricingRow(p: PricingInput) {
  const factoryCost = p.packageCost !== null && p.packageCost > 0 ? r4(p.packageCost + n(p.transport_pack_cost)) : null;
  const factoryPrice = n(p.factory_price) > 0 ? n(p.factory_price) : null;
  const priced = factoryCost !== null && factoryPrice !== null;
  const factoryMarginPct = priced ? r2(((factoryPrice - factoryCost) / factoryPrice) * 100) : null;
  const base = factoryPrice ?? factoryCost;
  const storeCost = base !== null ? r4(base + n(p.store_finish_cost) + n(p.store_pack_cost)) : null;
  const price = n(p.price);
  const cmvPct = storeCost !== null && price > 0 ? r2((storeCost / price) * 100) : null;
  const storeMarginPct = cmvPct === null ? null : r2(100 - cmvPct);
  return {
    factoryCost, factoryPrice, factoryMarginPct,
    factoryLevel: factoryMarginPct === null ? null : factoryMarginLevel(factoryMarginPct),
    factoryProfit: priced ? r2(factoryPrice - factoryCost) : null,
    storeBase: (factoryPrice !== null ? 'preco' : 'custo') as 'preco' | 'custo',
    storeCost, price, cmvPct, storeMarginPct,
    storeLevel: storeMarginPct === null ? null : marginLevel(storeMarginPct),
    storeProfit: cmvPct === null || storeCost === null ? null : r2(price - storeCost),
  };
}
export type PricingRow = ReturnType<typeof pricingRow>;

/** Preço que entrega a margem desejada sobre o preço: custo ÷ (1 − margem). */
export const priceForMargin = (cost: number | null, marginPct: number) =>
  cost !== null && cost > 0 && marginPct >= 0 && marginPct < 100 ? r2(cost / (1 - marginPct / 100)) : null;
/** Preço de balcão que deixa o custo na vitrine no CMV desejado: custo ÷ CMV. */
export const priceForCmv = (storeCost: number | null, cmvPct: number) =>
  storeCost !== null && storeCost > 0 && cmvPct > 0 && cmvPct <= 100 ? r2(storeCost / (cmvPct / 100)) : null;

/** Médias simples do cardápio: só entram produtos com o número calculado. */
export function pricingSummary(rows: PricingRow[]) {
  const avg = (list: number[]) => (list.length ? r2(list.reduce((s, v) => s + v, 0) / list.length) : null);
  const factory = rows.flatMap(r => (r.factoryMarginPct === null ? [] : [r.factoryMarginPct]));
  const cmv = rows.flatMap(r => (r.cmvPct === null ? [] : [r.cmvPct]));
  return {
    factoryMarginAvg: avg(factory), factoryPriced: factory.length,
    factoryLow: rows.filter(r => r.factoryLevel === 'baixa').length,
    cmvAvg: avg(cmv), storePriced: cmv.length,
    storeBelowHealthy: rows.filter(r => r.storeLevel && r.storeLevel !== 'boa').length,
    withoutFactoryPrice: rows.filter(r => r.factoryCost !== null && r.factoryPrice === null).length,
  };
}
