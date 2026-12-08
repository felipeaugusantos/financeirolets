import { describe, it, expect } from 'vitest';
import { planOfxImport } from '@/lib/ofxDedupe';

const line = (fitid: string, posted_at: string, amount: number, memo: string) => ({ fitid, posted_at, amount, memo });

describe('importação de OFX: linha nova ou já gravada', () => {
  it('importa a linha quando o mesmo FITID já foi usado em outro mês por outra movimentação', () => {
    const november = [line('N10112', '2026-11-03', 687.89, 'STONE MASTER DEBITO')];
    const plan = planOfxImport(november, [], ['N10112']);
    expect(plan.fresh).toHaveLength(1);
    expect(plan.fresh[0]).toMatchObject({ posted_at: '2026-11-03', amount: 687.89, fitid: 'N10112@2026-11-03' });
  });

  it('não importa de novo a mesma movimentação que veio com outro FITID em outro arquivo', () => {
    const existing = [line('N1189E', '2026-11-04', 8144.62, 'PIX RECEBIDO REM: MARTINHO  SOUZA PRODU 04/11')];
    const plan = planOfxImport([line('N103D0', '2026-11-04', 8144.62, 'PIX RECEBIDO REM: MARTINHO SOUZA PRODU 04/11')], existing);
    expect(plan.fresh).toHaveLength(0);
    expect(plan.matched[0].existing.fitid).toBe('N1189E');
  });

  it('conta linhas iguais uma a uma: duas no arquivo e uma gravada deixam uma nova', () => {
    const file = [
      line('N10C2C', '2026-11-12', -72.5, 'PIX ENVIADO DES: Ester 12/11'),
      line('N10C42', '2026-11-12', -72.5, 'PIX ENVIADO DES: Ester 12/11'),
    ];
    const plan = planOfxImport(file, [file[0]]);
    expect(plan.fresh.map(l => l.fitid)).toEqual(['N10C42']);
  });

  it('reler o mesmo arquivo não traz nenhuma linha nova', () => {
    const file = [line('A', '2026-11-03', 10, 'X'), line('B', '2026-11-03', 10, 'X'), line('C', '2026-11-04', -5, 'Y')];
    const plan = planOfxImport(file, file);
    expect(plan.fresh).toHaveLength(0);
    expect(plan.matched.map(m => m.existing.fitid)).toEqual(['A', 'B', 'C']);
  });

  it('nunca gera dois FITIDs iguais para a mesma conta', () => {
    const file = [line('N1', '2026-11-03', 10, 'A'), line('N1', '2026-11-03', 20, 'B')];
    const plan = planOfxImport(file, [line('N1@2026-11-03', '2026-11-03', 30, 'C')], ['N1']);
    const fitids = plan.fresh.map(l => l.fitid);
    expect(fitids).toHaveLength(2);
    expect(new Set([...fitids, 'N1', 'N1@2026-11-03']).size).toBe(4);
  });

  it('valor ou data diferentes são movimentações diferentes', () => {
    const existing = [line('A', '2026-11-03', 100, 'PIX')];
    const plan = planOfxImport([line('B', '2026-11-03', 100.01, 'PIX'), line('C', '2026-11-04', 100, 'PIX')], existing);
    expect(plan.fresh).toHaveLength(2);
  });
});
