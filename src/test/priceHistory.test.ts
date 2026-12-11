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
