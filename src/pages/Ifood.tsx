import { useEffect, useMemo, useState } from 'react';
import { Bike } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentUserRoles } from '@/hooks/useUserRoles';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { IfoodSheetImport } from '@/components/ifood/IfoodSheetImport';
import { IfoodConciliationImport } from '@/components/ifood/IfoodConciliationImport';
import { weekPostingLines, payoutPostingPayload, closingStep, closingSummary, payoutAccounts, profitIndicators, weeklyStatement, cancelRate, weekStart, addDays, spDate, type BankLine, type IfoodOrderRow, type IfoodFinancial, type PayoutStatus, type PayoutCharge, type ClosingStep, type PayoutAccount } from '@/lib/ifoodProfit';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateLabel = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const payoutLabel: Record<PayoutStatus, { text: string; variant: 'default' | 'destructive' | 'secondary' | 'outline' }> = {
  conferido: { text: 'Conferido', variant: 'default' }, divergente: { text: 'Divergente', variant: 'destructive' },
  sem_credito: { text: 'Sem crédito', variant: 'destructive' }, a_receber: { text: 'A receber', variant: 'outline' },
};

const closingLabel: Record<ClosingStep, { text: string; hint: string; variant: 'default' | 'destructive' | 'secondary' | 'outline' }> = {
  importado: { text: 'Só importado', hint: 'sem efeito no financeiro', variant: 'outline' },
  lancado: { text: '1º OK · Lançado', hint: 'aguarda o crédito no extrato', variant: 'secondary' },
  conciliado: { text: '2º OK · Conciliado', hint: 'baixado pelo extrato', variant: 'default' },
  baixado_sem_extrato: { text: 'Recebido sem extrato', hint: 'falta vincular ao extrato', variant: 'destructive' },
  cancelado: { text: 'Lançamento cancelado', hint: 'não entra no resultado', variant: 'destructive' },
};

export default function Ifood() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const [month, setMonth] = useState(today.slice(0, 7));
  const [storeId, setStoreId] = useState('all');
  const [stores, setStores] = useState<{ id: string; name: string; unit_id: string | null; merchant_id: string | null }[]>([]);
  const [orders, setOrders] = useState<IfoodOrderRow[]>([]);
  const [bank, setBank] = useState<BankLine[]>([]);
  const [charges, setCharges] = useState<PayoutCharge[]>([]);
  const [accounts, setAccounts] = useState<PayoutAccount[] | null>(null);
  const [costs, setCosts] = useState({ rider: 0, product: 0 });
  const { user } = useAuth();
  const { roles } = useCurrentUserRoles();
  const { toast } = useToast();
  const canPost = roles.some(r => r === 'admin' || r === 'financeiro');
  const [postings, setPostings] = useState<{ store_id: string; week_start: string; status: string | null; bankLinked: boolean }[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; type: string }[]>([]);
  const [posting, setPosting] = useState<ReturnType<typeof weeklyStatement>[number] | null>(null);
  const [cat, setCat] = useState({ revenue: '', fees: '', promo: '' });
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => { supabase.from('categories').select('id,name,type').eq('active', true).order('name').then(({ data }) => setCategories(data ?? [])); }, []);
  const store = stores.find(s => s.id === storeId);
  const stepOf = (week: string) => closingStep(postings.find(p => p.store_id === storeId && p.week_start === week));

  const post = async () => {
    if (!posting || !store || !user) return;
    const lines = weekPostingLines(posting);
    if (!cat.revenue || lines.expenses.some(e => !cat[e.kind])) { toast({ title: 'Escolha as categorias', variant: 'destructive' }); return; }
    setBusy(true);
    const due = posting.payoutDate ?? posting.end;
    // Uma gravação só no banco: conta a receber, despesas e registro do lançamento entram juntos ou nada é gravado.
    const { error } = await supabase.rpc('post_ifood_payout_week', { p: payoutPostingPayload(store.id, posting, cat) as never });
    setBusy(false);
    if (error) {
      const missing = /post_ifood_payout_week|schema cache/i.test(error.message);
      toast({ title: 'Não foi possível lançar. Nada foi gravado.', description: missing ? 'A rotina de lançamento ainda não está no banco: rode scripts/producao/21-ifood-lancar-repasse.sql e recarregue a página.' : error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Repasse lançado no Contas a Receber', description: `Recebimento previsto ${money(lines.net)} em ${dateLabel(due)}` });
    setPosting(null); setReload((r) => r + 1);
  };

  useEffect(() => { supabase.from('accounts').select('id,name,type,active,default_unit_id').then(({ data }) => setAccounts(data ?? [])); }, []);
  useEffect(() => { supabase.from('ifood_stores').select('id,name,unit_id,merchant_id').eq('active', true).then(({ data }) => setStores(data ?? [])); }, []);

  const bankAccounts = useMemo(() => payoutAccounts(storeId === 'all' ? stores : stores.filter(s => s.id === storeId), accounts ?? []), [stores, storeId, accounts]);

  useEffect(() => {
    const start = `${month}-01`;
    const [y, m] = month.split('-').map(Number);
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    // Semanas inteiras (segunda a domingo) que tocam o mês: a semana da virada aparece completa nos dois meses.
    const from = weekStart(start), to = addDays(weekStart(end), 6);
    (async () => {
      const rows: IfoodOrderRow[] = [];
      for (let page = 0; ; page += 1000) {
        let q = supabase.from('ifood_orders').select('id,store_id,ordered_at,status,delivery_fee,ifood_order_financials(*)')
          .gte('ordered_at', `${from}T03:00:00Z`).lt('ordered_at', `${addDays(to, 1)}T03:00:00Z`).order('id').range(page, page + 999);
        if (storeId !== 'all') q = q.eq('store_id', storeId);
        const { data, error } = await q;
        if (error) { toast({ title: 'Não foi possível carregar os pedidos do iFood', description: error.message, variant: 'destructive' }); break; }
        rows.push(...(data ?? []).map((o) => ({ ...o, financial: (Array.isArray(o.ifood_order_financials) ? o.ifood_order_financials[0] ?? null : o.ifood_order_financials) as unknown as IfoodFinancial | null })));
        if ((data ?? []).length < 1000) break;
      }
      setOrders(rows);
      let sq = supabase.from('ifood_settlements').select('payment_date,period_start,raw').like('external_id', 'conciliacao:%').gte('period_start', from).lte('period_start', to);
      if (storeId !== 'all') sq = sq.eq('store_id', storeId);
      const { data: st } = await sq;
      setCharges((st ?? []).map((x) => ({ payoutDate: x.payment_date, periodStart: x.period_start, amount: Number((x.raw as { charges?: number } | null)?.charges) || 0 })).filter((c) => c.amount));
      // Fechamento: semana lançada (1º OK) e conta a receber baixada por uma linha do extrato (2º OK).
      const { data: ps } = await supabase.from('ifood_payout_postings').select('store_id,week_start,receivable_id').gte('week_start', from).lte('week_start', to);
      const recIds = (ps ?? []).map(p => p.receivable_id);
      const [{ data: recs }, { data: links }] = recIds.length ? await Promise.all([
        supabase.from('transactions').select('id,status').in('id', recIds),
        supabase.from('bank_statement_entries').select('transaction_id').in('transaction_id', recIds),
      ]) : [{ data: [] }, { data: [] }];
      const statusOf = new Map((recs ?? []).map(t => [t.id, t.status as string]));
      const linked = new Set((links ?? []).map(l => l.transaction_id));
      setPostings((ps ?? []).map(p => ({ store_id: p.store_id, week_start: p.week_start, status: statusOf.get(p.receivable_id) ?? null, bankLinked: linked.has(p.receivable_id) })));
      // Repasse cai até cerca de 30 dias depois da semana de vendas.
      // Só créditos das contas bancárias da unidade da loja: o repasse de uma loja não é conferido com o extrato de outra.
      const accIds = bankAccounts.map(a => a.id);
      const { data: b } = accIds.length ? await supabase.from('bank_statement_entries').select('id,posted_at,amount,memo').in('account_id', accIds).ilike('memo', '%ifood%').gte('posted_at', start).lte('posted_at', new Date(Date.UTC(y, m + 1, 10)).toISOString().slice(0, 10)) : { data: [] };
      setBank(b ?? []);
      const units = (storeId === 'all' ? stores : stores.filter(s => s.id === storeId)).map(s => s.unit_id).filter(Boolean) as string[];
      if (!units.length) { setCosts({ rider: 0, product: 0 }); return; }
      const { data: tx } = await supabase.from('transactions').select('amount,type,categories(name)').in('unit_id', units).eq('type', 'despesa').gte('competence_date', start).lte('competence_date', end);
      const sum = (re: RegExp) => ((tx ?? []) as unknown as { amount: number | string; categories: { name: string } | null }[]).filter((t) => re.test(t.categories?.name ?? '')).reduce((s, t) => s + Number(t.amount), 0);
      setCosts({ rider: sum(/motob|motoq|entrega/i), product: sum(/mat[eé]ria|embalag/i) });
    })();
  }, [month, storeId, stores, bankAccounts, reload, toast]);

  const monthOrders = useMemo(() => orders.filter(o => o.ordered_at && spDate(o.ordered_at).slice(0, 7) === month), [orders, month]);
  const monthCharges = useMemo(() => Math.round(charges.filter(c => c.periodStart?.slice(0, 7) === month).reduce((s, c) => s + c.amount, 0) * 100) / 100, [charges, month]);
  const paidAtStore = useMemo(() => monthOrders.filter(o => !/CANCEL/i.test(o.status ?? '')).reduce((s, o) => s + (Number(o.financial?.paid_at_store) || 0), 0), [monthOrders]);
  const ind = useMemo(() => profitIndicators(monthOrders, costs, monthCharges), [monthOrders, costs, monthCharges]);
  const weeks = useMemo(() => weeklyStatement(orders, bank, today, charges), [orders, bank, today, charges]);
  const closing = useMemo(() => closingSummary(weeks.map(w => closingStep(postings.find(p => p.store_id === storeId && p.week_start === w.start)))), [weeks, postings, storeId]);
  const cards = [
    { t: 'Faturamento', v: money(ind.gross) },
    { t: 'Descontos', v: money(ind.discountStore + ind.discountIfood), s: `Loja ${money(ind.discountStore)} · iFood ${money(ind.discountIfood)}` },
    { t: 'Custo motoqueiro', v: money(ind.rider), s: `Após taxas do cliente: ${money(ind.riderAfterFees)}` },
    { t: 'Custo produto', v: money(ind.product), s: 'Matéria-prima e embalagens' },
    { t: 'Repasse do iFood', v: money(ind.net), s: `Sobra ${money(ind.left)} (${ind.margin}%)` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold"><Bike className="h-6 w-6" /> iFood</h1>
        <p className="text-sm text-muted-foreground">Os números são só conferência. O financeiro só recebe um repasse semanal quando Admin ou Financeiro clica em Lançar.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input type="month" value={month} onChange={e => setMonth(e.target.value)} className="w-44" />
        <Select value={storeId} onValueChange={setStoreId}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Todas as lojas</SelectItem>{stores.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
        {canPost && store && <Button mutation variant="outline" size="sm" disabled={busy} onClick={async () => {
          setBusy(true);
          const [y, m] = month.split('-').map(Number);
          const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
          const { data, error } = await supabase.functions.invoke('ifood-financial-sync', { body: { storeId: store.id, from: `${month}-01`, to: to > today ? today : to } });
          setBusy(false);
          if (error || data?.error) toast({ title: 'Sincronização falhou', description: data?.error ?? 'O iFood não respondeu como esperado.', variant: 'destructive' });
          else { toast({ title: 'iFood sincronizado' }); setReload(r => r + 1); }
        }}>Sincronizar API</Button>}
        {canPost && store && <IfoodSheetImport storeId={store.id} storeName={store.name} onDone={() => setReload((r) => r + 1)} />}
        {canPost && <IfoodConciliationImport stores={stores} onDone={(sid, m) => { setStoreId(sid); setMonth(m); setReload((r) => r + 1); }} />}
        {canPost && !store && <span className="text-xs text-muted-foreground">{stores.length ? 'Escolha uma loja para sincronizar ou importar a planilha de pedidos' : 'Cadastre as lojas em Configurações › Lojas iFood'}</span>}
      </div>
      {ind.missingFinancial > 0 && <p className="text-sm text-muted-foreground">{ind.missingFinancial} pedido(s) ainda sem valores financeiros do iFood.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(c => <Card key={c.t} className="rounded-2xl"><CardHeader className="pb-1"><CardTitle className="text-sm text-muted-foreground">{c.t}</CardTitle></CardHeader>
          <CardContent><p className="text-xl font-bold">{c.v}</p>{c.s && <p className="text-xs text-muted-foreground">{c.s}</p>}</CardContent></Card>)}
      </div>
      {(monthCharges !== 0 || paidAtStore > 0) && <p className="text-xs text-muted-foreground">Anúncios, mensalidade e ajustes do iFood no mês: {money(monthCharges)} (já descontados do repasse) · Pago direto na loja: {money(paidAtStore)} (não passa pelo iFood).</p>}
      <p className="text-xs text-muted-foreground">Cancelamentos no mês: {cancelRate(monthOrders)}% · Custos de motoqueiro e produto vêm do financeiro da unidade e incluem vendas de balcão.</p>
      <section className="space-y-2">
        <h2 className="font-heading text-lg font-semibold">Repasses semanais</h2>
        <p className="text-xs text-muted-foreground">Fechamento em 2 OKs: <strong>1º OK</strong> é o Lançar desta tela (cria contas pendentes); <strong>2º OK</strong> é a baixa pelo extrato na Conciliação Bancária. Importar o relatório, sozinho, não muda o financeiro nem o DRE.</p>
        {store && weeks.length > 0 && <p data-testid="ifood-closing" className={`text-sm ${closing.closed ? 'font-medium text-primary-text' : 'text-muted-foreground'}`}>{closing.closed ? 'Período fechado: ' : 'Fechamento em andamento: '}{closing.posted} de {closing.weeks} semana(s) lançada(s) · {closing.reconciled} de {closing.weeks} conciliada(s) no banco.</p>}
        {accounts && stores.length > 0 && <p data-testid="ifood-bank-accounts" className={`text-xs ${bankAccounts.length ? 'text-muted-foreground' : 'font-medium text-destructive'}`}>{bankAccounts.length
          ? <>Repasse x extrato procura o crédito só {bankAccounts.length > 1 ? 'nas contas' : 'na conta'} <strong>{bankAccounts.map(a => a.name).join(', ')}</strong>{store ? ', da unidade desta loja' : ', das unidades das lojas'}.</>
          : <>Não há conta bancária ativa ligada à unidade {store ? 'desta loja' : 'das lojas'}: a comparação com o extrato fica indisponível. Defina a unidade da conta em Contas bancárias.</>}</p>}
        {weeks.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma semana com valores do iFood neste mês.</p> : <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Semana de vendas</TableHead><TableHead>Fechamento</TableHead><TableHead className="text-right">Pedidos</TableHead><TableHead className="text-right">Bruto</TableHead><TableHead className="text-right">Comissão</TableHead><TableHead className="text-right">Taxa pagamento</TableHead><TableHead className="text-right">Promoções loja</TableHead><TableHead className="text-right">Pago na loja</TableHead><TableHead className="text-right">Entrega, anúncios e ajustes</TableHead><TableHead className="text-right">Líquido previsto</TableHead><TableHead>Repasse x extrato</TableHead></TableRow></TableHeader>
          <TableBody>{weeks.map(w => <TableRow key={w.start}>
            <TableCell>{dateLabel(w.start)} a {dateLabel(w.end)}</TableCell>
            <TableCell>{storeId === 'all' ? <span className="text-xs text-muted-foreground">escolha a loja</span> : (() => { const step = stepOf(w.start), l = closingLabel[step]; return <div className="flex min-w-36 flex-col items-start gap-1">
              <Badge variant={l.variant} className="whitespace-nowrap">{l.text}</Badge>
              <span className="text-xs text-muted-foreground">{l.hint}</span>
              {step === 'importado' && canPost && <Button mutation size="sm" variant="outline" onClick={() => setPosting(w)}>Lançar</Button>}
            </div>; })()}</TableCell><TableCell className="text-right">{w.orders}</TableCell>
            <TableCell className="text-right">{money(w.gross)}</TableCell><TableCell className="text-right">{money(w.commission)}</TableCell><TableCell className="text-right">{money(w.paymentFee)}</TableCell><TableCell className="text-right">{money(w.promo)}</TableCell><TableCell className="text-right">{money(w.paidAtStore)}</TableCell><TableCell className="text-right">{money(w.other)}</TableCell>
            <TableCell className="text-right font-medium">{money(w.net)}</TableCell>
            <TableCell><span className="block text-xs text-muted-foreground">{w.payoutDate ? `repasse ${dateLabel(w.payoutDate)}` : 'sem data'}{w.received ? ` · banco ${money(w.received)}` : ''}</span>{bankAccounts.length ? <Badge variant={payoutLabel[w.status].variant}>{payoutLabel[w.status].text}</Badge> : <Badge variant="outline">Sem conta para conferir</Badge>}</TableCell>
          </TableRow>)}</TableBody></Table></div>}
      </section>
      <Dialog open={!!posting} onOpenChange={o => !o && setPosting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Lançar repasse no financeiro</DialogTitle></DialogHeader>
          {posting && (() => { const l = weekPostingLines(posting); const pick = (k: 'revenue' | 'fees' | 'promo', type: string, label: string, v: number) => <div><Label>{label} · {money(v)}</Label>
            <Select value={cat[k]} onValueChange={x => setCat({ ...cat, [k]: x })}><SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger><SelectContent>{categories.filter(c => c.type === type).map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>;
            return <div className="space-y-3 text-sm">
              <p>{store?.name} · vendas de {dateLabel(posting.start)} a {dateLabel(posting.end)}. Cria uma <strong>conta a receber</strong> pelo bruto e as despesas do iFood, todas pendentes. Quando o crédito de <strong>{money(l.net)}</strong> entrar no extrato, vincule-o à conta a receber: ela e as despesas recebem baixa juntas.{posting.paidAtStore > 0 && <> Os <strong>{money(posting.paidAtStore)}</strong> pagos direto na loja ficam fora deste lançamento, porque não vêm no repasse.</>}</p>
              {pick('revenue', 'receita', 'Receita bruta', l.revenue)}
              {l.expenses.map(e => <div key={e.kind}>{pick(e.kind, 'despesa', e.label, e.amount)}</div>)}
            </div>; })()}
          <DialogFooter><Button variant="outline" onClick={() => setPosting(null)}>Voltar</Button><Button mutation disabled={busy} onClick={() => void post()}>Lançar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
