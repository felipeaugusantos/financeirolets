/**
 * Indicadores e visão mensal do DRE & Fluxo Gerencial (8 grupos).
 * Tudo aqui deriva dos totais já calculados pelo motor único (`dreTotals.ts`):
 * nenhuma linha, fórmula ou lançamento é alterado.
 */

/** Linhas somadas de volta ao Superávit Operacional para chegar ao EBITDA: juros, IOF e IRPJ. */
export const EBITDA_ADD_BACK_CODES = ['4.2.02', '4.2.04', '2.3.03'] as const;

export interface DreValueLine {
  code: string | null;
  name?: string;
  value: number;
}

export interface DreIndicators {
  receita: number;
  margem: number;
  /** Margem de contribuição ÷ receita (0–1); null sem receita. */
  margemPct: number | null;
  despesasFixas: number;
  operacional: number;
  /** Total somado de volta (positivo quando havia despesa). */
  addBack: number;
  addBackLines: { code: string; name: string; value: number }[];
  ebitda: number;
  ebitdaPct: number | null;
  /** Receita necessária para cobrir as despesas fixas; null quando a margem não é positiva. */
  breakEven: number | null;
  /** Receita do período menos o ponto de equilíbrio. */
  folga: number | null;
}

export function dreIndicators(lines: DreValueLine[]): DreIndicators {
  const find = (code: string) => lines.find((l) => l.code === code);
  const v = (code: string) => find(code)?.value ?? 0;
  const receita = v('1');
  const margem = v('3');
  const despesasFixas = Math.abs(v('4'));
  const operacional = v('5');
  const addBackLines = EBITDA_ADD_BACK_CODES.flatMap((code) => {
    const l = find(code);
    // Despesas chegam negativas no DRE: somar de volta é inverter o sinal.
    return l && l.value !== 0 ? [{ code, name: l.name ?? code, value: -l.value }] : [];
  });
  const addBack = addBackLines.reduce((s, l) => s + l.value, 0);
  const ebitda = operacional + addBack;
  const margemPct = receita > 0 ? margem / receita : null;
  const breakEven = margemPct !== null && margemPct > 0 ? despesasFixas / margemPct : null;
  return {
    receita, margem, margemPct, despesasFixas, operacional, addBack, addBackLines,
    ebitda,
    ebitdaPct: receita > 0 ? ebitda / receita : null,
    breakEven,
    folga: breakEven === null ? null : receita - breakEven,
  };
}

/** Quanto do ponto de equilíbrio a receita do período já cobriu (1 = atingido); null quando não há ponto de equilíbrio. */
export const breakEvenProgress = (ind: Pick<DreIndicators, 'receita' | 'breakEven'>): number | null =>
  ind.breakEven === null ? null : ind.breakEven > 0 ? ind.receita / ind.breakEven : 1;

/** Meses (YYYY-MM) cobertos pelo período, em ordem. Datas são texto local, sem UTC. */
export function monthKeysBetween(dateFrom: string, dateTo: string): string[] {
  const [fy, fm] = dateFrom.split('-').map(Number);
  const [ty, tm] = dateTo.split('-').map(Number);
  if (!fy || !fm || !ty || !tm) return [];
  const out: string[] = [];
  for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return out;
}

/** Separa os lançamentos pelo mês da data usada no regime (competência ou pagamento). */
export function groupByMonth<T>(rows: T[], dateOf: (row: T) => string | null | undefined): Map<string, T[]> {
  const out = new Map<string, T[]>();
  rows.forEach((r) => {
    const d = dateOf(r);
    if (!d) return;
    const key = String(d).slice(0, 7);
    const list = out.get(key) || [];
    list.push(r);
    out.set(key, list);
  });
  return out;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-05" → "mai/26". */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1] ?? m}/${y.slice(2)}`;
}
