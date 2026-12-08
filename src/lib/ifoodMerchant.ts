// Conversões da grade de horários do iFood (API Merchant) para a tela de Operação iFood.
// O iFood guarda cada turno como início + duração em minutos e substitui a semana inteira a cada gravação.
export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
export type Day = typeof DAYS[number];
export const DAY_LABEL: Record<Day, string> = {
  MONDAY: 'Segunda', TUESDAY: 'Terça', WEDNESDAY: 'Quarta', THURSDAY: 'Quinta', FRIDAY: 'Sexta', SATURDAY: 'Sábado', SUNDAY: 'Domingo',
};
export interface Shift { dayOfWeek: Day; start: string; duration: number }
/** Faixa como a pessoa digita: "10:00" às "19:00". Fim menor ou igual ao início vira o dia seguinte. */
export interface Range { start: string; end: string }
export type Week = Record<Day, Range[]>;

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const valid = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export const emptyWeek = (): Week => Object.fromEntries(DAYS.map(d => [d, []])) as unknown as Week;

export function rangeToShift(day: Day, r: Range): Shift {
  const start = toMin(r.start), end = toMin(r.end);
  return { dayOfWeek: day, start: `${r.start}:00`, duration: end > start ? end - start : end + 1440 - start };
}
export const shiftToRange = (s: Shift): Range => ({ start: s.start.slice(0, 5), end: toTime(toMin(s.start) + s.duration) });

export function weekFromShifts(shifts: Shift[]): Week {
  const week = emptyWeek();
  for (const s of shifts) if (week[s.dayOfWeek]) week[s.dayOfWeek].push(shiftToRange(s));
  for (const d of DAYS) week[d].sort((a, b) => a.start.localeCompare(b.start));
  return week;
}
export const shiftsFromWeek = (week: Week): Shift[] => DAYS.flatMap(d => week[d].map(r => rangeToShift(d, r)));

/** Problemas que impedem gravar a grade (faixa incompleta ou faixas que se cruzam no mesmo dia). */
export function weekProblems(week: Week): string[] {
  const out: string[] = [];
  for (const d of DAYS) {
    if (week[d].some(r => !valid(r.start) || !valid(r.end))) { out.push(`${DAY_LABEL[d]}: preencha início e fim`); continue; }
    const list = week[d].map(r => rangeToShift(d, r)).map(s => [toMin(s.start), toMin(s.start) + s.duration]).sort((a, b) => a[0] - b[0]);
    if (list.some((s, i) => i > 0 && s[0] < list[i - 1][1])) out.push(`${DAY_LABEL[d]}: há horários que se cruzam`);
  }
  return out;
}

/** Horários pedidos no checklist de homologação do iFood; os outros dias ficam como estão. */
export const CHECKLIST_WEEKEND: Pick<Week, 'SATURDAY' | 'SUNDAY'> = {
  SATURDAY: [{ start: '10:00', end: '19:00' }],
  SUNDAY: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '16:00' }, { start: '17:00', end: '23:00' }],
};
export const applyChecklistWeekend = (week: Week): Week => ({
  ...week, SATURDAY: CHECKLIST_WEEKEND.SATURDAY.map(r => ({ ...r })), SUNDAY: CHECKLIST_WEEKEND.SUNDAY.map(r => ({ ...r })),
});

/** Lê a lista de turnos de respostas do iFood ({ shifts } ou lista direta), ignorando itens fora do padrão. */
export function readShifts(body: unknown): Shift[] {
  const list = Array.isArray(body) ? body : (body as { shifts?: unknown })?.shifts;
  if (!Array.isArray(list)) return [];
  return list.filter((s): s is Shift => !!s && (DAYS as readonly string[]).includes(s.dayOfWeek) && /^\d{2}:\d{2}/.test(String(s.start)) && Number(s.duration) > 0)
    .map(s => ({ dayOfWeek: s.dayOfWeek, start: String(s.start).slice(0, 8).padEnd(8, ':00'), duration: Number(s.duration) }));
}
