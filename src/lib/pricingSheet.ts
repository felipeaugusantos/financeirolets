// Importação da planilha "Precificação Fábrica": lê as cinco abas, liga cada linha ao cadastro e monta o que muda.
// As ligações entre abas vêm das fórmulas da própria planilha (ex.: ='Produtos Primarios'!E18), nunca de nomes parecidos.

export type SheetCell = { v?: unknown; f?: string };
export type Sheet = Record<string, SheetCell | unknown>;
export type SheetBook = Record<string, Sheet>;

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const same = (a: number, b: number) => Math.abs(Number(a) - Number(b)) < 0.00005;
const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\u00a0/g, ' ');
const qty = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** Nome comparável: sem acento, maiúsculo, só letras e números. */
export const sheetKey = (text: unknown) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const clean = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ').trim();

const colIndex = (col: string) => [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const colName = (index: number) => { let s = ''; for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const at = (ws: Sheet, col: string, row: number): SheetCell => { const c = ws[`${col}${row}`]; return c && typeof c === 'object' ? (c as SheetCell) : {}; };
const text = (ws: Sheet, col: string, row: number) => { const v = at(ws, col, row).v; return typeof v === 'string' ? clean(v) : ''; };
const number = (ws: Sheet, col: string, row: number) => { const v = at(ws, col, row).v; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
const formula = (ws: Sheet, col: string, row: number) => String(at(ws, col, row).f ?? '').replace(/^=/, '').replace(/\s+/g, '');
const lastRow = (ws: Sheet) => Object.keys(ws).reduce((m, k) => { const r = /^[A-Z]+(\d+)$/.exec(k); return r ? Math.max(m, Number(r[1])) : m; }, 0);

export type SheetRef = { tab: 'P' | 'S'; row: number };
export interface SheetIngredient { key: string; row: number; name: string; unit: string; size: number; price: number }
export interface SheetLine { name: string; quantity: number; ref: SheetRef | null }
export interface SheetPreparation { key: string; row: number; name: string; blockName: string; batch: number; lines: SheetLine[] }
export interface SheetProduct {
  key: string; row: number; name: string; category: string; yieldUnits: number; lines: SheetLine[];
  factory?: { price: number; transport: number };
  store?: { finish: number; pack: number; price: number };
}
export interface ParsedSheet { ingredients: SheetIngredient[]; preparations: SheetPreparation[]; products: SheetProduct[]; notes: string[] }

const unitOf = (label: string) => { const u = sheetKey(label); return u.startsWith('ML') ? 'ml' : u.startsWith('UN') ? 'un' : 'g'; };

/** Lê uma referência a outra aba: 'Produtos Primarios'!E18 → insumo da linha 18; 'Produtos Secundarios'!E6 → massa da linha 6. */
function refOf(f: string, own: 'P' | 'S' | null): SheetRef | null {
  const cross = /^'?([^'!]+)'?!\$?[A-Z]+\$?(\d+)$/.exec(f);
  if (cross) { const tab = sheetKey(cross[1]); return tab.includes('PRIMARIO') ? { tab: 'P', row: Number(cross[2]) } : tab.includes('SECUNDARIO') ? { tab: 'S', row: Number(cross[2]) } : null; }
  const local = /^\$?E\$?(\d+)$/.exec(f);
  return local && own ? { tab: own, row: Number(local[1]) } : null;
}

/** Lê a planilha da fábrica. Lança erro em português quando o arquivo não é o esperado. */
export function readPricingSheet(book: SheetBook): ParsedSheet {
  const find = (word: string) => { const name = Object.keys(book).find(n => sheetKey(n).includes(word)); return name ? book[name] : null; };
  const primary = find('PRIMARIO'), secondary = find('SECUNDARIO'), finals = find('FINAIS'), sale = find('PARA VENDA'), store = find('PONTA');
  if (!primary) throw new Error('Não encontrei a aba "Produtos Primarios". Envie a planilha de Precificação da Fábrica.');
  if (!sale && find('RESUMIDO')) throw new Error('Esta é a planilha das Franquias. A importação aceita a planilha de Precificação da Fábrica.');
  const notes: string[] = [];

  const ingredients: SheetIngredient[] = [];
  for (let row = 1; row <= lastRow(primary); row++) {
    const name = text(primary, 'A', row), size = number(primary, 'B', row), price = number(primary, 'D', row);
    if (name && size !== null && size > 0 && price !== null && price >= 0) ingredients.push({ key: `P${row}`, row, name, unit: unitOf(text(primary, 'C', row)), size: r4(size), price: r4(price) });
  }
  if (!ingredients.length) throw new Error('A aba "Produtos Primarios" não tem insumos com peso e preço. Confira se é a planilha certa.');
  const byName = new Map<string, SheetRef>(ingredients.map(i => [sheetKey(i.name), { tab: 'P', row: i.row }]));

  const lineOf = (ws: Sheet, nameCol: string, qtyCol: string, refCol: string, row: number, own: 'P' | 'S' | null): SheetLine | null => {
    const name = text(ws, nameCol, row), quantity = number(ws, qtyCol, row);
    if (!name || quantity === null || !(quantity > 0)) return null;
    return { name, quantity: r4(quantity), ref: refOf(formula(ws, refCol, row), own) ?? byName.get(sheetKey(name)) ?? null };
  };

  const preparations: SheetPreparation[] = [];
  if (secondary) {
    for (let row = 1; row <= lastRow(secondary); row++) {
      const name = text(secondary, 'A', row), batchKg = number(secondary, 'B', row);
      const total = /^\$?([A-Z]+)\$?(\d+)$/.exec(formula(secondary, 'C', row));
      if (!name || batchKg === null || !(batchKg > 0) || !total) continue;
      const sum = /^SUM\(\$?([A-Z]+)\$?(\d+)(?::\$?[A-Z]+\$?(\d+))?\)$/i.exec(formula(secondary, total[1], Number(total[2])));
      if (!sum) { notes.push(`Massas e recheios: não achei a composição de "${name}" (linha ${row}).`); continue; }
      const cost = colIndex(sum[1].toUpperCase()), from = Number(sum[2]), to = Number(sum[3] ?? sum[2]);
      const lines: SheetLine[] = [];
      for (let r = from; r <= to; r++) { const line = lineOf(secondary, colName(cost - 4), colName(cost - 3), colName(cost - 1), r, 'S'); if (line) lines.push(line); }
      preparations.push({ key: `S${row}`, row, name, blockName: text(secondary, colName(cost - 6), from), batch: r4(batchKg * 1000), lines });
    }
    preparations.forEach(p => byName.set(sheetKey(p.name), { tab: 'S', row: p.row }));
  } else notes.push('A aba "Produtos Secundarios" não está no arquivo: massas e recheios ficam como estão.');

  const products: SheetProduct[] = [];
  if (finals) {
    let category = '';
    const end = lastRow(finals);
    for (let row = 2; row <= end; row++) {
      const name = text(finals, 'A', row);
      if (!name) continue;
      if (!text(finals, 'C', row)) { category = name; continue; }
      const sum = /^SUM\(\$?G\$?(\d+)(?::\$?G\$?(\d+))?\)$/i.exec(formula(finals, 'H', row));
      let to = sum ? Number(sum[2] ?? sum[1]) : row;
      if (!sum) while (to < end && !text(finals, 'A', to + 1) && text(finals, 'C', to + 1)) to++;
      const lines: SheetLine[] = [];
      for (let r = row; r <= to; r++) { const line = lineOf(finals, 'C', 'D', 'F', r, null); if (line) lines.push(line); }
      const y = number(finals, 'B', row);
      products.push({ key: `F${row}`, row, name, category, yieldUnits: y !== null && y > 0 ? y : 1, lines });
    }
  } else notes.push('A aba "Produtos Finais" não está no arquivo: fichas e preços dos produtos ficam como estão.');
  const byRow = new Map(products.map(p => [p.row, p]));

  const saleRowToProduct = new Map<number, SheetProduct>();
  if (sale && finals) {
    for (let row = 1; row <= lastRow(sale); row++) {
      const link = /^'?[^'!]*FINAIS'?!\$?H\$?(\d+)$/i.exec(formula(sale, 'B', row));
      const product = link ? byRow.get(Number(link[1])) : undefined;
      const price = number(sale, 'F', row), cost = number(sale, 'B', row), packed = number(sale, 'C', row);
      if (!product) { if (text(sale, 'A', row) && price !== null && cost !== null) notes.push(`Produtos Para Venda: "${text(sale, 'A', row)}" não está ligado a um produto da aba Produtos Finais e não foi importado.`); continue; }
      saleRowToProduct.set(row, product);
      if (price !== null && price > 0) product.factory = { price: r4(price), transport: cost !== null && packed !== null ? Math.max(0, r4(packed - cost)) : 0 };
    }
  }
  if (store && sale) {
    for (let row = 1; row <= lastRow(store); row++) {
      const base = number(store, 'B', row), full = number(store, 'F', row), price = number(store, 'G', row);
      if (!text(store, 'A', row) || base === null || full === null || price === null || !(price > 0)) continue;
      const link = /^'?[^'!]*VENDA'?!\$?F\$?(\d+)$/i.exec(formula(store, 'B', row));
      const product = link ? saleRowToProduct.get(Number(link[1])) : undefined;
      if (!product) { notes.push(`Análise na ponta: "${text(store, 'A', row)}" não está ligado a um produto da aba Produtos Para Venda e não foi importado.`); continue; }
      const packRefs = [...formula(store, 'F', row).matchAll(/\$?N\$?(\d+)/g)];
      const pack = packRefs.length ? number(store, 'N', Number(packRefs[packRefs.length - 1][1])) ?? 0 : 0;
      product.store = { finish: Math.max(0, r4(full - base - pack)), pack: r4(pack), price: r2(price) };
    }
  }
  return { ingredients, preparations, products, notes };
}

// ---------- Comparação com o cadastro ----------

export interface DbIngredient { id: string; name: string; unit: string; package_size: number; package_cost: number; kind: string }
export interface DbProduct { id: string; name: string; flavor_type: string | null; price: number; factory_price: number | null; transport_pack_cost: number; store_finish_cost: number; store_pack_cost: number }
export interface DbRecipe { product_id: string; yield_units: number; items: { ingredient_id: string; quantity: number }[] }
export interface DbPreparationItem { preparation_id: string; ingredient_id: string; quantity: number }
export interface SheetLink { kind: string; sheet_key: string; target_id: string }
export interface PricingDb { ingredients: DbIngredient[]; preparationItems: DbPreparationItem[]; products: DbProduct[]; recipes: DbRecipe[]; links: SheetLink[] }

export type LinkKind = 'insumo' | 'preparo' | 'produto';
/** Escolha do operador para um nome da planilha que o sistema não reconheceu: criar, ignorar ou o id de um cadastro existente. */
export type Choices = Record<string, string>;
export interface PendingLink { key: string; kind: LinkKind; label: string; choice: string; options: { id: string; name: string }[] }
export type Section = 'insumos' | 'preparos' | 'fichas' | 'fabrica' | 'loja';
export type RowStatus = 'novo' | 'alterar' | 'igual' | 'bloqueado';
export interface PlanRow { id: string; section: Section; label: string; status: RowStatus; changes: string[]; problem?: string }
export const SECTION_LABEL: Record<Section, string> = { insumos: 'Insumos', preparos: 'Massas e recheios', fichas: 'Fichas técnicas', fabrica: 'Preço da fábrica', loja: 'Loja e preço de balcão' };

type Target = { ref: string; id: string | null; isNew: boolean } | null;
type Item = { ref: string; quantity: number };
interface Action { row: PlanRow; needs: string[]; apply: (payload: Payload) => void }
interface Payload {
  ingredients: Record<string, unknown>[]; preparations: Map<string, Record<string, unknown>>; products: Map<string, Record<string, unknown>>;
  links: { kind: LinkKind; sheet_key: string; ref: string }[];
}

/** Distância de edição entre dois nomes (quantas letras trocadas, a mais ou a menos). */
function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}
const productKey = (p: SheetProduct) => `${sheetKey(p.category)}|${sheetKey(p.name)}`;

/** Monta a conferência: o que é novo, o que muda, o que está igual e o que ficou sem ligação. */
export function planPricingImport(sheet: ParsedSheet, db: PricingDb, choices: Choices = {}) {
  const pending: PendingLink[] = [];
  const linkOf = (kind: LinkKind, key: string) => db.links.find(l => l.kind === kind && l.sheet_key === key)?.target_id;
  const linksToSave: Payload['links'] = [];
  const raw = db.ingredients.filter(i => i.kind !== 'preparo'), preps = db.ingredients.filter(i => i.kind === 'preparo');

  const resolve = (kind: LinkKind, key: string, label: string, names: string[], linkKey: string, pool: { id: string; name: string }[], fallback: 'new' | 'skip'): Target => {
    const linked = linkOf(kind, linkKey);
    const found = pool.find(x => x.id === linked) ?? names.map(n => pool.filter(x => sheetKey(x.name) === sheetKey(n))).find(list => list.length === 1)?.[0];
    if (found) return { ref: found.id, id: found.id, isNew: false };
    // Nome quase igual a um cadastro (erro de digitação): sugere o existente em vez de criar um duplicado.
    const near = names.flatMap(n => pool.map(x => ({ x, d: distance(sheetKey(n), sheetKey(x.name)), max: Math.max(2, Math.floor(sheetKey(n).length * 0.15)) }))).filter(c => c.d <= c.max).sort((a, b) => a.d - b.d)[0]?.x;
    const choice = choices[key] ?? near?.id ?? fallback;
    pending.push({ key, kind, label, choice, options: pool.map(x => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name)) });
    if (choice === 'skip') return null;
    if (choice === 'new') return { ref: `new:${key}`, id: null, isNew: true };
    const picked = pool.find(x => x.id === choice);
    if (!picked) return null;
    linksToSave.push({ kind, sheet_key: linkKey, ref: picked.id });
    return { ref: picked.id, id: picked.id, isNew: false };
  };

  const targets = new Map<string, Target>();
  sheet.ingredients.forEach(i => targets.set(i.key, resolve('insumo', i.key, i.name, [i.name], sheetKey(i.name), raw, 'new')));
  sheet.preparations.forEach(p => targets.set(p.key, resolve('preparo', p.key, p.blockName || p.name, [p.blockName, p.name].filter(Boolean), sheetKey(p.name), preps, 'new')));
  sheet.products.forEach(p => targets.set(p.key, resolve('produto', p.key, `${p.name} (${p.category || 'sem categoria'})`, [p.name], productKey(p), db.products, 'skip')));

  const dbById = new Map(db.ingredients.map(i => [i.id, i]));
  const nameOfRef = (ref: string) => dbById.get(ref)?.name ?? sheet.ingredients.find(i => `new:${i.key}` === ref)?.name ?? sheet.preparations.find(p => `new:${p.key}` === ref)?.name ?? 'item';
  /** Linhas da planilha → itens somados por cadastro; devolve o problema quando alguma linha não tem ligação. */
  const itemsOf = (lines: SheetLine[]): { items: Item[]; needs: string[]; problem?: string } => {
    const sum = new Map<string, number>(); const needs: string[] = [];
    for (const line of lines) {
      const key = line.ref ? `${line.ref.tab}${line.ref.row}` : '';
      const target = key ? targets.get(key) : null;
      if (!target) return { items: [], needs: [], problem: `"${line.name}" não está ligado a um insumo ou a uma massa da planilha` };
      if (target.isNew) needs.push(key);
      sum.set(target.ref, r4((sum.get(target.ref) ?? 0) + line.quantity));
    }
    return { items: [...sum].map(([ref, quantity]) => ({ ref, quantity })), needs };
  };
  const itemChanges = (current: Map<string, number>, next: Item[]) => {
    const out: string[] = []; const seen = new Set<string>();
    next.forEach(it => { seen.add(it.ref); const old = current.get(it.ref); if (old === undefined) out.push(`+ ${nameOfRef(it.ref)}: ${qty(it.quantity)}`); else if (!same(old, it.quantity)) out.push(`${nameOfRef(it.ref)}: ${qty(old)} → ${qty(it.quantity)}`); });
    current.forEach((old, ref) => { if (!seen.has(ref)) out.push(`− ${nameOfRef(ref)} (${qty(old)}) sai da composição`); });
    return out;
  };

  const actions: Action[] = [];
  const push = (row: PlanRow, needs: string[], apply: Action['apply']) => actions.push({ row, needs, apply });
  const status = (isNew: boolean, changes: string[]): RowStatus => (isNew ? 'novo' : changes.length ? 'alterar' : 'igual');

  sheet.ingredients.forEach(i => {
    const t = targets.get(i.key); if (!t) return;
    const cur = t.id ? dbById.get(t.id) : undefined;
    const changes = cur ? [
      ...(same(cur.package_size, i.size) ? [] : [`Embalagem: ${qty(Number(cur.package_size))} → ${qty(i.size)} ${cur.unit}`]),
      ...(same(cur.package_cost, i.price) ? [] : [`Preço: ${money(Number(cur.package_cost))} → ${money(i.price)}`]),
    ] : [`Embalagem de ${qty(i.size)} ${i.unit} por ${money(i.price)}`];
    push({ id: i.key, section: 'insumos', label: i.name, status: status(t.isNew, changes), changes }, [],
      payload => payload.ingredients.push({ ...(t.id ? { id: t.id } : {}), key: i.key, name: i.name, unit: i.unit, package_size: i.size, package_cost: i.price }));
  });

  sheet.preparations.forEach(p => {
    const t = targets.get(p.key); if (!t) return;
    const label = p.blockName || p.name;
    const cur = t.id ? dbById.get(t.id) : undefined;
    const { items, needs, problem } = itemsOf(p.lines);
    if (problem || !items.length) { push({ id: p.key, section: 'preparos', label, status: 'bloqueado', changes: [], problem: problem ?? 'A planilha não traz a composição' }, [], () => undefined); return; }
    const current = new Map(db.preparationItems.filter(it => it.preparation_id === t.id).map(it => [it.ingredient_id, Number(it.quantity)]));
    const sizeChanged = !cur || !same(cur.package_size, p.batch);
    const comp = itemChanges(current, items);
    const changes = [...(cur && sizeChanged ? [`Rendimento: ${qty(Number(cur.package_size))} → ${qty(p.batch)} g`] : []), ...(cur ? comp : [`Batelada de ${qty(p.batch)} g com ${items.length} insumo(s)`])];
    push({ id: p.key, section: 'preparos', label, status: status(t.isNew, changes), changes }, needs, payload => payload.preparations.set(p.key, {
      ...(t.id ? { id: t.id } : {}), key: p.key, name: label, ...(sizeChanged ? { package_size: p.batch } : {}), ...(!cur || comp.length ? { items } : {}) }));
  });

  sheet.products.forEach(p => {
    const t = targets.get(p.key);
    const blocked = (section: Section, problem: string) => push({ id: `${p.key}:${section}`, section, label: p.name, status: 'bloqueado', changes: [], problem }, [], () => undefined);
    const cur = t?.id ? db.products.find(x => x.id === t.id) : undefined;
    const label = cur && sheetKey(cur.name) !== sheetKey(p.name) ? `${p.name} → ${cur.name}` : p.name;
    const product = (payload: Payload) => { const obj = payload.products.get(p.key) ?? { ...(t?.id ? { id: t.id } : {}), key: p.key, name: p.name, flavor_type: p.category || null }; payload.products.set(p.key, obj); return obj; };
    const fields = (payload: Payload, values: Record<string, number>) => { const obj = product(payload); obj.fields = { ...((obj.fields as object) ?? {}), ...values }; };
    const noLink = 'Produto sem ligação com o cadastro: escolha em "Nomes não reconhecidos"';

    if (p.lines.length) {
      if (!t) blocked('fichas', noLink);
      else {
        const { items, needs, problem } = itemsOf(p.lines);
        if (problem) blocked('fichas', problem);
        else {
          const recipe = db.recipes.find(r => r.product_id === t.id);
          const comp = itemChanges(new Map((recipe?.items ?? []).map(it => [it.ingredient_id, Number(it.quantity)])), items);
          const changes = [...(recipe && !same(recipe.yield_units, p.yieldUnits) ? [`Rendimento: ${qty(Number(recipe.yield_units))} → ${qty(p.yieldUnits)}`] : []), ...comp];
          push({ id: `${p.key}:fichas`, section: 'fichas', label, status: status(t.isNew, changes), changes: t.isNew ? [`Ficha com ${items.length} item(ns)`] : changes }, needs,
            payload => { product(payload).recipe = { yield_units: p.yieldUnits, items }; });
        }
      }
    }
    const diff = (name: string, old: number | null | undefined, next: number, decimals = 2) => (old !== null && old !== undefined && same(old, next) ? [] : [`${name}: ${old === null || old === undefined ? 'vazio' : money(Number(old), decimals)} → ${money(next, decimals)}`]);
    if (p.factory) {
      const f = p.factory;
      if (!t) blocked('fabrica', noLink);
      else {
        const changes = [...diff('Preço para a loja', cur ? cur.factory_price : null, f.price), ...diff('Embalagem de transporte', cur ? cur.transport_pack_cost : null, f.transport, 4)];
        push({ id: `${p.key}:fabrica`, section: 'fabrica', label, status: status(t.isNew, changes), changes }, [], payload => fields(payload, { factory_price: f.price, transport_pack_cost: f.transport }));
      }
    }
    if (p.store) {
      const s = p.store;
      if (!t) blocked('loja', noLink);
      else {
        const changes = [...diff('Finalização', cur ? cur.store_finish_cost : null, s.finish, 4), ...diff('Embalagem individual', cur ? cur.store_pack_cost : null, s.pack, 4), ...diff('Preço de balcão', cur ? cur.price : null, s.price)];
        push({ id: `${p.key}:loja`, section: 'loja', label, status: status(t.isNew, changes), changes }, [], payload => fields(payload, { store_finish_cost: s.finish, store_pack_cost: s.pack, price: s.price }));
      }
    }
  });

  /** O que será gravado: linhas com mudança que o operador não desmarcou, mais os cadastros novos de que elas dependem. */
  const buildPayload = (excluded: ReadonlySet<string> = new Set()) => {
    const payload: Payload = { ingredients: [], preparations: new Map(), products: new Map(), links: [...linksToSave] };
    const chosen = new Set(actions.filter(a => (a.row.status === 'novo' || a.row.status === 'alterar') && !excluded.has(a.row.id)).map(a => a.row.id));
    for (let grew = true; grew;) {
      grew = false;
      actions.forEach(a => { if (chosen.has(a.row.id)) a.needs.forEach(k => { if (!chosen.has(k) && actions.some(x => x.row.id === k && x.row.status === 'novo')) { chosen.add(k); grew = true; } }); });
    }
    actions.forEach(a => { if (chosen.has(a.row.id)) a.apply(payload); });
    return { count: chosen.size, payload: { ingredients: payload.ingredients, preparations: [...payload.preparations.values()], products: [...payload.products.values()], links: payload.links } };
  };

  return { rows: actions.map(a => a.row), pending, notes: sheet.notes, buildPayload };
}
export type PricingPlan = ReturnType<typeof planPricingImport>;
