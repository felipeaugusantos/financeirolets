// Vendas diretas da Saipos (balcão/ficha e telefone) prontas para integrar ao financeiro.
// iFood e Neemo ficam de fora: esse dinheiro entra pelos repasses e conciliação.
export type DirectSale = { unit_id: string | null; sold_at: string | null; net: number; sale_type: string | null; status: string | null };
export const isDirectSale = (t: string | null) => !!t && /balc|ficha|telefone/i.test(t) && !/ifood|neemo/i.test(t);
export const monthEnd = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export function directSalesByUnitMonth(sales: DirectSale[]) {
  const out: Record<string, { unit_id: string; month: string; orders: number; net: number }> = {};
  for (const s of sales) {
    if (!s.unit_id || !s.sold_at || !isDirectSale(s.sale_type) || (s.status && /cancel/i.test(s.status))) continue;
    const month = s.sold_at.slice(0, 7);
    const b = (out[`${s.unit_id}|${month}`] ??= { unit_id: s.unit_id, month, orders: 0, net: 0 });
    b.orders++; b.net = Math.round((b.net + Number(s.net || 0)) * 100) / 100;
  }
  return Object.values(out).sort((a, b) => b.month.localeCompare(a.month));
}
