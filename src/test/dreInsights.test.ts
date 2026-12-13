import { describe, expect, it } from 'vitest';
import { breakEvenProgress, dreIndicators, groupByMonth, monthKeysBetween, monthLabel } from '@/lib/dreInsights';

const lines = (over: Record<string, number> = {}) => Object.entries({
  '1': 100000, '2': -40000, '3': 60000, '4': -45000, '5': 15000,
  '4.2.01': -900, '4.2.02': -1200, '4.2.04': -300, '2.3.03': -2500, ...over,
}).map(([code, value]) => ({ code, name: `Linha ${code}`, value }));

describe('Indicadores do DRE & Fluxo Gerencial', () => {
  it('EBITDA soma de volta juros, IOF e IRPJ ao superávit operacional', () => {
    const ind = dreIndicators(lines());
    expect(ind.addBack).toBe(4000);
    expect(ind.ebitda).toBe(19000);
    expect(ind.ebitdaPct).toBeCloseTo(0.19);
  });
  it('tarifas bancárias continuam como custo da operação', () => {
    expect(dreIndicators(lines()).addBackLines.map((l) => l.code)).not.toContain('4.2.01');
  });
  it('ponto de equilíbrio = despesas fixas ÷ margem de contribuição %', () => {
    const ind = dreIndicators(lines());
    expect(ind.breakEven).toBeCloseTo(75000);
    expect(ind.folga).toBeCloseTo(25000);
  });
  it('não inventa ponto de equilíbrio sem margem positiva ou sem receita', () => {
    expect(dreIndicators(lines({ '3': -5000 })).breakEven).toBeNull();
    expect(dreIndicators(lines({ '1': 0 })).breakEven).toBeNull();
  });
});

describe('Visão mês a mês', () => {
  it('lista todos os meses do período, virando o ano', () => {
    expect(monthKeysBetween('2026-11-15', '2027-02-03')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthKeysBetween('2026-05-01', '2026-05-31')).toEqual(['2026-05']);
  });
  it('separa os lançamentos pelo mês da data e ignora os sem data', () => {
    const g = groupByMonth(
      [{ id: 'a', d: '2026-05-31' }, { id: 'b', d: '2026-06-01' }, { id: 'c', d: '2026-05-01' }, { id: 'x', d: null }],
      (r) => r.d,
    );
    expect(g.get('2026-05')?.map((r) => r.id)).toEqual(['a', 'c']);
    expect(g.get('2026-06')?.map((r) => r.id)).toEqual(['b']);
    expect(g.size).toBe(2);
  });
  it('rotula o mês em português', () => {
    expect(monthLabel('2026-05')).toBe('mai/26');
  });
});

describe('breakEvenProgress', () => {
  it('receita ÷ ponto de equilíbrio', () => {
    expect(breakEvenProgress({ receita: 100000, breakEven: 75000 })).toBeCloseTo(1.3333, 3);
    expect(breakEvenProgress({ receita: 30000, breakEven: 75000 })).toBe(0.4);
  });
  it('sem despesas fixas já está atingido; sem margem positiva não mede', () => {
    expect(breakEvenProgress({ receita: 1000, breakEven: 0 })).toBe(1);
    expect(breakEvenProgress({ receita: 1000, breakEven: null })).toBeNull();
  });
});
