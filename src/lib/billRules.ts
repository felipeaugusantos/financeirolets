/**
 * Regras de Contas a Pagar e a Receber: situação pelo vencimento, faixas de horizonte,
 * busca, ordenação e o valor final de uma baixa com juros, multa ou desconto.
 * Só cálculo — nada aqui grava no banco.
 */

export type BillStatus = 'pendente' | 'pago' | 'recebido' | 'cancelado' | 'agendado';
export type BillSituation = 'paga' | 'cancelada' | 'vencida' | 'hoje' | 'a_vencer' | 'sem_vencimento';
export type BillView = 'pendentes' | 'pagas' | 'canceladas';
export type BillSortKey = 'vencimento' | 'pagamento' | 'descricao' | 'parceiro' | 'valor';

export interface BillLike {
  description: string;
  net_amount: number | string | null;
  due_date: string | null;
  payment_date?: string | null;
  status: BillStatus;
  partner?: { name: string } | null;
}

const num = (v: number | string | null | undefined) => Number(v) || 0;
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Soma dias a uma data "yyyy-MM-dd" sem depender do fuso. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function billSituation(bill: Pick<BillLike, 'status' | 'due_date'>, today: string): BillSituation {
  if (bill.status === 'pago' || bill.status === 'recebido') return 'paga';
  if (bill.status === 'cancelado') return 'cancelada';
  if (!bill.due_date) return 'sem_vencimento';
  if (bill.due_date < today) return 'vencida';
  if (bill.due_date === today) return 'hoje';
  return 'a_vencer';
}

/** Dias de atraso de uma conta em aberto (0 quando não está vencida). */
export function daysOverdue(bill: Pick<BillLike, 'status' | 'due_date'>, today: string): number {
  if (billSituation(bill, today) !== 'vencida') return 0;
  return Math.round((Date.parse(today) - Date.parse(bill.due_date!)) / 86_400_000);
}

export interface Bucket { count: number; total: number }
export interface BillHorizons {
  aberto: Bucket;
  vencidas: Bucket;
  hoje: Bucket;
  /** De amanhã até 7 dias à frente. */
  prox7: Bucket;
  /** De amanhã até 30 dias à frente (inclui os 7 primeiros). */
  prox30: Bucket;
}

/** Faixas de horizonte das contas em aberto (pagas e canceladas ficam de fora). */
export function billHorizons(bills: BillLike[], today: string): BillHorizons {
  const h: BillHorizons = {
    aberto: { count: 0, total: 0 }, vencidas: { count: 0, total: 0 }, hoje: { count: 0, total: 0 },
    prox7: { count: 0, total: 0 }, prox30: { count: 0, total: 0 },
  };
  const add = (b: Bucket, v: number) => { b.count += 1; b.total = round2(b.total + v); };
  const in7 = addDays(today, 7);
  const in30 = addDays(today, 30);
  for (const bill of bills) {
    const s = billSituation(bill, today);
    if (s === 'paga' || s === 'cancelada') continue;
    const v = num(bill.net_amount);
    add(h.aberto, v);
    if (s === 'vencida') add(h.vencidas, v);
    else if (s === 'hoje') add(h.hoje, v);
    else if (s === 'a_vencer') {
      if (bill.due_date! <= in7) add(h.prox7, v);
      if (bill.due_date! <= in30) add(h.prox30, v);
    }
  }
  return h;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Busca por descrição, parceiro ou valor ("1.234,56", "1234.56" ou parte do número). */
export function matchesBillSearch(bill: BillLike, search: string): boolean {
  const q = normalize(search);
  if (!q) return true;
  if (normalize(bill.description).includes(q)) return true;
  if (bill.partner?.name && normalize(bill.partner.name).includes(q)) return true;
  if (/^[\d.,]+$/.test(q)) {
    const value = num(bill.net_amount);
    const br = value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const digits = (s: string) => s.replace(/\./g, '');
    if (digits(br).includes(digits(q)) || value.toFixed(2).includes(q)) return true;
  }
  return false;
}

/** Ordena sem alterar a lista original; contas sem data vão para o fim. */
export function sortBills<T extends BillLike>(bills: T[], key: BillSortKey, desc: boolean): T[] {
  const dir = desc ? -1 : 1;
  const text = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
  const date = (a: string | null | undefined, b: string | null | undefined) => {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return dir * a.localeCompare(b);
  };
  return [...bills].sort((a, b) => {
    switch (key) {
      case 'valor': return dir * (num(a.net_amount) - num(b.net_amount));
      case 'descricao': return dir * text(a.description, b.description);
      case 'parceiro': return dir * text(a.partner?.name ?? '', b.partner?.name ?? '');
      case 'pagamento': return date(a.payment_date, b.payment_date);
      default: return date(a.due_date, b.due_date);
    }
  });
}

export interface SettlementInput {
  amount: number | string | null;
  tax_amount: number | string | null;
  /** Juros e multa somados ao valor. */
  interest?: number;
  /** Desconto abatido do valor. */
  discount?: number;
}

export interface Settlement {
  /** Houve juros, multa ou desconto. */
  adjusted: boolean;
  amount: number;
  net_amount: number;
  /** Fator para reajustar rateios em R$ (1 quando o valor não muda). */
  factor: number;
  error?: string;
}

/**
 * Juros, multa e desconto ajustam o valor da própria conta: ela passa a valer o total pago
 * (valor + juros/multa − desconto) e o imposto retido não muda.
 */
export function settlementAmounts(input: SettlementInput): Settlement {
  const amount = num(input.amount);
  const tax = num(input.tax_amount);
  const interest = round2(input.interest || 0);
  const discount = round2(input.discount || 0);
  const base = { adjusted: false, amount, net_amount: round2(amount - tax), factor: 1 };
  if (interest < 0 || discount < 0) return { ...base, error: 'Juros e desconto não podem ser negativos.' };
  if (interest === 0 && discount === 0) return base;
  const newAmount = round2(amount + interest - discount);
  const net = round2(newAmount - tax);
  if (net <= 0) return { ...base, error: 'O desconto não pode zerar o valor da conta.' };
  return { adjusted: true, amount: newAmount, net_amount: net, factor: amount > 0 ? newAmount / amount : 1 };
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Observação que guarda o valor original quando a baixa muda o valor da conta. */
export function settlementNote(original: number, interest: number, discount: number, date: string): string {
  const [y, m, d] = date.split('-');
  const parts = [interest > 0 ? `juros/multa de ${brl(interest)}` : '', discount > 0 ? `desconto de ${brl(discount)}` : ''].filter(Boolean);
  return `Baixa em ${d}/${m}/${y} com ${parts.join(' e ')} (valor original ${brl(original)}).`;
}

/** Caminho do arquivo dentro do bucket privado de anexos, a partir do endereço salvo. */
export function attachmentPath(fileUrl: string): string | null {
  const marker = '/attachments/';
  const i = fileUrl.indexOf(marker);
  if (i < 0) return null;
  return decodeURIComponent(fileUrl.slice(i + marker.length).split('?')[0]) || null;
}
