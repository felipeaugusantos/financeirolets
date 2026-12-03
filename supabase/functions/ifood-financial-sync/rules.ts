// Regras puras da sincronização da API Financeira do iFood (somente leitura).
// Vendas viram store_sales (canal 'ifood', informativo); repasses viram ifood_settlements.
// Nada aqui cria lançamentos nem altera DRE/Dashboard.
import { z } from 'zod';

export const IFOOD_API = 'https://merchant-api.ifood.com.br';
// Caminhos centralizados: confirmar com a versão liberada na homologação do app.
export const ENDPOINTS = {
  token: '/authentication/v1.0/oauth/token',
  sales: (m: string) => `/financial/v2.1/merchants/${m}/sales`,
  settlements: (m: string) => `/financial/v2/merchants/${m}/settlements`,
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data no formato AAAA-MM-DD');
export const syncSchema = z.object({
  storeId: z.string().uuid('Loja inválida'),
  from: isoDate,
  to: isoDate,
}).refine(v => v.from <= v.to, 'Data inicial depois da final')
  .refine(v => (Date.parse(v.to) - Date.parse(v.from)) / 86400000 <= 31, 'Período máximo de 31 dias por sincronização');

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
type Obj = Record<string, unknown>;
const pick = (o: Obj, ...keys: string[]) => { for (const k of keys) if (o?.[k] != null) return o[k]; return undefined; };

export interface StoreSaleRow {
  channel: 'ifood'; unit_id: string | null; external_id: string; sold_at: string | null;
  gross: number; discount: number; delivery_fee: number; net: number;
  payment_method: string | null; sale_type: string | null; status: string | null; source_file: string; raw: unknown;
}

export function mapSale(s: Obj, unitId: string | null): StoreSaleRow | null {
  const id = pick(s, 'orderId', 'id');
  if (!id) return null;
  const bill = (pick(s, 'billingSummary', 'billing') ?? {}) as Obj;
  const gross = num(pick(bill, 'totalBag', 'grossValue') ?? pick(s, 'grossValue', 'orderAmount'));
  const fee = num(pick(bill, 'deliveryFee') ?? pick(s, 'deliveryFee'));
  const discount = num(pick(bill, 'merchantBenefits', 'discount') ?? pick(s, 'merchantPromo'));
  const netRaw = pick(bill, 'netValue', 'expectedPayout') ?? pick(s, 'netValue');
  const payment = (pick(s, 'payment') ?? {}) as Obj;
  return {
    channel: 'ifood', unit_id: unitId, external_id: String(id),
    sold_at: day(pick(s, 'orderDate', 'salesDate', 'createdAt')),
    gross, discount, delivery_fee: fee,
    net: netRaw != null ? num(netRaw) : num(gross - discount),
    payment_method: (pick(payment, 'method', 'type') ?? pick(s, 'paymentMethod') ?? null) as string | null,
    sale_type: (pick(s, 'orderType', 'salesChannel') ?? null) as string | null,
    status: (pick(s, 'currentStatus', 'status') ?? null) as string | null,
    source_file: 'api-ifood', raw: s,
  };
}

export interface SettlementRow {
  store_id: string; external_id: string; payment_date: string | null; period_start: string | null; period_end: string | null;
  gross: number; net: number; status: string | null; raw: unknown;
}

export function mapSettlement(s: Obj, storeId: string): SettlementRow | null {
  const id = pick(s, 'id', 'settlementId', 'transferId');
  if (!id) return null;
  return {
    store_id: storeId, external_id: String(id),
    payment_date: day(pick(s, 'paymentDate', 'expectedPaymentDate', 'transferDate')),
    period_start: day(pick(s, 'startDateCalculation', 'periodStart', 'beginDate')),
    period_end: day(pick(s, 'endDateCalculation', 'periodEnd', 'endDate')),
    gross: num(pick(s, 'grossValue', 'totalGross')),
    net: num(pick(s, 'netValue', 'amount', 'value')),
    status: (pick(s, 'status') ?? null) as string | null, raw: s,
  };
}

// Aceita lista direta ou envelopes comuns ({ data }, { content }, { sales }, { settlements }).
export function listOf(body: unknown): Obj[] {
  if (Array.isArray(body)) return body as Obj[];
  const b = (body ?? {}) as Obj;
  for (const k of ['data', 'content', 'sales', 'settlements', 'items']) if (Array.isArray(b[k])) return b[k] as Obj[];
  return [];
}

// Mensagem segura para a tela: nunca devolve o corpo do iFood.
export function ifoodFailure(status: number): { status: number; error: string } {
  if (status === 401) return { status: 502, error: 'Credenciais do iFood recusadas. Confira Client ID e Client Secret.' };
  if (status === 403) return { status: 502, error: 'O app ainda não tem permissão para esta loja no iFood (homologação ou autorização pendente).' };
  if (status === 404) return { status: 502, error: 'Loja não encontrada no iFood. Confira o Merchant ID.' };
  if (status === 429) return { status: 429, error: 'O iFood limitou as consultas. Tente de novo em alguns minutos.' };
  return { status: 502, error: 'O iFood não respondeu como esperado. Tente novamente mais tarde.' };
}
