import { describe, it, expect } from 'vitest';
import { actionSchema, hasOverlap, isWrite, merchantFailure, pauseProblem, tokenFailure } from '../../supabase/functions/ifood-merchant/rules';
import { applyChecklistWeekend, shiftsFromWeek, weekFromShifts, weekProblems, rangeToShift, readShifts, emptyWeek } from '@/lib/ifoodMerchant';

const store = '11111111-1111-4111-8111-111111111111';
describe('Operação iFood (API Merchant)', () => {
  it('checklist: sábado 10–19 e domingo 9–12, 13–16 e 17–23, sem mexer nos outros dias', () => {
    const week = applyChecklistWeekend(weekFromShifts([{ dayOfWeek: 'MONDAY', start: '11:00:00', duration: 600 }, { dayOfWeek: 'SATURDAY', start: '08:00:00', duration: 60 }]));
    expect(shiftsFromWeek(week)).toEqual([
      { dayOfWeek: 'MONDAY', start: '11:00:00', duration: 600 },
      { dayOfWeek: 'SATURDAY', start: '10:00:00', duration: 540 },
      { dayOfWeek: 'SUNDAY', start: '09:00:00', duration: 180 },
      { dayOfWeek: 'SUNDAY', start: '13:00:00', duration: 180 },
      { dayOfWeek: 'SUNDAY', start: '17:00:00', duration: 360 },
    ]);
    expect(weekProblems(week)).toEqual([]);
  });
  it('faixa que passa da meia-noite vira duração até o dia seguinte e volta igual', () => {
    expect(rangeToShift('FRIDAY', { start: '18:00', end: '02:00' })).toEqual({ dayOfWeek: 'FRIDAY', start: '18:00:00', duration: 480 });
    expect(weekFromShifts([{ dayOfWeek: 'FRIDAY', start: '18:00:00', duration: 480 }]).FRIDAY).toEqual([{ start: '18:00', end: '02:00' }]);
  });
  it('recusa horários que se cruzam no mesmo dia, na tela e no servidor', () => {
    const week = { ...emptyWeek(), SUNDAY: [{ start: '09:00', end: '12:00' }, { start: '11:00', end: '14:00' }] };
    expect(weekProblems(week)).toEqual(['Domingo: há horários que se cruzam']);
    expect(hasOverlap(shiftsFromWeek(week))).toBe(true);
    expect(actionSchema.safeParse({ action: 'setHours', storeId: store, shifts: shiftsFromWeek(week) }).success).toBe(false);
    expect(actionSchema.safeParse({ action: 'setHours', storeId: store, shifts: shiftsFromWeek(applyChecklistWeekend(emptyWeek())) }).success).toBe(true);
  });
  it('pausa precisa terminar depois do início, no futuro e em até 7 dias', () => {
    const now = Date.parse('2026-12-08T15:00:00Z');
    expect(pauseProblem('2026-12-08T15:00:00Z', '2026-12-08T16:00:00Z', now)).toBeNull();
    expect(pauseProblem('2026-12-08T16:00:00Z', '2026-12-08T15:00:00Z', now)).toMatch(/depois do início/);
    expect(pauseProblem('2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z', now)).toMatch(/passado/);
    expect(pauseProblem('2026-12-08T15:00:00Z', '2026-12-20T15:00:00Z', now)).toMatch(/7 dias/);
  });
  it('só pausas e horários contam como alteração; consultas não', () => {
    expect(['createInterruption', 'deleteInterruption', 'setHours'].every(a => isWrite(a as never))).toBe(true);
    expect(isWrite('list')).toBe(false);
    expect(isWrite('overview')).toBe(false);
  });
  it('lê a grade devolvida pelo iFood e traduz erros sem expor o corpo', () => {
    expect(readShifts({ shifts: [{ id: 'x', dayOfWeek: 'SATURDAY', start: '10:00:00', duration: 540 }, { dayOfWeek: 'NOPE', start: '10:00:00', duration: 1 }] }))
      .toEqual([{ dayOfWeek: 'SATURDAY', start: '10:00:00', duration: 540 }]);
    expect(merchantFailure(403).error).toMatch(/permissão/);
    expect(merchantFailure(429).status).toBe(429);
    expect(tokenFailure(403).error).toMatch(/Client ID/);
  });
});
