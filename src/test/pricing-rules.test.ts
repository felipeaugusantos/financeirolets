import { describe, expect, it } from 'vitest';
import { factoryMarginLevel, parseUnitCostInput, priceForCmv, priceForMargin, pricingRow, pricingSummary } from '@/lib/pricingRules';
import { channelFeesPct, channelMargin, priceForChannelMargin, parsePercentInput } from '@/lib/pricingRules';

// Números da planilha "Precificação Fábrica 11-02-26": abas Produtos Para Venda e Análise Preço na Ponta.
const florestaNegra = { packageCost: 3.1656, transport_pack_cost: 0.0763, factory_price: 4.26, store_finish_cost: 0.4686, store_pack_cost: 0.06, price: 16.9 };
const kinder = { packageCost: 2.2, transport_pack_cost: 0.0763, factory_price: 3.53, store_finish_cost: 1.9975, store_pack_cost: 0.06, price: 15.9 };

describe('Painel de precificação', () => {
  it('margem da fábrica = (preço para a loja − custo com embalagem de transporte) ÷ preço', () => {
    const r = pricingRow(florestaNegra);
    expect(r.factoryCost).toBe(3.2419);
    expect(r.factoryMarginPct).toBe(23.9);
    expect(r.factoryProfit).toBe(1.02);
    expect(r.factoryLevel).toBe('baixa');
  });
  it('faixas da fábrica: saudável a partir de 35%, atenção a partir de 30%', () => {
    expect([35, 34.99, 30, 29.99].map(factoryMarginLevel)).toEqual(['boa', 'atencao', 'atencao', 'baixa']);
  });
  it('custo na vitrine = preço da fábrica + finalização + embalagem individual; CMV = custo ÷ preço de balcão', () => {
    const r = pricingRow(kinder);
    expect(r.storeCost).toBe(5.5875);
    expect(r.cmvPct).toBe(35.14);
    expect(r.storeMarginPct).toBe(64.86);
    expect(r.storeProfit).toBe(10.31);
    expect(r.storeLevel).toBe('boa');
    expect(pricingRow({ packageCost: 1, transport_pack_cost: 0.0603, factory_price: 1.57, store_finish_cost: 0, store_pack_cost: 0.06, price: 9.9 }).cmvPct).toBe(16.46);
  });
  it('sem preço da fábrica, a loja é calculada a partir do custo da fábrica e não há margem da fábrica', () => {
    const r = pricingRow({ ...kinder, factory_price: null });
    expect(r.factoryMarginPct).toBeNull();
    expect(r.storeBase).toBe('custo');
    expect(r.storeCost).toBe(4.3338);
  });
  it('sem ficha pronta ou sem preço de balcão não calcula margem nem CMV', () => {
    expect(pricingRow({ ...kinder, packageCost: null, factory_price: null })).toMatchObject({ factoryCost: null, storeCost: null, cmvPct: null });
    expect(pricingRow({ ...kinder, price: 0 })).toMatchObject({ cmvPct: null, storeProfit: null });
  });
  it('preço sugerido: margem de 30% na Floresta Negra pede R$ 4,64 (centavo para cima, 4,63 daria 29,98%); CMV de 25% no Kinder pede R$ 22,35', () => {
    expect(priceForMargin(3.2419, 30)).toBe(4.64);
    expect(priceForCmv(5.5875, 25)).toBe(22.35);
    expect(priceForMargin(3.2419, 100)).toBeNull();
    expect(priceForMargin(null, 30)).toBeNull();
    expect(priceForCmv(5.5875, 0)).toBeNull();
  });
  it('resumo: médias só dos produtos com número e contagem dos que estão abaixo', () => {
    const s = pricingSummary([pricingRow(florestaNegra), pricingRow(kinder), pricingRow({ ...kinder, factory_price: null, price: 0 })]);
    expect(s).toMatchObject({ factoryPriced: 2, factoryLow: 1, storePriced: 2, storeBelowHealthy: 0, withoutFactoryPrice: 1 });
    expect(s.factoryMarginAvg).toBe(29.71);
  });
  it('lê custo por unidade com 4 casas; vazio vale zero e texto é recusado', () => {
    expect(parseUnitCostInput('0,0763')).toBe(0.0763);
    expect(parseUnitCostInput('R$ 1.234,56')).toBe(1234.56);
    expect(parseUnitCostInput('')).toBe(0);
    expect(parseUnitCostInput('abc')).toBeNull();
  });
});

describe('margem por canal (taxas)', () => {
  const ifood = { commission_pct: 12, payment_fee_pct: 3.5, tax_pct: 4 };
  const none = { commission_pct: 0, payment_fee_pct: 0, tax_pct: 0 };
  it('soma as taxas do canal', () => { expect(channelFeesPct(ifood)).toBe(19.5); expect(channelFeesPct(none)).toBe(0); });
  it('sem taxas a margem é a do CMV; com taxas cai', () => {
    expect(channelMargin(4, 10, none)).toMatchObject({ fees: 0, profit: 6, marginPct: 60 });
    expect(channelMargin(4, 10, ifood)).toMatchObject({ feesPct: 19.5, fees: 1.95, received: 8.05, profit: 4.05, marginPct: 40.5, level: 'atencao' });
  });
  it('sem custo ou sem preço não inventa margem', () => {
    expect(channelMargin(null, 10, ifood)).toBeNull();
    expect(channelMargin(4, 0, ifood)).toBeNull();
  });
  it('margem negativa quando as taxas comem o lucro', () => {
    expect(channelMargin(9, 10, ifood)).toMatchObject({ profit: -0.95, level: 'baixa' });
  });
  it('preço sugerido entrega a margem desejada depois das taxas', () => {
    const p = priceForChannelMargin(4, ifood, 60)!;
    expect(p).toBe(19.51);
    expect(Math.abs(channelMargin(4, p, ifood)!.marginPct - 60)).toBeLessThan(0.1);
    expect(priceForChannelMargin(4, ifood, 80.5)).toBeNull();
    expect(priceForChannelMargin(null, ifood, 40)).toBeNull();
  });
  it('lê percentuais digitados', () => {
    expect(parsePercentInput('12,5')).toBe(12.5);
    expect(parsePercentInput('12.5%')).toBe(12.5);
    expect(parsePercentInput('')).toBe(0);
    for (const v of ['abc', '-1', '101', '1,2,3']) expect(parsePercentInput(v)).toBeNull();
  });
});

import { readFileSync } from 'node:fs';
describe('migração 0032 (taxas por canal)', () => {
  const sql = readFileSync('drizzle/migrations/0032_channel_fee_rates.sql', 'utf8');
  it('sem taxas inventadas: os três canais nascem zerados', () => {
    expect(sql).toContain("INSERT INTO public.channel_fee_rates (channel) VALUES ('balcao'), ('ifood'), ('eventos');");
    expect(sql).not.toMatch(/commission_pct[^,)]*DEFAULT [1-9]/);
  });
  it('só admin e financeiro alteram; ninguém insere ou apaga; sem acesso anônimo', () => {
    expect(sql).toMatch(/GRANT SELECT, UPDATE ON public\.channel_fee_rates TO authenticated;/);
    expect(sql).not.toMatch(/GRANT[^;]*\banon\b/);
    const update = sql.slice(sql.indexOf('"channel_fee_rates_update"'), sql.indexOf('CREATE OR REPLACE FUNCTION'));
    expect(update).toContain("'admin'"); expect(update).toContain("'financeiro'"); expect(update).not.toContain('gerente_unidade');
  });
});

import { marginAlerts, MARGIN_DROP_ALERT_PTS } from '@/lib/pricingRules';
describe('avisos de margem que piorou', () => {
  const base = { factory_margin_pct: 40, store_margin_pct: 62 };
  it('sem referência não há aviso', () => { expect(marginAlerts({ factoryMarginPct: 10, storeMarginPct: 10 }, undefined)).toEqual([]); });
  it('avisa a queda de 2 pontos ou mais', () => {
    expect(MARGIN_DROP_ALERT_PTS).toBe(2);
    const a = marginAlerts({ factoryMarginPct: 37.5, storeMarginPct: 62 }, base);
    expect(a).toEqual([{ scope: 'fabrica', from: 40, to: 37.5, dropPts: 2.5, levelFrom: 'boa', levelTo: 'boa' }]);
  });
  it('queda pequena sem trocar de faixa não avisa; melhora também não', () => {
    expect(marginAlerts({ factoryMarginPct: 39, storeMarginPct: 61 }, base)).toEqual([]);
    expect(marginAlerts({ factoryMarginPct: 45, storeMarginPct: 70 }, base)).toEqual([]);
  });
  it('trocar para uma faixa pior avisa mesmo com queda de 1 ponto', () => {
    // loja: 60,5% (boa) → 59,5% (atenção)
    const a = marginAlerts({ factoryMarginPct: 40, storeMarginPct: 59.5 }, { factory_margin_pct: 40, store_margin_pct: 60.5 });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ scope: 'loja', levelFrom: 'boa', levelTo: 'atencao', dropPts: 1 });
  });
  it('margem ausente (hoje ou na referência) não gera aviso', () => {
    expect(marginAlerts({ factoryMarginPct: null, storeMarginPct: null }, base)).toEqual([]);
    expect(marginAlerts({ factoryMarginPct: 10, storeMarginPct: 10 }, { factory_margin_pct: null, store_margin_pct: null })).toEqual([]);
  });
  it('a migração 0037 só deixa admin, financeiro e gerente gravarem a referência', () => {
    const sql = readFileSync('drizzle/migrations/0037_pricing_baselines.sql', 'utf8');
    expect(sql).toMatch(/GRANT SELECT, INSERT, UPDATE ON public\.pricing_baselines TO authenticated;/);
    expect(sql).not.toMatch(/GRANT[^;]*(DELETE)[^;]*pricing_baselines TO authenticated|GRANT[^;]*\banon\b/);
  });
});

import { repricePlan, roundRetailPrice } from '@/lib/pricingRules';

describe('Reajuste em lote por margem', () => {
  it('preço de balcão arredonda sempre para cima: final ,90 ou ,00/,50', () => {
    expect(roundRetailPrice(14.23, 'final90')).toBe(14.9);
    expect(roundRetailPrice(13.9, 'final90')).toBe(13.9);
    expect(roundRetailPrice(13.91, 'final90')).toBe(14.9);
    expect(roundRetailPrice(14.23, 'meio')).toBe(14.5);
    expect(roundRetailPrice(14.5, 'meio')).toBe(14.5);
    expect(roundRetailPrice(14.51, 'meio')).toBe(15);
    expect(roundRetailPrice(14.23, 'exato')).toBe(14.23);
  });
  it('só fábrica: preço pela margem desejada em centavos exatos, sem arredondamento comercial, e balcão intocado', () => {
    const r = repricePlan(florestaNegra, { scope: 'fabrica', marginPct: 35, cmvPct: 25, ending: 'final90' });
    expect(r.factory).toEqual({ from: 4.26, to: 4.99 });
    expect(r.price).toBeNull();
    expect(r.after.price).toBe(16.9);
    expect(r.after.factoryMarginPct).toBe(35.03);
  });
  it('só loja: balcão pelo CMV desejado sobre o preço da fábrica atual, com final comercial', () => {
    const r = repricePlan(kinder, { scope: 'loja', marginPct: 35, cmvPct: 30, ending: 'final90' });
    expect(r.factory).toBeNull();
    expect(r.price).toEqual({ from: 15.9, to: 18.9 });
    expect(r.after.cmvPct).toBeLessThanOrEqual(30);
  });
  it('ambos: o balcão é calculado em cadeia, já sobre o novo preço da fábrica', () => {
    const r = repricePlan(florestaNegra, { scope: 'ambos', marginPct: 35, cmvPct: 25, ending: 'exato' });
    expect(r.factory?.to).toBe(4.99);
    expect(r.after.storeCost).toBe(5.5186);
    expect(r.price).toEqual({ from: 16.9, to: 22.08 });
    expect(r.after.cmvPct).toBeLessThanOrEqual(25);
  });
  it('o preço sugerido sobe ao centavo para nunca ficar abaixo do alvo', () => {
    const r = repricePlan({ ...florestaNegra, packageCost: 2.8737, transport_pack_cost: 0.0763 }, { scope: 'fabrica', marginPct: 35, cmvPct: 25, ending: 'exato' });
    expect(r.factory?.to).toBe(4.54);
    expect(r.after.factoryMarginPct).toBeGreaterThanOrEqual(35);
  });
  it('preço que já está no alvo não entra como alteração; sem custo da ficha nada é sugerido', () => {
    expect(repricePlan({ ...florestaNegra, factory_price: 4.99 }, { scope: 'fabrica', marginPct: 35, cmvPct: 25, ending: 'exato' }).factory).toBeNull();
    const semFicha = repricePlan({ ...florestaNegra, packageCost: null, factory_price: null }, { scope: 'ambos', marginPct: 35, cmvPct: 25, ending: 'final90' });
    expect([semFicha.noCost, semFicha.factory, semFicha.price]).toEqual([true, null, null]);
  });
});
