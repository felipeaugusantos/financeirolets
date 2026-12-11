import { describe, expect, it } from 'vitest';
import { planPricingImport, readPricingSheet, sheetKey, type PricingDb, type SheetBook } from '@/lib/pricingSheet';
import fixture from './fixtures/pricing-sheet.json';

// Células (valor e fórmula) da planilha "Precificação Fábrica 11-02-26", como o leitor de planilhas as entrega.
const book = fixture as unknown as SheetBook;
const sheet = readPricingSheet(book);
const emptyDb: PricingDb = { ingredients: [], preparationItems: [], products: [], recipes: [], links: [] };
const product = (name: string) => sheet.products.find(p => p.name === name)!;

describe('Importação da planilha de precificação — leitura', () => {
  it('lê 49 insumos, 17 massas e recheios e 24 produtos', () => {
    expect([sheet.ingredients.length, sheet.preparations.length, sheet.products.length]).toEqual([49, 17, 24]);
    expect(sheet.ingredients.find(i => i.name === 'PASTA DE PISTACHE')).toMatchObject({ size: 1200, price: 599.9, unit: 'g' });
  });
  it('rendimento da batelada vem em quilos e vira gramas; a composição segue as fórmulas da planilha', () => {
    const massa = sheet.preparations.find(p => p.name === 'MASSA TRADICIONAL AO LEITE')!;
    expect(massa.batch).toBe(18786);
    expect(massa.lines).toHaveLength(10);
    // "Margarina" aponta para a linha 18 dos primários (MARGARINA CUKIN 75% C/ SAL), não para um nome parecido.
    expect(massa.lines[0]).toEqual({ name: 'Margarina', quantity: 3000, ref: { tab: 'P', row: 18 } });
    expect(sheet.preparations.every(p => p.lines.every(l => l.ref))).toBe(true);
  });
  it('produto final: itens ligados a massas e insumos, preço da fábrica, embalagem de transporte e dados da loja', () => {
    const fn = product('FLORESTA NEGRA');
    expect(fn.category).toBe('COOKIES ESPECIAIS');
    expect(fn.lines.map(l => [l.ref?.tab, l.ref?.row, l.quantity])).toEqual([['S', 16, 90], ['P', 34, 20]]);
    expect(fn.factory).toEqual({ price: 4.26, transport: 0.0763 });
    expect(fn.store).toEqual({ finish: 0.4686, pack: 0.06, price: 16.9 });
    expect(product('KINDER BUENO').store).toEqual({ finish: 1.9975, pack: 0.06, price: 15.9 });
    expect(product('TRADICIONAL AO LEITE').factory).toEqual({ price: 1.57, transport: 0.0603 });
  });
  it('linha sem ligação com um produto final fica de fora e é avisada', () => {
    expect(sheet.notes.some(n => n.includes('POTE MASSA BROWNIE'))).toBe(true);
  });
  it('recusa a planilha das franquias e arquivo sem a aba de insumos', () => {
    expect(() => readPricingSheet({ 'Produtos Primarios': book['Produtos Primarios'], Resumido: {} })).toThrow(/Franquias/);
    expect(() => readPricingSheet({ Plan1: {} })).toThrow(/Produtos Primarios/);
  });
});

describe('Importação da planilha de precificação — conferência', () => {
  it('cadastro vazio: insumos e massas entram como novos; produtos sem ligação não são importados', () => {
    const plan = planPricingImport(sheet, emptyDb);
    const of = (section: string, status: string) => plan.rows.filter(r => r.section === section && r.status === status).length;
    expect([of('insumos', 'novo'), of('preparos', 'novo'), of('fichas', 'bloqueado')]).toEqual([49, 17, 24]);
    expect(plan.pending.filter(p => p.kind === 'produto').every(p => p.choice === 'skip')).toBe(true);
  });

  const pasta = sheet.ingredients.find(i => i.name === 'PASTA DE PISTACHE')!;
  const db: PricingDb = {
    ...emptyDb,
    ingredients: [
      { id: 'pasta', name: 'Pasta de Pistache', unit: 'g', package_size: 1200, package_cost: 489.9, kind: 'ingrediente' },
      { id: 'rocks', name: 'Ovomaltine Rocks', unit: 'g', package_size: 550, package_cost: 58.79, kind: 'ingrediente' },
      { id: 'ovo', name: 'OVO', unit: 'un', package_size: 30, package_cost: 15, kind: 'ingrediente' },
    ],
    products: [{ id: 'fn', name: 'Cookie Floresta Negra', flavor_type: 'Floresta Negra', price: 17.9, factory_price: null, transport_pack_cost: 0, store_finish_cost: 0, store_pack_cost: 0 }],
    links: [{ kind: 'produto', sheet_key: `${sheetKey('COOKIES ESPECIAIS')}|${sheetKey('FLORESTA NEGRA')}`, target_id: 'fn' }],
  };
  const plan = planPricingImport(sheet, db);
  const row = (id: string) => plan.rows.find(r => r.id === id)!;

  it('insumo existente com preço diferente aparece como mudança; igual não muda; a medida cadastrada é mantida', () => {
    expect(row(pasta.key)).toMatchObject({ status: 'alterar', changes: ['Preço: R$ 489,90 → R$ 599,90'] });
    expect(row('P22')).toMatchObject({ label: 'OVO', status: 'igual' });
    expect(plan.buildPayload().payload.ingredients.find(i => i.id === 'pasta')).toMatchObject({ package_size: 1200, package_cost: 599.9 });
  });
  it('nome com erro de digitação sugere o cadastro existente em vez de criar outro', () => {
    expect(plan.pending.find(p => p.label === 'Ovomlatine Rocks')?.choice).toBe('rocks');
    expect(row('P56').status).toBe('igual');
    expect(plan.buildPayload().payload.links).toContainEqual({ kind: 'insumo', sheet_key: 'OVOMLATINE ROCKS', ref: 'rocks' });
  });
  it('produto ligado: ficha nova, preço da fábrica e dados da loja com o antes e o depois', () => {
    expect(row('F39:fabrica').changes).toEqual(['Preço para a loja: vazio → R$ 4,26', 'Embalagem de transporte: R$ 0,0000 → R$ 0,0763']);
    expect(row('F39:loja').changes).toContain('Preço de balcão: R$ 17,90 → R$ 16,90');
    expect(row('F39:fichas').status).toBe('alterar');
  });
  it('desmarcar uma linha tira só ela; cadastros novos de que outra linha depende entram junto', () => {
    const { payload, count } = plan.buildPayload(new Set(['F39:loja', 'S16', 'P34']));
    const fn = payload.products.find(p => p.id === 'fn')!;
    expect(fn.fields).toEqual({ factory_price: 4.26, transport_pack_cost: 0.0763 });
    expect((fn.recipe as { items: unknown[] }).items).toEqual([{ ref: 'new:S16', quantity: 90 }, { ref: 'new:P34', quantity: 20 }]);
    expect(payload.preparations.some(p => p.key === 'S16')).toBe(true);
    expect(payload.ingredients.some(i => i.key === 'P34')).toBe(true);
    expect(count).toBeLessThan(plan.buildPayload().count);
  });
  it('escolher "não importar" para um insumo bloqueia a massa que depende dele', () => {
    const skipped = planPricingImport(sheet, db, { P18: 'skip' });
    expect(skipped.rows.find(r => r.id === 'S2')).toMatchObject({ status: 'bloqueado' });
    expect(skipped.rows.find(r => r.id === 'F3:fichas')?.status).toBe('bloqueado');
  });
});
