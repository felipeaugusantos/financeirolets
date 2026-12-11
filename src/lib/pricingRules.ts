// Painel de precificação: do custo da ficha ao preço da fábrica e ao preço de balcão. Só consulta e cadastro de preços: não lança no financeiro.
import { marginLevel, type MarginLevel } from './factoryRules';

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
/** Centavo para cima (com folga para o erro de ponto flutuante): o preço sugerido nunca fica abaixo do alvo. */
const ceil2 = (v: number) => Math.ceil(Math.round(v * 1e6) / 1e4) / 100;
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

/** Preço que entrega a margem desejada sobre o preço: custo ÷ (1 − margem), no centavo para cima. */
export const priceForMargin = (cost: number | null, marginPct: number) =>
  cost !== null && cost > 0 && marginPct >= 0 && marginPct < 100 ? ceil2(cost / (1 - marginPct / 100)) : null;
/** Preço de balcão que deixa o custo na vitrine no CMV desejado: custo ÷ CMV, no centavo para cima. */
export const priceForCmv = (storeCost: number | null, cmvPct: number) =>
  storeCost !== null && storeCost > 0 && cmvPct > 0 && cmvPct <= 100 ? ceil2(storeCost / (cmvPct / 100)) : null;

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

/** Canais de venda com taxas próprias. As taxas são cadastradas pela empresa (nada vem preenchido por suposição). */
export const SALES_CHANNELS = [
  { key: 'balcao', label: 'Balcão' },
  { key: 'ifood', label: 'iFood' },
  { key: 'eventos', label: 'Eventos e encomendas' },
] as const;
export type SalesChannelKey = (typeof SALES_CHANNELS)[number]['key'];
/** Percentuais sobre o preço de venda: comissão do canal, taxa de pagamento (cartão/Pix) e imposto sobre a venda. */
export interface ChannelRates { commission_pct: number; payment_fee_pct: number; tax_pct: number }

/** Soma das taxas do canal, em % do preço. */
export const channelFeesPct = (r: ChannelRates) => r4(n(r.commission_pct) + n(r.payment_fee_pct) + n(r.tax_pct));

/**
 * Margem real de um produto num canal: preço − taxas do canal − custo na vitrine.
 * Mesmo preço em todos os canais (o produto tem um só preço de balcão); null quando faltam custo ou preço.
 */
export function channelMargin(storeCost: number | null, price: number, rates: ChannelRates) {
  const p = n(price);
  if (storeCost === null || !(p > 0)) return null;
  const feesPct = channelFeesPct(rates);
  const fees = r2((p * feesPct) / 100);
  const received = r2(p - fees);
  const profit = r2(received - storeCost);
  const marginPct = r2((profit / p) * 100);
  return { feesPct, fees, received, profit, marginPct, level: marginLevel(marginPct) };
}

/** Preço que entrega a margem desejada depois das taxas do canal: custo ÷ (1 − taxas − margem). */
export function priceForChannelMargin(storeCost: number | null, rates: ChannelRates, marginPct: number) {
  const denom = 1 - (channelFeesPct(rates) + marginPct) / 100;
  return storeCost !== null && storeCost > 0 && marginPct >= 0 && denom > 0 ? r2(storeCost / denom) : null;
}

/** Lê um percentual digitado ("12", "12,5", "12.5%"); vazio vale zero; null quando inválido ou fora de 0–100. */
export function parsePercentInput(text: string): number | null {
  const t = String(text ?? '').replace(/%/g, '').replace(/\s/g, '');
  if (!t) return 0;
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const v = Number(t.replace(',', '.'));
  return v >= 0 && v <= 100 ? r2(v) : null;
}

/** Queda mínima de margem (em pontos percentuais) que gera aviso, mesmo sem trocar de faixa. */
export const MARGIN_DROP_ALERT_PTS = 2;
export interface MarginBaseline { factory_margin_pct: number | null; store_margin_pct: number | null }
export interface MarginAlert { scope: 'fabrica' | 'loja'; from: number; to: number; dropPts: number; levelFrom: MarginLevel; levelTo: MarginLevel }
const LEVEL_RANK: Record<MarginLevel, number> = { baixa: 0, atencao: 1, boa: 2 };

/**
 * Avisos de margem que piorou desde a última revisão: queda de {MARGIN_DROP_ALERT_PTS} pontos ou mais, ou mudança para uma faixa pior.
 * Compara a margem da fábrica e a da loja com a referência salva; sem referência ou sem margem atual não há aviso.
 */
export function marginAlerts(current: Pick<PricingRow, 'factoryMarginPct' | 'storeMarginPct'>, baseline: MarginBaseline | undefined): MarginAlert[] {
  if (!baseline) return [];
  const out: MarginAlert[] = [];
  const check = (scope: 'fabrica' | 'loja', from: number | null, to: number | null, level: (pct: number) => MarginLevel) => {
    if (from === null || to === null) return;
    const dropPts = r2(from - to);
    const levelFrom = level(Number(from)), levelTo = level(to);
    if (dropPts >= MARGIN_DROP_ALERT_PTS || LEVEL_RANK[levelTo] < LEVEL_RANK[levelFrom]) out.push({ scope, from: Number(from), to, dropPts, levelFrom, levelTo });
  };
  check('fabrica', baseline.factory_margin_pct === null ? null : Number(baseline.factory_margin_pct), current.factoryMarginPct, factoryMarginLevel);
  check('loja', baseline.store_margin_pct === null ? null : Number(baseline.store_margin_pct), current.storeMarginPct, marginLevel);
  return out;
}

/** Reajuste em lote: o que reajustar e o final comercial do preço de balcão. */
export type RepriceScope = 'fabrica' | 'loja' | 'ambos';
export type RetailEnding = 'exato' | 'final90' | 'meio';
export interface RepriceOptions { scope: RepriceScope; marginPct: number; cmvPct: number; ending: RetailEnding }

/** Final comercial do preço de balcão, sempre para cima (o CMV nunca passa do desejado): ,90 ou ,00/,50. Não se aplica ao preço da fábrica. */
export function roundRetailPrice(value: number, ending: RetailEnding) {
  const cents = Math.round(value * 100);
  if (ending === 'final90') return (Math.max(0, Math.ceil((cents - 90) / 100)) * 100 + 90) / 100;
  if (ending === 'meio') return (Math.ceil(cents / 50) * 50) / 100;
  return cents / 100;
}

/**
 * Reajuste de um produto pelos alvos: preço da fábrica pela margem desejada (centavos exatos) e preço de balcão pelo CMV desejado
 * (com final comercial). Em 'ambos' o balcão é calculado em cadeia, já sobre o novo preço da fábrica.
 * `factory` e `price` só vêm quando o valor muda; sem custo da ficha nada é sugerido.
 */
export function repricePlan(p: PricingInput, o: RepriceOptions) {
  const before = pricingRow(p);
  const factoryTo = o.scope === 'loja' ? null : priceForMargin(before.factoryCost, o.marginPct);
  const chained = pricingRow({ ...p, factory_price: factoryTo ?? p.factory_price });
  const raw = o.scope === 'fabrica' ? null : priceForCmv(chained.storeCost, o.cmvPct);
  const priceTo = raw === null ? null : roundRetailPrice(raw, o.ending);
  return {
    before,
    after: pricingRow({ ...p, factory_price: factoryTo ?? p.factory_price, price: priceTo ?? p.price }),
    factory: factoryTo !== null && factoryTo !== before.factoryPrice ? { from: before.factoryPrice, to: factoryTo } : null,
    price: priceTo !== null && priceTo !== before.price ? { from: before.price, to: priceTo } : null,
    noCost: before.factoryCost === null,
  };
}
