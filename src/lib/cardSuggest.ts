import { applyRules, normalizeText, type OfxRule, type RuleContext } from '@/lib/ofxMatch';

/**
 * Sugestão de categoria/unidade para as compras da fatura de cartão.
 * Ordem, campo a campo: o que veio digitado na planilha > regra de conciliação > histórico de
 * compras já lançadas do mesmo estabelecimento. Só sugere: nada é gravado aqui.
 */

export type SuggestionSource = 'planilha' | 'regra' | 'historico';

export interface CardHistoryEntry {
  description: string;
  amount: number;
  category_id: string | null;
  unit_id: string | null;
  front_id: string | null;
  posted_at: string;
}

export interface CardHistoryChoice {
  category_id: string;
  unit_id: string | null;
  front_id: string | null;
}

export type CardHistory = Map<string, CardHistoryChoice>;

/**
 * Chave do estabelecimento: descrição sem parcela ("3/10", "parcela 3 de 10"), sem números soltos,
 * sem acento/pontuação, separada por despesa e receita. Vazia quando sobra menos de 3 letras.
 */
export function merchantKey(description: string, amount: number): string {
  const text = normalizeText(
    String(description ?? '')
      .replace(/\bparc(?:ela)?\.?\s*\d{1,2}\s*(?:\/|de)\s*\d{1,2}\b/gi, ' ')
      .replace(/\b\d{1,2}\s*\/\s*\d{1,2}\b/g, ' '),
  )
    .split(' ')
    .filter(w => w && !/^\d+$/.test(w))
    .join(' ');
  if (text.replace(/ /g, '').length < 3) return '';
  return `${amount >= 0 ? 'r' : 'd'}|${text}`;
}

/** O valor mais votado; no empate, o usado mais recentemente. */
function mostUsed<T>(items: { key: string; value: T; date: string }[]): T | null {
  const tally = new Map<string, { value: T; count: number; last: string }>();
  for (const it of items) {
    const cur = tally.get(it.key);
    if (cur) { cur.count++; if (it.date > cur.last) cur.last = it.date; }
    else tally.set(it.key, { value: it.value, count: 1, last: it.date });
  }
  let best: { value: T; count: number; last: string } | null = null;
  for (const t of tally.values()) {
    if (!best || t.count > best.count || (t.count === best.count && t.last > best.last)) best = t;
  }
  return best ? best.value : null;
}

/** Aprende, por estabelecimento, a categoria mais usada e a unidade/frente que a acompanham. */
export function buildCardHistory(entries: CardHistoryEntry[]): CardHistory {
  const groups = new Map<string, CardHistoryEntry[]>();
  for (const e of entries) {
    if (!e.category_id) continue;
    const key = merchantKey(e.description, Number(e.amount));
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(e); else groups.set(key, [e]);
  }
  const history: CardHistory = new Map();
  for (const [key, list] of groups) {
    const category_id = mostUsed(list.map(e => ({ key: e.category_id!, value: e.category_id!, date: e.posted_at })));
    if (!category_id) continue;
    const place = mostUsed(
      list
        .filter(e => e.category_id === category_id)
        .map(e => ({
          key: `${e.unit_id ?? ''}|${e.front_id ?? ''}`,
          value: { unit_id: e.unit_id, front_id: e.front_id },
          date: e.posted_at,
        })),
    );
    history.set(key, { category_id, unit_id: place?.unit_id ?? null, front_id: place?.front_id ?? null });
  }
  return history;
}

export interface CardSuggestInput {
  description: string;
  amount: number;
  /** Categoria/unidade digitadas na planilha e já reconhecidas no cadastro. */
  sheetCategoryId?: string | null;
  sheetUnitId?: string | null;
}

export interface CardSuggestContext {
  rules: OfxRule[];
  ruleContext?: RuleContext;
  history: CardHistory;
  /** Diz se a categoria pode ser usada nesta linha (ativa e do tipo certo: despesa ou receita). */
  categoryOk: (id: string) => boolean;
  unitOk: (id: string) => boolean;
}

export interface CardSuggestion {
  category_id: string | null;
  unit_id: string | null;
  front_id: string | null;
  categorySource: SuggestionSource | null;
  unitSource: SuggestionSource | null;
  /** Regra que casou com a linha (mesmo que a planilha tenha prevalecido). */
  rule: OfxRule | null;
}

export function suggestCardRow(input: CardSuggestInput, ctx: CardSuggestContext): CardSuggestion {
  const outcome = applyRules(input.description, input.amount, ctx.rules, ctx.ruleContext ?? {});
  const past = ctx.history.get(merchantKey(input.description, input.amount)) ?? null;

  const okCat = (id: string | null | undefined) => (id && ctx.categoryOk(id) ? id : null);
  const okUnit = (id: string | null | undefined) => (id && ctx.unitOk(id) ? id : null);

  const cats: [SuggestionSource, string | null][] = [
    ['planilha', input.sheetCategoryId ?? null],
    ['regra', okCat(outcome?.category_id)],
    ['historico', okCat(past?.category_id)],
  ];
  const unitsBySource: [SuggestionSource, string | null][] = [
    ['planilha', input.sheetUnitId ?? null],
    ['regra', okUnit(outcome?.unit_id)],
    ['historico', okUnit(past?.unit_id)],
  ];
  const cat = cats.find(c => c[1]) ?? null;
  const unit = unitsBySource.find(u => u[1]) ?? null;

  return {
    category_id: cat ? cat[1] : null,
    unit_id: unit ? unit[1] : null,
    front_id: outcome?.front_id ?? past?.front_id ?? null,
    categorySource: cat ? cat[0] : null,
    unitSource: unit ? unit[0] : null,
    rule: outcome?.rule ?? null,
  };
}

/** Quantas linhas vieram com categoria sugerida, por origem. */
export function summarizeSources(sources: (SuggestionSource | null)[]) {
  const by = { planilha: 0, regra: 0, historico: 0 };
  for (const s of sources) if (s) by[s]++;
  return { total: sources.length, filled: by.planilha + by.regra + by.historico, ...by };
}
