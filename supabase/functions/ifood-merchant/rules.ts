// Regras puras da operação de loja via API Merchant do iFood (lojas, disponibilidade, pausas e horários).
// Nada aqui toca lançamentos, DRE ou Dashboard: a função só conversa com o iFood.
import { z } from 'zod';

export const IFOOD_API = 'https://merchant-api.ifood.com.br';
const BASE = '/merchant/v1.0/merchants';
export const ENDPOINTS = {
  token: '/authentication/v1.0/oauth/token',
  list: `${BASE}?page=1&size=100`,
  details: (m: string) => `${BASE}/${m}`,
  status: (m: string) => `${BASE}/${m}/status`,
  interruptions: (m: string) => `${BASE}/${m}/interruptions`,
  interruption: (m: string, id: string) => `${BASE}/${m}/interruptions/${id}`,
  hours: (m: string) => `${BASE}/${m}/opening-hours`,
};

export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
export type Day = typeof DAYS[number];
export interface Shift { dayOfWeek: Day; start: string; duration: number }

const minutes = (hhmmss: string) => Number(hhmmss.slice(0, 2)) * 60 + Number(hhmmss.slice(3, 5));

/** Dois turnos do mesmo dia que se cruzam: o iFood recusa a grade inteira. */
export function hasOverlap(shifts: Shift[]): boolean {
  return DAYS.some(day => {
    const list = shifts.filter(s => s.dayOfWeek === day).map(s => [minutes(s.start), minutes(s.start) + s.duration]).sort((a, b) => a[0] - b[0]);
    return list.some((s, i) => i > 0 && s[0] < list[i - 1][1]);
  });
}

export const MAX_PAUSE_DAYS = 7;
/** Motivo pelo qual a pausa não pode ser criada, ou null quando está válida. */
export function pauseProblem(start: string, end: string, now = Date.now()): string | null {
  const s = Date.parse(start), e = Date.parse(end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 'Informe início e fim da pausa';
  if (e <= s) return 'O fim da pausa precisa ser depois do início';
  if (e <= now) return 'A pausa já terminaria no passado';
  if (e - s > MAX_PAUSE_DAYS * 86400000) return `A pausa pode ter no máximo ${MAX_PAUSE_DAYS} dias`;
  return null;
}

const storeId = z.string().uuid('Loja inválida');
const shift = z.object({
  dayOfWeek: z.enum(DAYS),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:00$/, 'Horário no formato HH:MM:00'),
  duration: z.number().int().min(1, 'Turno sem duração').max(1440, 'Turno maior que 24 horas'),
});

export const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list'), storeId }),
  z.object({ action: z.literal('overview'), storeId }),
  z.object({ action: z.literal('createInterruption'), storeId, description: z.string().trim().min(3, 'Descreva o motivo da pausa').max(200), start: z.string().max(40), end: z.string().max(40) }),
  z.object({ action: z.literal('deleteInterruption'), storeId, interruptionId: z.string().regex(/^[A-Za-z0-9-]{1,64}$/, 'Pausa inválida') }),
  z.object({ action: z.literal('setHours'), storeId, shifts: z.array(shift).min(1, 'Informe ao menos um horário').max(70) }),
]).superRefine((v, ctx) => {
  if (v.action === 'createInterruption') { const p = pauseProblem(v.start, v.end); if (p) ctx.addIssue({ code: 'custom', message: p }); }
  if (v.action === 'setHours' && hasOverlap(v.shifts)) ctx.addIssue({ code: 'custom', message: 'Há horários que se cruzam no mesmo dia' });
});
export type MerchantAction = z.infer<typeof actionSchema>;

/** Ações que alteram a loja no iFood: só Admin e Financeiro. */
export const isWrite = (action: MerchantAction['action']) => action === 'createInterruption' || action === 'deleteInterruption' || action === 'setHours';

// Mensagem segura para a tela: nunca devolve o corpo do iFood.
export function merchantFailure(status: number): { status: number; error: string } {
  if (status === 400) return { status: 502, error: 'O iFood recusou os dados enviados. Confira a pausa ou os horários.' };
  if (status === 401) return { status: 502, error: 'Credenciais do iFood recusadas. Confira Client ID e Client Secret.' };
  if (status === 403) return { status: 502, error: 'O app ainda não tem permissão para esta loja no iFood (módulo Merchant ou autorização pendente).' };
  if (status === 404) return { status: 502, error: 'Loja ou pausa não encontrada no iFood. Confira o Merchant ID.' };
  if (status === 409) return { status: 502, error: 'Já existe uma pausa nesse período no iFood.' };
  if (status === 429) return { status: 429, error: 'O iFood limitou as consultas. Tente de novo em alguns minutos.' };
  return { status: 502, error: 'O iFood não respondeu como esperado. Tente novamente mais tarde.' };
}

/** Falha ao pedir o acesso (antes de qualquer consulta de loja): o problema é a credencial do aplicativo. */
export function tokenFailure(status: number): { status: number; error: string } {
  if (status === 429) return merchantFailure(429);
  if (status >= 500) return merchantFailure(status);
  return { status: 502, error: 'O iFood não liberou o acesso para este aplicativo. Confira no Portal do Desenvolvedor se o Client ID e o Client Secret cadastrados são do aplicativo de teste e se ele está ativo.' };
}
