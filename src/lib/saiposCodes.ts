import { parseMoney } from '@/lib/ifoodSheet';
import { normalizeSku } from '@/lib/deliveryRules';

/** Item do cardápio lido da planilha "Códigos de integração" da Saipos (somente linhas PRATO ativas). */
export interface SaiposItem { line: number; name: string; category: string; price: number; code: string }
export interface SaiposSheet { items: SaiposItem[]; complements: number; inactive: number }
export interface CodeProduct { id: string; name: string; code: string | null; active: boolean }
export type CodeStatus = 'igual' | 'vincular' | 'trocar' | 'novo' | 'bloqueado';
export interface CodeRow { id: string; item: SaiposItem; status: CodeStatus; product?: CodeProduct; note?: string }
export interface CodePayload { updates: { id: string; name: string; code: string; code_from: string | null }[]; creates: { name: string; code: string; category: string; price: number }[] }

const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const text = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** Lê as linhas da planilha pelo nome das colunas; complementos e itens inativos ficam de fora. */
export function parseSaiposCodes(rows: unknown[][]): SaiposSheet {
  const headerAt = rows.slice(0, 15).findIndex(r => (r ?? []).some(c => norm(c) === 'codigo saipos') && (r ?? []).some(c => norm(c) === 'descricao'));
  if (headerAt < 0) throw new Error('Esta não parece ser a planilha "Códigos de integração" da Saipos (faltam as colunas Descrição e Código Saipos).');
  const header = rows[headerAt].map(norm);
  const col = (name: string) => header.indexOf(name);
  const c = { type: col('tipo'), category: col('categoria'), name: col('descricao'), price: col('preco'), code: col('codigo saipos'), inactive: col('inativo') };
  const out: SaiposSheet = { items: [], complements: 0, inactive: 0 };
  rows.slice(headerAt + 1).forEach((r, i) => {
    const name = text(r?.[c.name]), code = normalizeSku(text(r?.[c.code]));
    if (!name || !code) return;
    if (c.type >= 0 && norm(r[c.type]) !== 'prato') { out.complements++; return; }
    if (c.inactive >= 0 && norm(r[c.inactive]) && norm(r[c.inactive]) !== 'ativo') { out.inactive++; return; }
    const price = c.price >= 0 ? parseMoney(r[c.price]) : 0;
    out.items.push({ line: headerAt + i + 2, name, category: c.category >= 0 ? text(r[c.category]) : '', price: Number.isFinite(price) && price > 0 ? price : 0, code });
  });
  return out;
}

/**
 * Compara a planilha com o cadastro. Quem já tem o código fica igual; o mesmo nome sem código é vinculado;
 * `links` (código → produto) é a escolha manual do operador. Um produto nunca recebe dois itens.
 */
export function planSaiposCodes(items: SaiposItem[], products: CodeProduct[], links: Record<string, string> = {}): CodeRow[] {
  const active = products.filter(p => p.active);
  const sheetCodes = new Map<string, number>();
  items.forEach(i => sheetCodes.set(i.code, (sheetCodes.get(i.code) ?? 0) + 1));
  const byCode = new Map(active.filter(p => normalizeSku(p.code)).map(p => [normalizeSku(p.code), p]));
  const byName = new Map<string, CodeProduct[]>();
  active.forEach(p => byName.set(norm(p.name), [...(byName.get(norm(p.name)) ?? []), p]));
  const taken = new Set(items.map(i => byCode.get(i.code)?.id).filter(Boolean) as string[]);

  return items.map((item, idx) => {
    const id = `${item.code}#${idx}`;
    if ((sheetCodes.get(item.code) ?? 0) > 1) return { id, item, status: 'bloqueado', note: 'Código repetido na planilha' };
    const same = byCode.get(item.code);
    if (same) return { id, item, status: 'igual', product: same };
    const chosen = links[item.code];
    const named = byName.get(norm(item.name)) ?? [];
    const target = chosen ? active.find(p => p.id === chosen) : named.length === 1 ? named[0] : undefined;
    if (!target) return { id, item, status: 'novo', note: named.length > 1 ? 'Há mais de um produto com este nome' : undefined };
    if (taken.has(target.id)) return chosen ? { id, item, status: 'bloqueado', product: target, note: 'Este produto já está ligado a outro item da planilha' } : { id, item, status: 'novo' };
    taken.add(target.id);
    return { id, item, status: normalizeSku(target.code) ? 'trocar' : 'vincular', product: target };
  });
}

/** Produtos que o operador pode escolher para um item: ativos e ainda não ligados a outro item da planilha. */
export function linkableProducts(rows: CodeRow[], products: CodeProduct[], self?: CodeRow): CodeProduct[] {
  const used = new Set(rows.filter(r => r !== self && r.product).map(r => r.product!.id));
  return products.filter(p => p.active && !used.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Vem marcado o que só acrescenta (vincular e criar); trocar um código que já existe exige marcar à mão. */
export const defaultSelection = (rows: CodeRow[]) => new Set(rows.filter(r => r.status === 'vincular' || r.status === 'novo').map(r => r.id));

export function buildCodePayload(rows: CodeRow[], selected: Set<string>): CodePayload {
  const picked = rows.filter(r => selected.has(r.id));
  return {
    updates: picked.filter(r => (r.status === 'vincular' || r.status === 'trocar') && r.product).map(r => ({ id: r.product!.id, name: r.product!.name, code: r.item.code, code_from: normalizeSku(r.product!.code) || null })),
    creates: picked.filter(r => r.status === 'novo').map(r => ({ name: r.item.name, code: r.item.code, category: r.item.category, price: r.item.price })),
  };
}
