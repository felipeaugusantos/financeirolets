import { describe, it, expect } from 'vitest';
import { averageTermDays, buildTreasury, cashCycle, cashRunwayDays, stockDays, weeklyRunRate } from '@/lib/treasury';

const today = '2026-12-10';

describe('buildTreasury', () => {
  it('projeta 13 semanas a partir de hoje e acumula o saldo', () => {
    const t = buildTreasury({ openingBalance: 1000, today, bills: [
      { type: 'receita', net_amount: 500, due_date: '2026-12-10' }, // semana 1 (hoje)
      { type: 'despesa', net_amount: 200, due_date: '2026-12-16' }, // semana 1 (último dia)
      { type: 'despesa', net_amount: 2000, due_date: '2026-12-17' }, // semana 2
      { type: 'receita', net_amount: 900, due_date: '2027-03-10' }, // semana 13 (último dia)
      { type: 'receita', net_amount: 999, due_date: '2027-03-11' }, // fora
    ] });
    expect(t.weeks).toHaveLength(13);
    expect(t.weeks[0]).toMatchObject({ start: '2026-12-10', end: '2026-12-16', entradas: 500, saidas: 200, saldoFinal: 1300 });
    expect(t.weeks[1].saldoFinal).toBe(-700);
    expect(t.weeks[12].saldoFinal).toBe(200);
    expect(t.semanaNegativa).toBe(2);
    expect(t.menorSaldo).toBe(-700);
  });

  it('deixa os vencidos à parte, salvo quando pedido para a semana 1', () => {
    const bills = [{ type: 'despesa', net_amount: 300, due_date: '2026-12-01' }, { type: 'receita', net_amount: 50, due_date: null }];
    const fora = buildTreasury({ openingBalance: 0, today, bills });
    expect(fora.vencidosSaidas).toBe(300);
    expect(fora.weeks[0].saidas).toBe(0);
    const dentro = buildTreasury({ openingBalance: 0, today, bills, includeOverdue: true });
    expect(dentro.weeks[0].saidas).toBe(300);
    expect(dentro.weeks[12].saldoFinal).toBe(-300);
  });

  it('usa o maior entre o cadastrado e a média, sem somar os dois', () => {
    const t = buildTreasury({ openingBalance: 0, today, weeks: 2, runRate: { entradas: 1000, saidas: 600 }, bills: [
      { type: 'receita', net_amount: 400, due_date: '2026-12-11' },
      { type: 'despesa', net_amount: 900, due_date: '2026-12-11' },
    ] });
    expect(t.weeks[0]).toMatchObject({ entradas: 400, entradasEstimadas: 600, saidas: 900, saidasEstimadas: 0, resultado: 100 });
    expect(t.weeks[1]).toMatchObject({ entradasEstimadas: 1000, saidasEstimadas: 600, saldoFinal: 500 });
  });
});

describe('médias e prazos', () => {
  it('média semanal considera só as 8 semanas antes de hoje', () => {
    const r = weeklyRunRate([
      { type: 'receita', net_amount: 8000, competence_date: null, payment_date: '2026-12-09' },
      { type: 'despesa', net_amount: 4000, competence_date: null, payment_date: '2026-10-15' }, // primeiro dia da janela
      { type: 'receita', net_amount: 999, competence_date: null, payment_date: '2026-10-14' }, // antes
      { type: 'receita', net_amount: 999, competence_date: null, payment_date: today }, // hoje ainda não fechou
    ], today);
    expect(r).toEqual({ entradas: 1000, saidas: 500 });
  });

  it('prazo médio é ponderado pelo valor e nunca negativo', () => {
    const rows = [
      { type: 'receita', net_amount: 100, competence_date: '2026-11-01', payment_date: '2026-11-31'.replace('31', '30') }, // 29 dias
      { type: 'receita', net_amount: 300, competence_date: '2026-11-01', payment_date: '2026-11-02' }, // 1 dia
      { type: 'receita', net_amount: 600, competence_date: '2026-11-10', payment_date: '2026-11-05' }, // antecipado = 0
      { type: 'despesa', net_amount: 50, competence_date: '2026-11-01', payment_date: '2026-11-11' },
    ];
    expect(averageTermDays(rows, 'receita')).toBe(3.2);
    expect(averageTermDays(rows, 'despesa')).toBe(10);
    expect(averageTermDays([], 'receita')).toBeNull();
  });

  it('ciclo financeiro = recebimento + estoque − pagamento', () => {
    expect(stockDays(3000, 6000)).toBe(15);
    expect(stockDays(3000, 0)).toBeNull();
    expect(cashCycle(20, 15, 28)).toBe(7);
    expect(cashCycle(20, null, 28)).toBe(-8);
    expect(cashCycle(null, 15, 28)).toBeNull();
  });
});

describe('cashRunwayDays', () => {
  it('saldo ÷ saída média diária, em dias inteiros', () => {
    expect(cashRunwayDays(30000, 7000)).toBe(30); // R$ 1.000 por dia
    expect(cashRunwayDays(1500, 7000)).toBe(1);
  });
  it('saldo negativo dá zero dia; sem saídas no histórico não mede', () => {
    expect(cashRunwayDays(-500, 7000)).toBe(0);
    expect(cashRunwayDays(1000, 0)).toBeNull();
  });
});
