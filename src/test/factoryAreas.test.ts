import { describe, expect, it } from 'vitest';
import { areaForPath, migrateLegacyUrl, operationAreas, tabUrl, urlForTab } from '@/lib/factoryAreas';

const OLD_TABS = ['pedidos', 'producao', 'fornadas', 'fichas', 'ingredientes', 'estoque', 'compras', 'produtos', 'prontos', 'transferencias', 'entregas', 'funil', 'canais', 'itens'];

describe('áreas de operação', () => {
  it('toda aba da antiga Fábrica tem uma única área nova', () => {
    const all = operationAreas.flatMap(a => a.tabs.map(t => t.key));
    // 'bases' (Massas e recheios), 'precificacao' e 'alteracoes-preco' nasceram depois da separação; as demais vieram da tela antiga.
    expect([...all].sort()).toEqual([...OLD_TABS, 'bases', 'precificacao', 'alteracoes-preco'].sort());
    expect(new Set(all).size).toBe(all.length);
  });

  it('separa produção, suprimentos, logística e vendas das lojas', () => {
    const tabs = (k: string) => operationAreas.find(a => a.key === k)!.tabs.map(t => t.key);
    expect(tabs('producao')).toEqual(['producao', 'fornadas', 'bases', 'fichas', 'precificacao', 'alteracoes-preco', 'produtos']);
    expect(tabs('suprimentos')).toEqual(['estoque', 'compras', 'ingredientes']);
    expect(tabs('logistica')).toEqual(['transferencias', 'prontos', 'pedidos', 'entregas']);
    expect(tabs('vendas')).toEqual(['canais', 'itens', 'funil']);
  });

  it('links antigos levam à página nova, mantendo os filtros', () => {
    expect(migrateLegacyUrl('/fabrica')).toBe('/producao');
    expect(migrateLegacyUrl('/fabrica/estoque?cmv=2026-11')).toBe('/suprimentos?cmv=2026-11');
    expect(migrateLegacyUrl('/fabrica/pedidos')).toBe('/logistica/pedidos');
    expect(migrateLegacyUrl('/fabrica/transferencias?margem=25')).toBe('/logistica?margem=25');
    expect(migrateLegacyUrl('/fabrica/itens')).toBe('/vendas-lojas/itens');
    expect(migrateLegacyUrl('/fabrica/nao-existe')).toBe('/producao');
    expect(migrateLegacyUrl('/contas?tab=pagar')).toBe('/contas?tab=pagar');
  });

  it('o funil de distribuição fica em Vendas e os links da Logística o acompanham com os filtros', () => {
    expect(urlForTab('funil')).toBe('/vendas-lojas/funil');
    expect(migrateLegacyUrl('/fabrica/funil?unidade=u1')).toBe('/vendas-lojas/funil?unidade=u1');
    expect(migrateLegacyUrl('/logistica/funil?unidade=u1&mes=2026-11')).toBe('/vendas-lojas/funil?unidade=u1&mes=2026-11');
    expect(migrateLegacyUrl('/logistica/pedidos?x=1')).toBe('/logistica/pedidos?x=1');
    expect(migrateLegacyUrl('/logistica')).toBe('/logistica');
    expect(migrateLegacyUrl('/vendas-lojas/nao-existe')).toBe('/vendas-lojas/nao-existe');
  });

  it('cada endereço novo resolve para a sua área', () => {
    for (const a of operationAreas) for (const t of a.tabs) {
      expect(areaForPath(tabUrl(a, t.key))?.key).toBe(a.key);
      expect(urlForTab(t.key)).toBe(tabUrl(a, t.key));
    }
    expect(areaForPath('/relatorios')).toBeUndefined();
  });
});
