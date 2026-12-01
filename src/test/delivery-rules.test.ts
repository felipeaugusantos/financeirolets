import { describe, it, expect } from 'vitest';
import { runTotal, costPerDelivery, skuTaken } from '@/lib/deliveryRules';

describe('custo de entregador', () => {
  it('soma fixo + entregas × valor + extras', () => {
    expect(runTotal({ fixed_amount: 50, per_delivery_amount: 4.5, deliveries: 10, extras: 5 })).toBe(100);
  });
  it('custo médio por entrega e sem entregas', () => {
    expect(costPerDelivery({ fixed_amount: 50, per_delivery_amount: 5, deliveries: 10 })).toBe(10);
    expect(costPerDelivery({ fixed_amount: 50, per_delivery_amount: 5, deliveries: 0 })).toBeNull();
  });
});

describe('SKU único', () => {
  const products = [{ id: 'a', code: 'CK-01', active: true }, { id: 'b', code: 'CK-02', active: false }];
  it('bloqueia código repetido ignorando espaços e caixa', () => { expect(skuTaken(' ck-01 ', products)).toBe(true); });
  it('permite o próprio produto e códigos de arquivados', () => {
    expect(skuTaken('CK-01', products, 'a')).toBe(false);
    expect(skuTaken('CK-02', products)).toBe(false);
  });
});
