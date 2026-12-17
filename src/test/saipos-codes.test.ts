import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCodePayload, defaultSelection, linkableProducts, parseSaiposCodes, planSaiposCodes, type CodeProduct } from '@/lib/saiposCodes';

const sheet: unknown[][] = [
  ['Tipo', 'Categoria', 'Tamanho', 'Descrição', 'Complemento', 'Preço', 'Pesável', 'Código Saipos', 'Inativo'],
  ['PRATO', 'Cookies Especiais', 'Único', 'Pistacchio ', ' - ', 'R$21,90', 'Não', '3054160', 'Ativo'],
  ['PRATO', 'Bebidas', 'Único', 'Pepsi Black ', ' - ', 'R$6,50', 'Não', '12204464', 'Ativo'],
  ['PRATO', 'Bebidas', 'Único', 'Água', ' - ', 'R$5,00', 'Não', '777', 'Ativo'],
  ['PRATO', 'Bebidas', 'Único', 'Café', ' - ', 'R$7,00', 'Não', '888', 'Ativo'],
  ['PRATO', 'Antigos', 'Único', 'Cookie Fora de Linha', ' - ', 'R$9,00', 'Não', '999', 'Inativo'],
  ['COMPLEMENTO', 'Escolha', 'Único', 'Trad Nutella', ' - ', 'R$0,00', 'Não', '555', 'Ativo'],
];
const products: CodeProduct[] = [
  { id: 'a', name: 'Cookie Pistache', code: null, active: true },
  { id: 'b', name: 'pepsi black', code: null, active: true },
  { id: 'c', name: 'Água', code: 'AG-1', active: true },
  { id: 'd', name: 'Café expresso', code: '888', active: true },
  { id: 'e', name: 'Pistacchio', code: '3054160', active: false },
];

describe('importação dos códigos da Saipos', () => {
  const { items, complements, inactive } = parseSaiposCodes(sheet);
  it('lê só os pratos ativos, com preço em reais e código limpo', () => {
    expect(items.map(i => i.name)).toEqual(['Pistacchio', 'Pepsi Black', 'Água', 'Café']);
    expect(items[0]).toMatchObject({ code: '3054160', price: 21.9, category: 'Cookies Especiais' });
    expect([complements, inactive]).toEqual([1, 1]);
  });
  it('recusa planilha de outro formato', () => {
    expect(() => parseSaiposCodes([['Insumo', 'Custo'], ['Farinha', 10]])).toThrow(/Códigos de integração/);
  });
  it('código já cadastrado fica igual; mesmo nome sem código é vinculado; nome com outro código pede troca; o resto é novo', () => {
    const rows = planSaiposCodes(items, products);
    expect(rows.map(r => r.status)).toEqual(['novo', 'vincular', 'trocar', 'igual']);
    expect(rows[1].product?.id).toBe('b');
  });
  it('produto arquivado nunca recebe código nem conta como já ligado', () => {
    expect(planSaiposCodes(items, products)[0].product).toBeUndefined();
  });
  it('vem marcado o que acrescenta; trocar código existente só entra se o operador marcar', () => {
    const rows = planSaiposCodes(items, products);
    const p = buildCodePayload(rows, defaultSelection(rows));
    expect(p.updates).toEqual([{ id: 'b', name: 'pepsi black', code: '12204464', code_from: null }]);
    expect(p.creates).toEqual([{ name: 'Pistacchio', code: '3054160', category: 'Cookies Especiais', price: 21.9 }]);
    const all = buildCodePayload(rows, new Set(rows.map(r => r.id)));
    expect(all.updates.find(u => u.id === 'c')).toMatchObject({ code: '777', code_from: 'AG-1' });
    expect(all.updates.some(u => u.id === 'd')).toBe(false);
  });
  it('linha desmarcada não é enviada', () => {
    expect(buildCodePayload(planSaiposCodes(items, products), new Set())).toEqual({ updates: [], creates: [] });
  });
  it('a escolha manual liga o item a um produto de nome diferente, e um produto nunca recebe dois itens', () => {
    const rows = planSaiposCodes(items, products, { '3054160': 'a' });
    expect(rows[0]).toMatchObject({ status: 'vincular', product: { id: 'a' } });
    expect(linkableProducts(rows, products, rows[1]).map(p => p.id)).not.toContain('a');
    const clash = planSaiposCodes(items, products, { '3054160': 'd' });
    expect(clash[0].status).toBe('bloqueado');
    expect(buildCodePayload(clash, new Set(clash.map(r => r.id))).updates.some(u => u.id === 'd')).toBe(false);
  });
  it('código repetido na planilha não é importado', () => {
    const rows = planSaiposCodes([...items, { ...items[1], name: 'Outro', line: 99 }], products);
    expect(rows.filter(r => r.item.code === '12204464').map(r => r.status)).toEqual(['bloqueado', 'bloqueado']);
  });
});

describe('importação dos códigos da Saipos: cópia para o SQL Editor', () => {
  it('tem o mesmo SQL da migração 0040', () => {
    const clean = (p: string) => readFileSync(p, 'utf8').replace(/--.*$/gm, '').replace(/NOTIFY pgrst[^;]*;/g, '').replace(/\s+/g, ' ').trim();
    expect(clean('scripts/producao/18-cadastro/18a-codigos-saipos.sql')).toBe(clean('drizzle/migrations/0040_saipos_codes_import.sql'));
  });
});
