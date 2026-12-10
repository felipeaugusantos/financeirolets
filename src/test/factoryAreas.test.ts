import { describe, expect, it } from 'vitest';
import { areaForPath, migrateLegacyUrl, operationAreas, tabUrl, urlForTab } from '@/lib/factoryAreas';

const OLD_TABS = ['pedidos', 'producao', 'fornadas', 'fichas', 'ingredientes', 'estoque', 'compras', 'produtos', 'prontos', 'transferencias', 'entregas', 'funil', 'canais', 'itens'];

describe('áreas de operação', () => {
  it('toda aba da antiga Fábrica tem uma única área nova', () => {
    const all = operationAreas.flatMap(a => a.tabs.map(t => t.key));
    expect([...all].sort()).toEqual([...OLD_TABS].sort());
    expect(new Set(all).size).toBe(all.length);
  });

  it('separa produção, suprimentos, logística e vendas das lojas', () => {
    const tabs = (k: string) => operationAreas.find(a => a.key === k)!.tabs.map(t => t.key);
    expect(tabs('producao')).toEqual(['producao', 'fornadas', 'fichas', 'produtos']);
    expect(tabs('suprimentos')).toEqual(['estoque', 'compras', 'ingredientes']);
    expect(tabs('logistica')).toEqual(['transferencias', 'prontos', 'pedidos', 'entregas', 'funil']);
    expect(tabs('vendas')).toEqual(['canais', 'itens']);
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

  it('cada endereço novo resolve para a sua área', () => {
    for (const a of operationAreas) for (const t of a.tabs) {
      expect(areaForPath(tabUrl(a, t.key))?.key).toBe(a.key);
      expect(urlForTab(t.key)).toBe(tabUrl(a, t.key));
    }
    expect(areaForPath('/relatorios')).toBeUndefined();
  });
});
