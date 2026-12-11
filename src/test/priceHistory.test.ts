import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isMoneyField, pricingFieldLabel, sortHistory, variationPct, type PricingHistoryRow } from '@/lib/priceHistory';

describe('histórico de preços: regras', () => {
  it('variação percentual sobre o valor anterior', () => {
    expect(variationPct(5, 6)).toBe(20);
    expect(variationPct(8, 6)).toBe(-25);
    expect(variationPct(3, 3.1)).toBe(3.33);
  });
  it('sem base de comparação não inventa variação', () => {
    expect(variationPct(null, 4)).toBeNull();
    expect(variationPct(0, 4)).toBeNull();
    expect(variationPct(5, null)).toBeNull();
  });
  it('rótulos em português e campos em reais', () => {
    expect(pricingFieldLabel('factory_price')).toBe('Preço para a loja');
    expect(pricingFieldLabel('campo_novo')).toBe('campo_novo');
    expect(isMoneyField('package_cost')).toBe(true);
    expect(isMoneyField('package_size')).toBe(false);
  });
  it('ordena do mais recente para o mais antigo', () => {
    const row = (id: string, changed_at: string): PricingHistoryRow => ({ id, entity: 'produto', entity_id: 'p', field: 'price', old_value: 1, new_value: 2, changed_by: null, changed_at });
    expect(sortHistory([row('a', '2026-12-01T10:00:00Z'), row('c', '2026-12-03T10:00:00Z'), row('b', '2026-12-02T10:00:00Z')]).map(r => r.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('migração 0031 (histórico de preços)', () => {
  const sql = readFileSync('drizzle/migrations/0031_pricing_history.sql', 'utf8');
  it('os usuários só leem: nenhuma escrita liberada na tabela', () => {
    expect(sql).toMatch(/GRANT SELECT ON public\.pricing_history TO authenticated;/);
    expect(sql).not.toMatch(/GRANT[^;]*(INSERT|UPDATE|DELETE)[^;]*ON public\.pricing_history TO authenticated/);
    expect(sql).not.toMatch(/GRANT[^;]*\banon\b/);
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
  });
  it('o gatilho é SECURITY DEFINER com search_path fixo e sem execução direta', () => {
    expect(sql).toMatch(/SECURITY DEFINER SET search_path = public/);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.record_pricing_history\(\) FROM PUBLIC, anon, authenticated;/);
  });
  it('rastreia os custos e preços que alimentam a precificação', () => {
    for (const col of ['package_cost', 'package_size', 'price', 'factory_price', 'transport_pack_cost', 'store_finish_cost', 'store_pack_cost']) expect(sql).toContain(`'${col}'`);
  });
});

import { dbErrorHint } from '@/lib/priceHistory';
import { readdirSync } from 'node:fs';
describe('dbErrorHint', () => {
  it('orienta quando a tabela não existe no banco', () => {
    expect(dbErrorHint("Could not find the table 'public.channel_fee_rates' in the schema cache", '17b-taxas-por-canal.sql')).toContain('17b-taxas-por-canal.sql');
    expect(dbErrorHint('relation "x" does not exist', '17a.sql')).toContain('SQL Editor');
  });
  it('outros erros seguem como vieram', () => { expect(dbErrorHint('permission denied', '17a.sql')).toBe('permission denied'); });
});

describe('SQL 17 (precificação para o SQL Editor)', () => {
  const dir = 'scripts/producao/17-precificacao';
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  it('tem as partes 17a a 17f, em ordem, cada uma apontando para uma migração que existe', () => {
    expect(files.map(f => f.slice(0, 3))).toEqual(['17a', '17b', '17c', '17d', '17e', '17f']);
    const migs = new Set(readdirSync('drizzle/migrations'));
    for (const f of files) {
      const ref = readFileSync(`${dir}/${f}`, 'utf8').match(/drizzle\/migrations\/(\S+\.sql)/)?.[1];
      expect(ref && migs.has(ref), `${f} -> ${ref}`).toBe(true);
    }
  });
  it.each(files)('%s é idempotente e sem acesso anônimo', f => {
    const s = readFileSync(`${dir}/${f}`, 'utf8');
    expect(s).not.toMatch(/CREATE TABLE (?!IF NOT EXISTS)/);
    expect(s).not.toMatch(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/);
    for (const [, name, table] of s.matchAll(/CREATE POLICY ("[^"]+"|\w+) ON (public\.\w+)/g)) expect(s).toContain(`DROP POLICY IF EXISTS ${name} ON ${table};`);
    for (const [, name, table] of s.matchAll(/CREATE TRIGGER (\w+) [\w ,]+? ON (public\.\w+)/g)) expect(s).toContain(`DROP TRIGGER IF EXISTS ${name} ON ${table};`);
    expect(s).not.toMatch(/GRANT[^;]*\banon\b/);
    expect(s).toContain("NOTIFY pgrst, 'reload schema'");
  });
});

describe('relatório de alterações de preço', async () => {
  const { filterHistory, historySummary, SYSTEM_USER } = await import('@/lib/priceHistory');
  const row = (o: Partial<import('@/lib/priceHistory').PricingHistoryRow>) => ({ id: 'x', entity: 'produto' as const, entity_id: 'p1', field: 'price', old_value: 10, new_value: 12, changed_by: 'u1', changed_at: '2026-12-01T10:00:00Z', ...o });
  const rows = [row({ id: 'a' }), row({ id: 'b', entity_id: 'p2', field: 'factory_price', old_value: 5, new_value: 4, changed_by: null }), row({ id: 'c', entity: 'ingrediente', entity_id: 'i1', field: 'package_cost', old_value: null, new_value: 8, changed_by: 'u2' })];
  const names: Record<string, string> = { p1: 'Cookie Pistache', p2: 'Brownie', i1: 'Açúcar' };
  const nameOf = (r: { entity_id: string }) => names[r.entity_id];

  it('filtra por campo, por quem alterou e pelo nome sem acento', () => {
    expect(filterHistory(rows, { field: 'factory_price' }, nameOf).map(r => r.id)).toEqual(['b']);
    expect(filterHistory(rows, { user: 'u1' }, nameOf).map(r => r.id)).toEqual(['a']);
    expect(filterHistory(rows, { user: SYSTEM_USER }, nameOf).map(r => r.id)).toEqual(['b']);
    expect(filterHistory(rows, { search: 'acucar' }, nameOf).map(r => r.id)).toEqual(['c']);
    expect(filterHistory(rows, {}, nameOf)).toHaveLength(3);
  });

  it('conta alterações, itens, aumentos e reduções; valor antigo vazio não é aumento', () => {
    expect(historySummary(rows)).toEqual({ changes: 3, items: 3, up: 1, down: 1 });
  });
});
