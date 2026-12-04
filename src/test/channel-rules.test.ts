import { describe, it, expect } from 'vitest';
import { funnelSummary, parseSaiposSheet, channelTotals } from '@/lib/channelRules';

describe('funil e canais', () => {
  it('agrupa pedidos ativos por etapa', () => {
    const r = funnelSummary([{ status: 'pendente', total_amount: 10.1, quantity_boxes: 2 }, { status: 'pendente', total_amount: 5, quantity_boxes: 1 }, { status: 'pendente', total_amount: 99, quantity_boxes: 9, active: false }, { status: 'cancelado', total_amount: 7, quantity_boxes: 1 }]);
    expect(r.pendente).toEqual({ count: 2, amount: 15.1, boxes: 3 });
    expect(r.em_producao.count).toBe(0);
  });
  it('lê planilha Saipos sem duplicar pedidos e calcula líquido', () => {
    const s = parseSaiposSheet([['Relatório'], ['Pedido', 'Data', 'Total', 'Desconto', 'Forma de pagamento'], ['101', '05/11/2026', 'R$ 50,00', '5,00', 'Pix'], ['101', '05/11/2026', '50', '0', 'Pix'], ['Total', '', '50', '', '']]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ externalId: '05/11/2026|101', soldAt: '2026-11-05', gross: 50, net: 45, payment: 'Pix' });
  });
  it('totais por canal ignoram cancelados', () => {
    const t = channelTotals([{ channel: 'saipos', gross: 10, net: 9, status: 'Concluído' }, { channel: 'saipos', gross: 20, net: 20, status: 'Cancelado' }, { channel: 'ifood', gross: 30, net: 25, status: null }]);
    expect(t.saipos).toEqual({ count: 1, gross: 10, net: 9 });
    expect(t.ifood.net).toBe(25);
  });
});
