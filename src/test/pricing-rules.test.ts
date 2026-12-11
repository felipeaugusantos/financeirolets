import { describe, expect, it } from 'vitest';
import { factoryMarginLevel, parseUnitCostInput, priceForCmv, priceForMargin, pricingRow, pricingSummary } from '@/lib/pricingRules';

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
  it('preço sugerido: margem de 30% na Floresta Negra pede R$ 4,63; CMV de 25% no Kinder pede R$ 22,35', () => {
    expect(priceForMargin(3.2419, 30)).toBe(4.63);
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
