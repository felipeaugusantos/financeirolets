import { describe, expect, it } from 'vitest';
import { itemsMargin, mergeItemReports, monthsInPeriod, salesSummary } from '@/lib/salesDashboard';

describe('aba Vendas do Dashboard', () => {
  it('deriva ticket médio, média por dia com venda, variação e canal líder', () => {
    const s = salesSummary({
      totals: { orders: 4, gross: 200, discount: 10, delivery_fee: 6, net: 190 },
      cancelled: { orders: 1, gross: 30 }, previous: { orders: 3, gross: 160 },
      by_channel: [{ name: 'iFood', orders: 3, gross: 150 }, { name: 'Balcão', orders: 1, gross: 50 }],
      by_payment: [{ name: 'Pix', orders: 4, gross: 200 }],
      by_day: [{ day: '2026-12-01', orders: 3, gross: 120 }, { day: '2026-12-02', orders: 1, gross: 80 }],
      by_unit: [{ unit_id: 'u1', orders: 4, gross: 200 }],
    });
    expect(s.ticket).toBe(50);
    expect(s.dailyAverage).toBe(100);
    expect(s.variationPct).toBe(25);
    expect(s.leader).toMatchObject({ name: 'iFood', sharePct: 75 });
    expect(s.cancelledOrders).toBe(1);
  });

  it('sem vendas não inventa ticket, média nem variação', () => {
    const s = salesSummary({ totals: { orders: 0, gross: 0 }, previous: { orders: 0, gross: 0 } });
    expect(s).toMatchObject({ ticket: null, dailyAverage: null, variationPct: null, leader: null, byChannel: [] });
    expect(salesSummary(null).gross).toBe(0);
  });

  it('lista os meses tocados pelo período, inclusive na virada do ano', () => {
    expect(monthsInPeriod('2026-11-15', '2027-01-03')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(monthsInPeriod('2026-12-01', '2026-12-17')).toEqual(['2026-12']);
  });

  it('soma o mesmo item de meses diferentes pelo nome', () => {
    const m = mergeItemReports([
      { items: [{ name: 'Cookie Pistache', quantity: 2, total: 40 }], options: [{ group: 'Escolha', name: 'Nutella', quantity: 1, total: 0 }] },
      { items: [{ name: 'cookie  pistache', quantity: 3, total: 60 }, { name: 'Café', quantity: 1, total: 8 }], options: null },
    ]);
    expect(m.items).toEqual([{ name: 'Cookie Pistache', quantity: 5, total: 100 }, { name: 'Café', quantity: 1, total: 8 }]);
    expect(m.options).toHaveLength(1);
  });

  it('margem estimada usa só itens com custo conhecido e informa a cobertura', () => {
    const r = itemsMargin(
      [{ name: 'Cookie Pistache', quantity: 10, total: 200 }, { name: 'Combo 4 cookies', quantity: 5, total: 300 }],
      [{ name: 'Cookie Pistache', storeCost: 5 }, { name: 'Combo 4 cookies', storeCost: null }],
    );
    expect(r).toMatchObject({ matchedRevenue: 200, cost: 50, profit: 150, marginPct: 75, coveragePct: 40 });
    expect(itemsMargin([{ name: 'Café', quantity: 1, total: 8 }], []).marginPct).toBeNull();
  });
});
