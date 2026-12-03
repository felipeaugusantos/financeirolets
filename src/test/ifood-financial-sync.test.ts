import { describe, it, expect } from 'vitest';
import { syncSchema, mapSale, mapSettlement, listOf, ifoodFailure } from '../../supabase/functions/ifood-financial-sync/rules';

const store = '11111111-1111-4111-8111-111111111111';
describe('Sincronização financeira iFood (somente leitura)', () => {
  it('limita o período a 31 dias e exige ordem das datas', () => {
    expect(syncSchema.safeParse({ storeId: store, from: '2026-11-01', to: '2026-11-30' }).success).toBe(true);
    expect(syncSchema.safeParse({ storeId: store, from: '2026-11-30', to: '2026-11-01' }).success).toBe(false);
    expect(syncSchema.safeParse({ storeId: store, from: '2026-09-01', to: '2026-11-30' }).success).toBe(false);
  });
  it('venda vira registro informativo do canal ifood com desconto da loja', () => {
    const row = mapSale({ orderId: 'abc', orderDate: '2026-11-10T20:00:00Z', billingSummary: { totalBag: 100, deliveryFee: 8, merchantBenefits: 10, netValue: 72.5 } }, 'u1');
    expect(row).toMatchObject({ channel: 'ifood', unit_id: 'u1', external_id: 'abc', sold_at: '2026-11-10', gross: 100, discount: 10, delivery_fee: 8, net: 72.5 });
  });
  it('sem líquido informado, usa bruto menos desconto; sem id, ignora', () => {
    expect(mapSale({ id: 'x', grossValue: 50, merchantPromo: 5 }, null)!.net).toBe(45);
    expect(mapSale({ grossValue: 50 }, null)).toBeNull();
  });
  it('repasse guarda datas e valores e aceita envelopes', () => {
    const list = listOf({ data: [{ id: 's1', paymentDate: '2026-11-12', startDateCalculation: '2026-11-03', endDateCalculation: '2026-11-09', grossValue: '1000.10', netValue: 812.345 }] });
    expect(mapSettlement(list[0], store)).toMatchObject({ external_id: 's1', payment_date: '2026-11-12', period_start: '2026-11-03', period_end: '2026-11-09', gross: 1000.1, net: 812.35 });
  });
  it('erros do iFood viram mensagens sem expor o corpo', () => {
    expect(ifoodFailure(401).error).toMatch(/Credenciais/);
    expect(ifoodFailure(429).status).toBe(429);
  });
});
