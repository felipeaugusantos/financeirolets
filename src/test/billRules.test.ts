import { describe, it, expect } from 'vitest';
import {
  addDays, attachmentPath, billHorizons, billSituation, daysOverdue, matchesBillSearch,
  settlementAmounts, settlementNote, sortBills, type BillLike,
} from '@/lib/billRules';

const TODAY = '2026-12-09';
const bill = (over: Partial<BillLike>): BillLike => ({
  description: 'Aluguel', net_amount: 100, due_date: TODAY, status: 'pendente', ...over,
});

describe('situação da conta', () => {
  it('classifica pelo vencimento e pelo status', () => {
    expect(billSituation(bill({ due_date: '2026-12-08' }), TODAY)).toBe('vencida');
    expect(billSituation(bill({ due_date: TODAY }), TODAY)).toBe('hoje');
    expect(billSituation(bill({ due_date: '2026-12-10', status: 'agendado' }), TODAY)).toBe('a_vencer');
    expect(billSituation(bill({ due_date: null }), TODAY)).toBe('sem_vencimento');
    expect(billSituation(bill({ due_date: '2026-11-01', status: 'pago' }), TODAY)).toBe('paga');
    expect(billSituation(bill({ due_date: '2026-11-01', status: 'cancelado' }), TODAY)).toBe('cancelada');
  });

  it('conta os dias de atraso só das contas em aberto, virando o mês', () => {
    expect(daysOverdue(bill({ due_date: '2026-11-29' }), TODAY)).toBe(10);
    expect(daysOverdue(bill({ due_date: '2026-11-29', status: 'recebido' }), TODAY)).toBe(0);
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  });
});

describe('faixas de horizonte', () => {
  it('separa vencidas, hoje, próximos 7 e 30 dias e ignora pagas e canceladas', () => {
    const h = billHorizons([
      bill({ due_date: '2026-12-01', net_amount: 50 }),
      bill({ due_date: TODAY, net_amount: 20 }),
      bill({ due_date: '2026-12-16', net_amount: 30 }), // 7º dia
      bill({ due_date: '2026-12-17', net_amount: 40 }), // 8º dia
      bill({ due_date: '2027-01-08', net_amount: 60 }), // 30º dia
      bill({ due_date: '2027-01-09', net_amount: 70 }), // 31º dia
      bill({ due_date: null, net_amount: 5 }),
      bill({ due_date: '2026-12-01', net_amount: 999, status: 'pago' }),
      bill({ due_date: '2026-12-01', net_amount: 999, status: 'cancelado' }),
    ], TODAY);
    expect(h.vencidas).toEqual({ count: 1, total: 50 });
    expect(h.hoje).toEqual({ count: 1, total: 20 });
    expect(h.prox7).toEqual({ count: 1, total: 30 });
    expect(h.prox30).toEqual({ count: 3, total: 130 });
    expect(h.aberto).toEqual({ count: 7, total: 275 });
  });
});

describe('busca e ordenação', () => {
  const b = bill({ description: 'Açúcar refinado', net_amount: 1234.56, partner: { name: 'Distribuidora São João' } });

  it('acha por descrição, parceiro e valor, sem depender de acento', () => {
    expect(matchesBillSearch(b, 'acucar')).toBe(true);
    expect(matchesBillSearch(b, 'sao joao')).toBe(true);
    expect(matchesBillSearch(b, '1.234,56')).toBe(true);
    expect(matchesBillSearch(b, '1234,5')).toBe(true);
    expect(matchesBillSearch(b, '1234.56')).toBe(true);
    expect(matchesBillSearch(b, 'farinha')).toBe(false);
    expect(matchesBillSearch(b, '999')).toBe(false);
    expect(matchesBillSearch(b, '  ')).toBe(true);
  });

  it('ordena por valor e deixa contas sem vencimento no fim', () => {
    const list = [
      bill({ description: 'B', net_amount: 10, due_date: null }),
      bill({ description: 'A', net_amount: 30, due_date: '2026-12-20' }),
      bill({ description: 'C', net_amount: 20, due_date: '2026-12-05' }),
    ];
    expect(sortBills(list, 'valor', true).map((x) => x.description)).toEqual(['A', 'C', 'B']);
    expect(sortBills(list, 'vencimento', false).map((x) => x.description)).toEqual(['C', 'A', 'B']);
    expect(sortBills(list, 'vencimento', true).map((x) => x.description)).toEqual(['A', 'C', 'B']);
    expect(list.map((x) => x.description)).toEqual(['B', 'A', 'C']);
  });
});

describe('baixa com juros, multa e desconto', () => {
  it('sem ajuste, mantém o valor da conta', () => {
    expect(settlementAmounts({ amount: 100, tax_amount: 10 })).toEqual({ adjusted: false, amount: 100, net_amount: 90, factor: 1 });
  });

  it('ajusta o valor da própria conta para o total pago, mantendo o imposto', () => {
    const s = settlementAmounts({ amount: 100, tax_amount: 10, interest: 5.5, discount: 2 });
    expect(s).toMatchObject({ adjusted: true, amount: 103.5, net_amount: 93.5 });
    expect(s.factor).toBeCloseTo(1.035);
    expect(s.error).toBeUndefined();
  });

  it('recusa desconto que zera a conta e valores negativos', () => {
    expect(settlementAmounts({ amount: 100, tax_amount: 0, discount: 100 }).error).toBeTruthy();
    expect(settlementAmounts({ amount: 100, tax_amount: 0, interest: -1 }).error).toBeTruthy();
  });

  it('registra o valor original na observação', () => {
    expect(settlementNote(100, 5.5, 2, '2026-12-08').replace(/\u00a0/g, ' '))
      .toBe('Baixa em 08/12/2026 com juros/multa de R$ 5,50 e desconto de R$ 2,00 (valor original R$ 100,00).');
  });
});

describe('anexos', () => {
  it('extrai o caminho do arquivo no bucket privado', () => {
    expect(attachmentPath('https://x.supabase.co/storage/v1/object/public/attachments/u1/t1/1_nota%20fiscal.pdf'))
      .toBe('u1/t1/1_nota fiscal.pdf');
    expect(attachmentPath('https://example.com/outro.pdf')).toBeNull();
  });
});
