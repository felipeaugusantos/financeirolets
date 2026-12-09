import { describe, it, expect } from 'vitest';
import { buildCardHistory, merchantKey, suggestCardRow, summarizeSources } from '@/lib/cardSuggest';
import { parseCardSheets } from '@/lib/cardSheet';
import { applyRules, rulesForOrigin, type OfxRule } from '@/lib/ofxMatch';

const rule = (p: Partial<OfxRule>): OfxRule => ({
  id: 'r', pattern: 'posto', match_type: 'contains', applies_to: 'despesa', category_id: 'c-comb',
  unit_id: 'u-fab', front_id: null, partner_id: null, priority: 10, active: true, ...p,
});
const ok = { categoryOk: () => true, unitOk: () => true };
const history = buildCardHistory([
  { description: 'UBER *TRIP 2/3', amount: -30, category_id: 'c-transp', unit_id: 'u-cafe', front_id: null, posted_at: '2026-08-01' },
  { description: 'Uber Trip', amount: -22, category_id: 'c-transp', unit_id: 'u-cafe', front_id: null, posted_at: '2026-09-01' },
  { description: 'Uber Trip', amount: -18, category_id: 'c-outros', unit_id: 'u-fab', front_id: null, posted_at: '2026-10-01' },
]);

describe('sugestão de categoria na fatura de cartão', () => {
  it('a mesma loja em parcelas diferentes é o mesmo estabelecimento; despesa e estorno não se misturam', () => {
    expect(merchantKey('UBER *TRIP 2/3', -30)).toBe(merchantKey('Uber Trip parcela 3 de 3', -10));
    expect(merchantKey('Uber Trip', -30)).not.toBe(merchantKey('Uber Trip', 30));
    expect(merchantKey('12/03', -5)).toBe('');
  });

  it('regra de conciliação preenche categoria e unidade', () => {
    const s = suggestCardRow({ description: 'POSTO IPIRANGA 123', amount: -200 }, { rules: [rule({})], history: new Map(), ...ok });
    expect(s).toMatchObject({ category_id: 'c-comb', unit_id: 'u-fab', categorySource: 'regra', unitSource: 'regra' });
  });

  it('regra "unidade da conta" usa a unidade padrão da conta da fatura', () => {
    const s = suggestCardRow(
      { description: 'Posto Shell', amount: -80 },
      { rules: [rule({ unit_id: null, use_statement_unit: true })], ruleContext: { accountId: 'a1', accountUnitId: 'u-cafe' }, history: new Map(), ...ok },
    );
    expect(s.unit_id).toBe('u-cafe');
  });

  it('sem regra, usa a categoria mais usada no histórico do estabelecimento', () => {
    const s = suggestCardRow({ description: 'UBER TRIP 1/2', amount: -40 }, { rules: [], history, ...ok });
    expect(s).toMatchObject({ category_id: 'c-transp', unit_id: 'u-cafe', categorySource: 'historico' });
  });

  it('o que veio na planilha vale sobre a regra, e a regra vale sobre o histórico', () => {
    const rules = [rule({ pattern: 'uber', category_id: 'c-regra', unit_id: null })];
    const s = suggestCardRow({ description: 'Uber Trip', amount: -40, sheetCategoryId: 'c-plan' }, { rules, history, ...ok });
    expect(s).toMatchObject({ category_id: 'c-plan', categorySource: 'planilha', unit_id: 'u-cafe', unitSource: 'historico' });
    const semPlanilha = suggestCardRow({ description: 'Uber Trip', amount: -40 }, { rules, history, ...ok });
    expect(semPlanilha).toMatchObject({ category_id: 'c-regra', categorySource: 'regra' });
  });

  it('não sugere categoria do tipo errado nem inativa, e sem correspondência fica em branco', () => {
    const s = suggestCardRow(
      { description: 'Posto Shell', amount: -80 },
      { rules: [rule({})], history: new Map(), categoryOk: () => false, unitOk: () => true },
    );
    expect(s.category_id).toBeNull();
    const nada = suggestCardRow({ description: 'Loja nova', amount: -10 }, { rules: [rule({})], history, ...ok });
    expect(nada).toMatchObject({ category_id: null, unit_id: null, categorySource: null, rule: null });
  });

  it('resume quantas linhas vieram preenchidas por origem', () => {
    expect(summarizeSources(['regra', 'regra', 'historico', null])).toMatchObject({ total: 4, filled: 3, regra: 2, historico: 1, planilha: 0 });
  });

  it('lê colunas com cabeçalho "Categoria" e "Unidade" ao lado do valor', () => {
    const { blocks } = parseCardSheets([{
      name: 'Fatura',
      matrix: [
        ['DATA', 'DESCRIÇÃO', 'VALOR', 'UNIDADE', 'CATEGORIA'],
        ['04/03/2026', 'Posto Shell', 80, 'Fábrica', 'Combustível'],
      ],
    }], new Date(2026, 2, 10));
    expect(blocks[0].rows[0]).toMatchObject({ categoryHint: 'Combustível', unitHint: 'Fábrica', note: null });
  });

  it('regra criada no cartão não altera a sugestão do extrato bancário, mas vale (e vence) na fatura', () => {
    const banco = rule({ id: 'b', pattern: 'posto', category_id: 'c-banco', priority: 40 });
    const cartao = rule({ id: 'c', pattern: 'posto', category_id: 'c-cartao', priority: 40, origin: 'cartao' });
    const todas = [banco, cartao];
    expect(rulesForOrigin(todas, 'extrato').map(r => r.id)).toEqual(['b']);
    expect(applyRules('PAGTO POSTO SHELL', -80, rulesForOrigin(todas, 'extrato'))?.category_id).toBe('c-banco');
    expect(applyRules('PAGTO POSTO SHELL', -80, rulesForOrigin([cartao], 'extrato'))).toBeNull();
    const fatura = suggestCardRow({ description: 'Posto Shell', amount: -80 }, { rules: rulesForOrigin(todas, 'cartao'), history: new Map(), ...ok });
    expect(fatura.category_id).toBe('c-cartao');
    // sem regra de cartão, a fatura continua usando a regra do extrato
    expect(suggestCardRow({ description: 'Posto Shell', amount: -80 }, { rules: rulesForOrigin([banco], 'cartao'), history: new Map(), ...ok }).category_id).toBe('c-banco');
  });
});
