import { describe, it, expect } from 'vitest';
import { directSalesByUnitMonth, monthEnd } from '@/lib/saiposIntegration';
import { parseSaiposSheet } from '@/lib/channelRules';

describe('integração de vendas Saipos', () => {
  it('soma só balcão/ficha e telefone, sem iFood, Neemo e cancelados', () => {
    const r = directSalesByUnitMonth([
      { unit_id: 'u', sold_at: '2026-10-02', net: 10, sale_type: 'Ficha', status: null },
      { unit_id: 'u', sold_at: '2026-10-03', net: 5, sale_type: 'Telefone', status: 'Entregue' },
      { unit_id: 'u', sold_at: '2026-10-03', net: 50, sale_type: 'iFood', status: null },
      { unit_id: 'u', sold_at: '2026-10-03', net: 40, sale_type: 'Neemo', status: null },
      { unit_id: 'u', sold_at: '2026-10-04', net: 7, sale_type: 'Balcão', status: 'Cancelado' },
    ]);
    expect(r).toEqual([{ unit_id: 'u', month: '2026-10', orders: 2, net: 15 }]);
  });
  it('fim do mês', () => { expect(monthEnd('2026-02')).toBe('2026-02-28'); });
  it('número do pedido que reinicia a cada dia não descarta vendas', () => {
    const rows = [['Pedido', 'Data', 'Total', 'Tipo'], [1, '01/10/2026', 10, 'Ficha'], [1, '02/10/2026', 12, 'Ficha']];
    expect(parseSaiposSheet(rows)).toHaveLength(2);
  });
});
