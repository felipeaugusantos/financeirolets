// Análise de itens vendidos (relatório "Itens Vendidos" da Saipos). Somente leitura: não gera lançamentos nem altera DRE.
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const num = (v: unknown) => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[^\d,.-]/g, ''); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };

export interface SoldItem { name: string; quantity: number; total: number }
export interface SoldOption extends SoldItem { group: string }
export interface ItemsReport { from: string | null; to: string | null; items: SoldItem[]; options: SoldOption[] }

/** Lê o relatório: itens principais até o bloco "Opções"; depois, grupos ("Escolha 2 Cookie:") com linhas "- sabor". */
export function parseItemsSold(rows: unknown[][]): ItemsReport {
  let from: string | null = null, to: string | null = null;
  const di = rows.findIndex(r => norm(r[0]).startsWith('data inicial'));
  if (di >= 0 && rows[di + 1]) { from = String(rows[di + 1][0] ?? '').trim() || null; to = String(rows[di + 1][1] ?? '').trim() || null; }
  const items: SoldItem[] = [], options: SoldOption[] = [];
  let mode: 'none' | 'items' | 'options' = 'none'; let group = '';
  for (const r of rows) {
    const a = norm(r[0]);
    if (a === 'itens' && norm(r[1]) === 'quantidade') { mode = 'items'; continue; }
    if (a === 'opcoes' && norm(r[1]) === 'quantidade') { mode = 'options'; continue; }
    if (!a || mode === 'none') continue;
    const raw = String(r[0]).trim();
    const hasQty = String(r[1] ?? '').trim() !== '';
    if (mode === 'items') { if (hasQty && !/^total/.test(a)) items.push({ name: raw, quantity: num(r[1]), total: num(r[2]) }); continue; }
    if (!hasQty) { group = raw.replace(/:$/, '').trim(); continue; }
    options.push({ group, name: raw.replace(/^-\s*/, '').trim(), quantity: num(r[1]), total: num(r[2]) });
  }
  return { from, to, items, options };
}

export type AbcClass = 'A' | 'B' | 'C';
export interface AbcRow extends SoldItem { share: number; cumulative: number; abc: AbcClass; avgPrice: number }
/** Curva ABC por faturamento: A até 80% acumulado, B até 95%, C o restante. */
export function abcCurve(items: SoldItem[]): AbcRow[] {
  const sorted = [...items].filter(i => i.total > 0 || i.quantity > 0).sort((x, y) => y.total - x.total);
  const sum = sorted.reduce((s, i) => s + i.total, 0) || 1;
  let acc = 0;
  return sorted.map(i => {
    const before = acc; acc += i.total;
    const abc: AbcClass = before / sum < 0.8 ? 'A' : before / sum < 0.95 ? 'B' : 'C';
    return { ...i, share: i.total / sum * 100, cumulative: acc / sum * 100, abc, avgPrice: i.quantity ? i.total / i.quantity : 0 };
  });
}

export function itemsSummary(items: SoldItem[]) {
  const revenue = items.reduce((s, i) => s + i.total, 0), units = items.reduce((s, i) => s + i.quantity, 0);
  return { revenue: Math.round(revenue * 100) / 100, units, skus: items.length, avgPrice: units ? revenue / units : 0 };
}

const cleanFlavor = (n: string) => norm(n).replace(/\b(cookie|bem gostoso|gostoso|maravilhoso|sensacional+|sensacionaaal)\b/g, '').replace(/\s+/g, ' ').trim();
/** Sabores escolhidos dentro dos combos, somando grupos diferentes pelo nome normalizado. */
export function flavorRanking(options: SoldOption[]) {
  const m = new Map<string, { name: string; quantity: number }>();
  for (const o of options) { const k = cleanFlavor(o.name); if (!k) continue; const b = m.get(k) ?? { name: o.name, quantity: 0 }; b.quantity += o.quantity; m.set(k, b); }
  return [...m.values()].sort((a, b) => b.quantity - a.quantity);
}

/** Liga item vendido ao produto do cadastro pelo nome normalizado. */
export function matchProduct<P extends { name: string }>(name: string, products: P[]): P | undefined {
  const k = norm(name); return products.find(p => norm(p.name) === k);
}
