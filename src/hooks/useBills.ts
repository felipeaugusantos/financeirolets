import { useState, useEffect, useCallback } from 'react';
import { todayLocalISO } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { callRpc } from '@/lib/rpc';
import { addDays, settlementAmounts, settlementNote, type BillView } from '@/lib/billRules';
import { uploadTransactionFiles, type AttachmentRef } from '@/lib/attachments';
import type { Database } from '@/integrations/supabase/types';

type Status = Database['public']['Enums']['transaction_status'];

export interface BillRow {
  id: string;
  type: 'receita' | 'despesa';
  description: string;
  amount: number;
  tax_amount: number;
  net_amount: number;
  competence_date: string;
  due_date: string | null;
  payment_date: string | null;
  status: 'pendente' | 'pago' | 'recebido' | 'cancelado' | 'agendado';
  payment_method: string | null;
  partner_id: string | null;
  account_id: string | null;
  category_id: string | null;
  unit_id: string | null;
  front_id: string | null;
  notes: string | null;
  installment_number: number | null;
  installment_total: number | null;
  is_recurring?: boolean;
  recurrence_parent_id?: string | null;
  affects_dre?: boolean;
  affects_cashflow?: boolean;
  is_reversal?: boolean;
  partner?: {
    name: string;
    pix_key: string | null;
    pix_key_type: string | null;
    bank_name: string | null;
    bank_agency: string | null;
    bank_account: string | null;
  } | null;
  account?: { name: string } | null;
  category?: { name: string } | null;
  unit?: { name: string } | null;
}

export interface BillFilters {
  dateFrom?: string | null;
  dateTo?: string | null;
  partnerId?: string | null;
  unitId?: string | null;
  categoryId?: string | null;
  accountId?: string | null;
}

export interface SettleInput {
  date: string;
  accountId?: string;
  method?: string;
  interest?: number;
  discount?: number;
  files?: File[];
}

const PAGE = 1000;
/** Teto de linhas carregadas por visão; acima disso a tela pede um filtro mais fechado. */
export const BILLS_LIMIT = 5000;
/** Sem período escolhido, as pagas mostram os últimos dias. */
export const PAID_DEFAULT_DAYS = 30;
const CHUNK = 150;

const chunks = <T,>(list: T[]) => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
};

export function useBills(tab: 'pagar' | 'receber', view: BillView = 'pendentes', filters?: BillFilters) {
  const [data, setData] = useState<BillRow[]>([]);
  const [attachments, setAttachments] = useState<Map<string, AttachmentRef[]>>(new Map());
  const [reconciled, setReconciled] = useState<Set<string>>(new Set());
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { user } = useAuth();

  const { dateFrom, dateTo, partnerId, unitId, categoryId, accountId } = filters ?? {};

  const load = useCallback(async (silent = false) => {
    // Depois de uma ação, a lista é atualizada sem voltar ao estado de carregamento.
    if (!silent) setLoading(true);
    const type = tab === 'pagar' ? 'despesa' : 'receita';
    const statuses: Status[] = view === 'pendentes' ? ['pendente', 'agendado'] : view === 'pagas' ? ['pago', 'recebido'] : ['cancelado'];
    const dateColumn = view === 'pagas' ? 'payment_date' : 'due_date';
    const from = dateFrom || (view === 'pagas' && !dateTo ? addDays(todayLocalISO(), -PAID_DEFAULT_DAYS) : null);

    const rows: BillRow[] = [];
    let failed: string | null = null;
    for (let offset = 0; offset < BILLS_LIMIT; offset += PAGE) {
      let query = supabase
        .from('transactions')
        .select(`
          *,
          partner:partners(name, pix_key, pix_key_type, bank_name, bank_agency, bank_account),
          account:accounts(name),
          category:categories(name),
          unit:units(name)
        `)
        .eq('type', type)
        .in('status', statuses);
      if (from) query = query.gte(dateColumn, from);
      if (dateTo) query = query.lte(dateColumn, dateTo);
      if (partnerId) query = query.eq('partner_id', partnerId);
      if (unitId) query = query.eq('unit_id', unitId);
      if (categoryId) query = query.eq('category_id', categoryId);
      if (accountId) query = query.eq('account_id', accountId);
      const { data: page, error } = await query
        .order(dateColumn, { ascending: view === 'pendentes', nullsFirst: false })
        .order('id', { ascending: true })
        .range(offset, offset + PAGE - 1);
      if (error) { failed = error.message; break; }
      rows.push(...((page ?? []) as unknown as BillRow[]));
      if ((page ?? []).length < PAGE) break;
    }

    if (failed) {
      toast({ title: 'Erro ao carregar contas', description: failed, variant: 'destructive' });
      setData([]);
      setAttachments(new Map());
      setReconciled(new Set());
      setTruncated(false);
      setLoading(false);
      return;
    }
    setData(rows);
    setTruncated(rows.length >= BILLS_LIMIT);
    setLoading(false);

    // Anexos de cada conta e, nas pagas, quais já estão ligadas a uma linha de extrato ou fatura.
    const ids = rows.map(r => r.id);
    const groups = chunks(ids);
    const [files, bank, card] = await Promise.all([
      Promise.all(groups.map(g => supabase.from('attachments').select('id, transaction_id, file_name, file_url').in('transaction_id', g))),
      view === 'pagas' ? Promise.all(groups.map(g => supabase.from('bank_statement_entries').select('transaction_id').in('transaction_id', g))) : Promise.resolve([]),
      view === 'pagas' ? Promise.all(groups.map(g => supabase.from('card_statement_entries').select('transaction_id').in('transaction_id', g))) : Promise.resolve([]),
    ]);
    const byTx = new Map<string, AttachmentRef[]>();
    for (const r of files) for (const a of (r.data ?? []) as AttachmentRef[]) {
      byTx.set(a.transaction_id, [...(byTx.get(a.transaction_id) ?? []), a]);
    }
    setAttachments(byTx);
    const linked = new Set<string>();
    for (const r of [...bank, ...card]) for (const e of (r.data ?? []) as { transaction_id: string | null }[]) {
      if (e.transaction_id) linked.add(e.transaction_id);
    }
    setReconciled(linked);
  }, [tab, view, toast, dateFrom, dateTo, partnerId, unitId, categoryId, accountId]);

  useEffect(() => { load(); }, [load]);
  const fetchData = useCallback(() => load(true), [load]);

  const denied = () => toast({
    title: 'Nada foi alterado',
    description: 'A conta não foi encontrada ou seu perfil não tem permissão para alterá-la.',
    variant: 'destructive',
  });

  /** Baixa a conta. Juros, multa e desconto ajustam o valor da própria conta. */
  const settle = async (bill: BillRow, input: SettleInput) => {
    const interest = input.interest || 0;
    const discount = input.discount || 0;
    const s = settlementAmounts({ amount: bill.amount, tax_amount: bill.tax_amount, interest, discount });
    if (s.error) {
      toast({ title: 'Confira os valores', description: s.error, variant: 'destructive' });
      return false;
    }
    const status = bill.type === 'despesa' ? 'pago' : 'recebido';
    const patch: Record<string, unknown> = { status, payment_date: input.date };
    if (input.accountId) patch.account_id = input.accountId;
    if (input.method) patch.payment_method = input.method;
    if (s.adjusted) {
      patch.amount = s.amount;
      patch.net_amount = s.net_amount;
      const note = settlementNote(Number(bill.amount), interest, discount, input.date);
      patch.notes = bill.notes ? `${bill.notes}\n${note}` : note;
    }

    // Com valor novo, o banco reajusta o rateio em R$ na mesma operação quando a função existe.
    let rpcMissing = !s.adjusted;
    if (s.adjusted) {
      const { error } = await callRpc('update_transaction_with_allocations', { p_id: bill.id, p_patch: patch });
      if (error?.code === 'PGRST202') rpcMissing = true;
      else if (error) {
        toast({ title: 'Erro na baixa', description: error.message, variant: 'destructive' });
        return false;
      }
    }
    if (rpcMissing) {
      const { data: updated, error } = await supabase.from('transactions').update(patch as never)
        .eq('id', bill.id).in('status', ['pendente', 'agendado']).select('id');
      if (error) {
        toast({ title: 'Erro na baixa', description: error.message, variant: 'destructive' });
        return false;
      }
      if (!updated?.length) { denied(); return false; }
      if (s.adjusted) {
        const { data: allocs } = await supabase.from('transaction_allocations')
          .select('id, amount').eq('transaction_id', bill.id).eq('allocation_type', 'valor');
        for (const a of allocs ?? []) {
          if (a.amount == null) continue;
          const { error: allocError } = await supabase.from('transaction_allocations')
            .update({ amount: Math.round(Number(a.amount) * s.factor * 100) / 100 }).eq('id', a.id);
          if (allocError) toast({ title: 'Rateio não reajustado', description: 'Abra a conta em Editar e confira o rateio em R$.', variant: 'destructive' });
        }
      }
    }

    let failedFiles = 0;
    if (input.files?.length && user) failedFiles = await uploadTransactionFiles(user.id, bill.id, input.files);
    toast(failedFiles > 0
      ? { title: `Conta marcada como ${status === 'pago' ? 'paga' : 'recebida'}`, description: `${failedFiles} comprovante(s) não foram enviados. Tente anexar de novo em Editar.`, variant: 'destructive' }
      : { title: `Conta marcada como ${status === 'pago' ? 'paga' : 'recebida'}` });
    await fetchData();
    return true;
  };

  /** Cancela uma conta em aberto (não exclui: a conta continua no histórico). */
  const cancel = async (bill: BillRow) => {
    const { data: updated, error } = await supabase.from('transactions').update({ status: 'cancelado' })
      .eq('id', bill.id).in('status', ['pendente', 'agendado']).select('id');
    if (error) { toast({ title: 'Erro ao cancelar', description: error.message, variant: 'destructive' }); return false; }
    if (!updated?.length) { denied(); return false; }
    toast({ title: 'Conta cancelada' });
    await fetchData();
    return true;
  };

  /** Desfaz a baixa ou o cancelamento: a conta volta a ficar em aberto. Contas conciliadas ficam de fora. */
  const reopen = async (bill: BillRow) => {
    if (bill.status === 'pago' || bill.status === 'recebido') {
      // Repasse iFood: a conciliação baixa o recebível e as taxas juntos, então nenhum deles reabre por aqui.
      const [bank, card, payout] = await Promise.all([
        supabase.from('bank_statement_entries').select('id').eq('transaction_id', bill.id).limit(1),
        supabase.from('card_statement_entries').select('id').eq('transaction_id', bill.id).limit(1),
        supabase.from('ifood_payout_postings').select('id').or(`receivable_id.eq.${bill.id},expense_ids.cs.{${bill.id}}`).limit(1),
      ]);
      const failed = bank.error ?? card.error ?? payout.error;
      if (failed) {
        toast({ title: 'Erro ao reabrir', description: failed.message, variant: 'destructive' });
        return false;
      }
      if (payout.data?.length) {
        toast({ title: 'Conta de repasse iFood', description: 'Ela é baixada junto com o repasse. Desfaça o vínculo na Conciliação para reabrir.', variant: 'destructive' });
        return false;
      }
      if (bank.data?.length || card.data?.length) {
        toast({ title: 'Conta conciliada', description: 'Ela está ligada a uma linha do extrato ou da fatura. Desfaça o vínculo na Conciliação antes de reabrir.', variant: 'destructive' });
        return false;
      }
    }
    const { data: updated, error } = await supabase.from('transactions').update({ status: 'pendente', payment_date: null })
      .eq('id', bill.id).eq('status', bill.status as Status).select('id');
    if (error) { toast({ title: 'Erro ao reabrir', description: error.message, variant: 'destructive' }); return false; }
    if (!updated?.length) { denied(); return false; }
    toast({ title: 'Conta reaberta', description: 'Ela voltou para as pendentes.' });
    await fetchData();
    return true;
  };

  return { data, attachments, reconciled, truncated, loading, fetchData, settle, cancel, reopen };
}
