import { describe, it, expect } from 'vitest';
import { parseBenefits } from '@/lib/ifoodBenefits';

describe('parseBenefits (iFood benefits)', () => {
  it('separa desconto da loja e subsídio do iFood, inclusive no frete', () => {
    const r = parseBenefits([
      { value: 15, target: 'CART', sponsorshipValues: [{ name: 'MERCHANT', value: 10 }, { name: 'IFOOD', value: 5 }] },
      { value: 6.99, target: 'DELIVERY_FEE', sponsorshipValues: [{ name: 'IFOOD', value: 6.99 }] },
    ]);
    expect(r).toMatchObject({ merchantPromo: 10, ifoodPromo: 11.99, deliveryIfood: 6.99, deliveryMerchant: 0, itemsMerchant: 10, itemsIfood: 5, total: 21.99 });
  });
  it('frete grátis bancado pela loja conta como custo da loja', () => {
    const r = parseBenefits([{ value: 5, target: 'DELIVERY_FEE', sponsorshipValues: [{ name: 'MERCHANT', value: '5' }] }]);
    expect(r.deliveryMerchant).toBe(5);
    expect(r.ifoodPromo).toBe(0);
  });
  it('patrocinador desconhecido não vira desconto da loja nem do iFood', () => {
    const r = parseBenefits([{ value: 3, target: 'ITEM', sponsorshipValues: [{ name: 'EXTERNAL', value: 3 }] }]);
    expect(r).toMatchObject({ merchantPromo: 0, ifoodPromo: 0, otherPromo: 3, total: 3 });
  });
  it('lista vazia ou ausente retorna zeros', () => {
    expect(parseBenefits(undefined).total).toBe(0);
    expect(parseBenefits([]).merchantPromo).toBe(0);
  });
});
