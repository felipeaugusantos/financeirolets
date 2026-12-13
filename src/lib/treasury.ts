/** Projeção de tesouraria por semana e prazos médios. Somente leitura: nunca lança nada. */
export interface TreasuryBill { type: string; net_amount: number | string; due_date: string | null }
export interface SettledRow { type: string; net_amount: number | string; competence_date: string | null; payment_date: string | null }
export interface RunRate { entradas: number; saidas: number }
export interface TreasuryWeek {
  index: number; start: string; end: string;
  /** Contas cadastradas com vencimento na semana. */
  entradas: number; saidas: number;
  /** Complemento pela média histórica, só o que falta além do já cadastrado. */
  entradasEstimadas: number; saidasEstimadas: number;
  resultado: number; saldoFinal: number;
}
export interface Treasury {
  saldoInicial: number; vencidosEntradas: number; vencidosSaidas: number;
  weeks: TreasuryWeek[]; menorSaldo: number; semanaMenorSaldo: number; semanaNegativa: number | null;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const abs = (v: number | string) => Math.abs(Number(v) || 0);
const dayMs = 86_400_000;
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();

export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * dayMs).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / dayMs);

/** Média semanal do que entrou e saiu do caixa nas últimas semanas completas antes de hoje. */
export function weeklyRunRate(settled: SettledRow[], today: string, weeksBack = 8): RunRate {
  const from = addDays(today, -7 * weeksBack);
  let entradas = 0, saidas = 0;
  for (const s of settled) {
    if (!s.payment_date || s.payment_date < from || s.payment_date >= today) continue;
    if (s.type === 'receita') entradas += abs(s.net_amount); else saidas += abs(s.net_amount);
  }
  return { entradas: r2(entradas / weeksBack), saidas: r2(saidas / weeksBack) };
}

/**
 * Semana 1 começa hoje. Vencidos ficam à parte, a menos que `includeOverdue` os traga para a semana 1.
 * Com `runRate`, cada semana usa o maior entre o cadastrado e a média — nunca soma os dois.
 */
export function buildTreasury(input: {
  openingBalance: number; bills: TreasuryBill[]; today: string; weeks?: number; runRate?: RunRate | null; includeOverdue?: boolean;
}): Treasury {
  const { openingBalance, bills, today, weeks = 13, runRate, includeOverdue } = input;
  const out: TreasuryWeek[] = Array.from({ length: weeks }, (_, i) => ({
    index: i + 1, start: addDays(today, 7 * i), end: addDays(today, 7 * i + 6),
    entradas: 0, saidas: 0, entradasEstimadas: 0, saidasEstimadas: 0, resultado: 0, saldoFinal: 0,
  }));
  let vencidosEntradas = 0, vencidosSaidas = 0;
  for (const b of bills) {
    if (!b.due_date) continue;
    const v = abs(b.net_amount), isIn = b.type === 'receita';
    let i = Math.floor(daysBetween(today, b.due_date) / 7);
    if (b.due_date < today) {
      if (isIn) vencidosEntradas += v; else vencidosSaidas += v;
      if (!includeOverdue) continue;
      i = 0;
    }
    if (i >= weeks) continue;
    if (isIn) out[i].entradas += v; else out[i].saidas += v;
  }
  let saldo = Number(openingBalance) || 0, menorSaldo = Infinity, semanaMenorSaldo = 1, semanaNegativa: number | null = null;
  for (const w of out) {
    w.entradas = r2(w.entradas); w.saidas = r2(w.saidas);
    if (runRate) {
      w.entradasEstimadas = r2(Math.max(0, runRate.entradas - w.entradas));
      w.saidasEstimadas = r2(Math.max(0, runRate.saidas - w.saidas));
    }
    w.resultado = r2(w.entradas + w.entradasEstimadas - w.saidas - w.saidasEstimadas);
    saldo = r2(saldo + w.resultado);
    w.saldoFinal = saldo;
    if (saldo < menorSaldo) { menorSaldo = saldo; semanaMenorSaldo = w.index; }
    if (saldo < 0 && semanaNegativa === null) semanaNegativa = w.index;
  }
  return { saldoInicial: r2(Number(openingBalance) || 0), vencidosEntradas: r2(vencidosEntradas), vencidosSaidas: r2(vencidosSaidas), weeks: out, menorSaldo, semanaMenorSaldo, semanaNegativa };
}

/** Prazo médio, ponderado pelo valor, da competência até o pagamento. Pagamento antecipado conta como 0 dia. */
export function averageTermDays(settled: SettledRow[], type: 'receita' | 'despesa'): number | null {
  let weighted = 0, total = 0;
  for (const s of settled) {
    if (s.type !== type || !s.competence_date || !s.payment_date) continue;
    const v = abs(s.net_amount);
    weighted += Math.max(0, daysBetween(s.competence_date, s.payment_date)) * v;
    total += v;
  }
  return total > 0 ? Math.round((weighted / total) * 10) / 10 : null;
}

/** Dias de estoque: valor parado ÷ consumo dos últimos 30 dias. Sem consumo, não há como medir. */
export const stockDays = (stockValue: number, consumption30d: number): number | null =>
  consumption30d > 0 ? Math.round((Math.max(stockValue, 0) / consumption30d) * 30 * 10) / 10 : null;

/** Ciclo financeiro = recebimento + estoque − pagamento. Positivo: a empresa financia a operação. */
export const cashCycle = (pmr: number | null, pme: number | null, pmp: number | null): number | null =>
  pmr === null || pmp === null ? null : Math.round((pmr + (pme ?? 0) - pmp) * 10) / 10;

/** Dias de caixa: quantos dias o saldo de hoje cobre no ritmo médio de saídas. Sem saídas no histórico, não há como medir. */
export const cashRunwayDays = (balance: number, weeklyOutflow: number): number | null =>
  weeklyOutflow > 0 ? Math.max(0, Math.floor(balance / (weeklyOutflow / 7))) : null;
