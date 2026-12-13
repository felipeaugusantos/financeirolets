/** Leituras da projeção de tesouraria, compartilhadas pelo relatório e pelo Dashboard executivo. Só leitura. */
import { supabase } from '@/integrations/supabase/client';
import { callRpc } from '@/lib/rpc';
import { movementValue, type CmvMove } from '@/lib/cmvRules';
import { addDays, type SettledRow, type TreasuryBill } from '@/lib/treasury';

export const TREASURY_WEEKS = 13;
const WEEKS = TREASURY_WEEKS;

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function loadTreasury(today: string) {
  const [balance, bills, settled, moves] = await Promise.all([
    callRpc<{ movimentacaoCalculada: number | string; saldoInicialTotal: number | string }>('dash_balance', { p_unit: null, p_front: null, p_today: today }),
    fetchAll<TreasuryBill>((a, b) => supabase.from('transactions').select('type, net_amount, due_date')
      .in('status', ['pendente', 'agendado']).eq('affects_cashflow', true).not('due_date', 'is', null)
      .lte('due_date', addDays(today, WEEKS * 7 - 1)).order('id').range(a, b)),
    // Transferências entre contas próprias não são entrada nem saída do grupo.
    fetchAll<SettledRow>((a, b) => supabase.from('transactions').select('type, net_amount, competence_date, payment_date')
      .in('status', ['pago', 'recebido']).eq('affects_cashflow', true).is('internal_transfer_group_id', null)
      .gte('payment_date', addDays(today, -90)).lt('payment_date', today).order('id').range(a, b)),
    fetchAll<CmvMove>((a, b) => supabase.from('factory_stock_movements').select('ingredient_id, movement_date, kind, quantity, unit_cost, batch_id')
      .order('id').range(a, b)),
  ]);
  if (balance.error || !balance.data) throw new Error(balance.error?.message ?? 'Saldo indisponível.');
  const none = new Map<string, number>();
  const from30 = addDays(today, -30);
  return {
    openingBalance: Number(balance.data.movimentacaoCalculada) + Number(balance.data.saldoInicialTotal),
    bills, settled,
    stockValue: moves.reduce((s, m) => s + movementValue(m, none), 0),
    consumption30d: moves.filter(m => m.kind === 'saida' && m.movement_date >= from30).reduce((s, m) => s - movementValue(m, none), 0),
  };
}

export type TreasuryData = Awaited<ReturnType<typeof loadTreasury>>;
