import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useBills, BillRow, BILLS_LIMIT, PAID_DEFAULT_DAYS } from '@/hooks/useBills';
import { useSupabaseCrud } from '@/hooks/useSupabaseCrud';
import { useTransactions, type TransactionInput } from '@/hooks/useTransactions';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import TransactionFormDialog from '@/components/transactions/TransactionFormDialog';
import BatchPayDialog from '@/components/accounts/BatchPayDialog';
import PayBillDialog from '@/components/accounts/PayBillDialog';
import BillsTable from '@/components/accounts/BillsTable';
import BillFilters, { BillFiltersState } from '@/components/accounts/BillFilters';
import { AlertTriangle, Banknote, Calendar, CalendarClock, CalendarDays, Plus, RefreshCw, Search, Wallet } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { todayLocalISO } from '@/lib/utils';
import { billHorizons, matchesBillSearch, sortBills, type BillSortKey, type BillView, type Bucket } from '@/lib/billRules';
import { openAttachment } from '@/lib/attachments';
import type { Tables } from '@/integrations/supabase/types';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const VIEWS: BillView[] = ['pendentes', 'pagas', 'canceladas'];
const SORT_KEYS: BillSortKey[] = ['vencimento', 'pagamento', 'descricao', 'parceiro', 'valor'];

function BillsTab({ tab }: { tab: 'pagar' | 'receber' }) {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filtros, busca, visão e ordenação ficam no endereço: sobrevivem a recarregar e podem ser compartilhados.
  const setParams = (changes: Record<string, string | null>) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value); else next.delete(key);
    }
    return next;
  }, { replace: true });

  const viewParam = searchParams.get('situacao') as BillView | null;
  const view: BillView = viewParam && VIEWS.includes(viewParam) ? viewParam : 'pendentes';
  const search = searchParams.get('busca') ?? '';
  const filters: BillFiltersState = {
    dateFrom: searchParams.get('de'),
    dateTo: searchParams.get('ate'),
    partnerId: searchParams.get('parceiro'),
    unitId: searchParams.get('unidade'),
    categoryId: searchParams.get('categoria'),
    accountId: searchParams.get('conta'),
  };
  const orderParam = searchParams.get('ordem') ?? '';
  const orderKey = orderParam.replace(/^-/, '') as BillSortKey;
  const sort = SORT_KEYS.includes(orderKey)
    ? { key: orderKey, desc: orderParam.startsWith('-') }
    : { key: (view === 'pagas' ? 'pagamento' : 'vencimento') as BillSortKey, desc: view !== 'pendentes' };

  const { data, attachments, reconciled, truncated, loading, fetchData, settle, cancel, reopen } = useBills(tab, view, filters);
  const { create: createTransaction, update: updateTransaction, generateRecurring } = useTransactions();
  const { data: accounts, create: createAccount } = useSupabaseCrud<Tables<'accounts'>>('accounts');

  const [payBill, setPayBill] = useState<BillRow | null>(null);
  const [editBill, setEditBill] = useState<BillRow | null>(null);
  const [confirm, setConfirm] = useState<{ action: 'cancel' | 'reopen'; bill: BillRow } | null>(null);
  const [newTxOpen, setNewTxOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchOpen, setBatchOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  const today = todayLocalISO();
  const horizons = useMemo(() => billHorizons(data, today), [data, today]);
  const visible = useMemo(
    () => sortBills(data.filter((b) => matchesBillSearch(b, search)), sort.key, sort.desc),
    [data, search, sort.key, sort.desc],
  );
  const visibleTotal = visible.reduce((s, b) => s + Number(b.net_amount || 0), 0);
  // A seleção vale só para o que está na tela: uma conta escondida pela busca não entra na baixa em lote.
  const selectedBills = visible.filter((b) => selected.has(b.id));
  const selectedTotal = selectedBills.reduce((s, b) => s + Number(b.net_amount || 0), 0);
  const allSelected = visible.length > 0 && selectedBills.length === visible.length;

  const toggleSelect = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const clearSelection = () => setSelected(new Set());

  const handleSort = (key: BillSortKey) => {
    const desc = sort.key === key ? !sort.desc : key === 'valor';
    setParams({ ordem: `${desc ? '-' : ''}${key}` });
  };

  const handleGenerate = async () => {
    setGenerating(true);
    await generateRecurring();
    setGenerating(false);
    fetchData();
  };

  const runConfirm = async () => {
    if (!confirm) return;
    const { action, bill } = confirm;
    setConfirm(null);
    if (action === 'cancel') await cancel(bill); else await reopen(bill);
  };

  const noun = tab === 'pagar' ? 'a pagar' : 'a receber';
  const paidWord = tab === 'pagar' ? 'Pagas' : 'Recebidas';
  const defaultType = tab === 'pagar' ? 'despesa' : 'receita';
  const hasFilters = !!search || Object.values(filters).some(Boolean);

  const cards: { label: string; bucket: Bucket; icon: typeof Wallet; tone: string }[] = [
    { label: 'Vencidas', bucket: horizons.vencidas, icon: AlertTriangle, tone: 'text-destructive' },
    { label: 'Vencem hoje', bucket: horizons.hoje, icon: Calendar, tone: 'text-warning-text' },
    { label: 'Próximos 7 dias', bucket: horizons.prox7, icon: CalendarDays, tone: 'text-card-foreground' },
    { label: 'Próximos 30 dias', bucket: horizons.prox30, icon: CalendarClock, tone: 'text-card-foreground' },
    { label: `Total ${noun}`, bucket: horizons.aberto, icon: Wallet, tone: tab === 'pagar' ? 'text-destructive' : 'text-success' },
  ];

  return (
    <div className="space-y-4">
      {/* Resumo por horizonte (só contas em aberto) */}
      {view === 'pendentes' && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {cards.map(({ label, bucket, icon: Icon, tone }) => (
            <Card key={label} className="shadow-card rounded-xl border-border last:col-span-2 md:last:col-span-1">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Icon className={`h-4 w-4 shrink-0 ${tone}`} />
                  <span className="text-xs text-muted-foreground">{label}</span>
                </div>
                <p className={`text-lg font-bold font-heading whitespace-nowrap ${bucket.count ? tone : 'text-card-foreground'}`}>{fmt(bucket.total)}</p>
                <p className="text-[11px] text-muted-foreground">{bucket.count} conta{bucket.count === 1 ? '' : 's'}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Visão: pendentes, pagas, canceladas */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div role="group" aria-label="Situação das contas" className="inline-flex rounded-xl bg-muted p-1">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => { clearSelection(); setParams({ situacao: v === 'pendentes' ? null : v, ordem: null }); }}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${view === v ? 'bg-card shadow-sm font-medium text-card-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {v === 'pendentes' ? 'Pendentes' : v === 'pagas' ? paidWord : 'Canceladas'}
            </button>
          ))}
        </div>
        <div className="flex gap-2 shrink-0">
          <Button mutation size="sm" variant="outline" className="gap-1.5" onClick={handleGenerate} disabled={generating}>
            <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            Gerar Recorrências
          </Button>
          <Button mutation size="sm" className="gap-1.5" onClick={() => setNewTxOpen(true)}>
            <Plus className="h-4 w-4" />
            Novo
          </Button>
        </div>
      </div>

      {/* Busca + filtros */}
      <div className="flex items-start gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar contas"
            placeholder={`Descrição, ${tab === 'pagar' ? 'fornecedor' : 'cliente'} ou valor`}
            value={search}
            onChange={(e) => setParams({ busca: e.target.value })}
            className="pl-10 bg-card border-border rounded-xl"
          />
        </div>
        <BillFilters
          filters={filters}
          dateLabel={view === 'pagas' ? (tab === 'pagar' ? 'Pagamento' : 'Recebimento') : 'Vencimento'}
          categoryType={defaultType}
          onChange={(f) => setParams({ de: f.dateFrom, ate: f.dateTo, parceiro: f.partnerId, unidade: f.unitId, categoria: f.categoryId, conta: f.accountId })}
        />
      </div>

      {!loading && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {visible.length} conta{visible.length === 1 ? '' : 's'} · {fmt(visibleTotal)}
          {view === 'pagas' && !filters.dateFrom && !filters.dateTo && ` · ${paidWord.toLowerCase()} nos últimos ${PAID_DEFAULT_DAYS} dias (use o filtro de período para ver mais)`}
        </p>
      )}

      {truncated && (
        <Alert className="border-warning/50 bg-warning/5">
          <AlertTriangle className="h-4 w-4 text-warning" />
          <AlertDescription className="text-xs text-warning-text">
            A lista mostra as primeiras {BILLS_LIMIT} contas. Use o filtro de período para ver as demais e somar corretamente.
          </AlertDescription>
        </Alert>
      )}

      {/* Seleção para baixa em lote */}
      {view === 'pendentes' && !readOnly && visible.length > 0 && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-muted/50 border border-border flex-wrap">
          <div className="flex items-center gap-3">
            <Checkbox
              checked={allSelected}
              onCheckedChange={() => setSelected(allSelected ? new Set() : new Set(visible.map((b) => b.id)))}
              id={`select-all-${tab}`}
            />
            <label htmlFor={`select-all-${tab}`} className="text-xs text-muted-foreground cursor-pointer">
              {selectedBills.length > 0 ? `${selectedBills.length} selecionada(s) · ${fmt(selectedTotal)}` : 'Selecionar tudo'}
            </label>
          </div>
          {selectedBills.length > 0 && (
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={clearSelection} className="text-xs h-7">Limpar</Button>
              <Button mutation size="sm" onClick={() => setBatchOpen(true)} className="gap-1 text-xs h-7">
                <Banknote className="h-3 w-3" />
                Baixar em lote
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : visible.length === 0 ? (
        <Card className="shadow-card rounded-2xl border-border">
          <CardContent className="py-16 text-center space-y-3">
            <p className="text-muted-foreground">
              {hasFilters
                ? 'Nenhuma conta com esses filtros.'
                : view === 'pendentes' ? `Nenhuma conta ${noun} pendente.`
                : view === 'pagas' ? `Nenhuma conta ${tab === 'pagar' ? 'paga' : 'recebida'} nos últimos ${PAID_DEFAULT_DAYS} dias.`
                : 'Nenhuma conta cancelada.'}
            </p>
            {hasFilters && (
              <Button size="sm" variant="outline" onClick={() => setParams({ busca: null, de: null, ate: null, parceiro: null, unidade: null, categoria: null, conta: null })}>
                Limpar busca e filtros
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <BillsTable
          bills={visible}
          tab={tab}
          view={view}
          today={today}
          readOnly={readOnly}
          sort={sort}
          onSort={handleSort}
          selected={selected}
          onToggle={toggleSelect}
          attachments={attachments}
          reconciled={reconciled}
          onPay={setPayBill}
          onEdit={setEditBill}
          onCancel={(bill) => setConfirm({ action: 'cancel', bill })}
          onReopen={(bill) => setConfirm({ action: 'reopen', bill })}
          onOpenAttachment={async (ref) => {
            if (!(await openAttachment(ref))) toast({ title: 'Não foi possível abrir o anexo', variant: 'destructive' });
          }}
        />
      )}

      <PayBillDialog
        bill={readOnly ? null : payBill}
        accounts={accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name }))}
        onAddAccount={async (d) => (await createAccount({ name: d.name, type: d.type || 'banco', active: true })) || null}
        onClose={() => setPayBill(null)}
        onConfirm={settle}
      />

      <BatchPayDialog
        open={!readOnly && batchOpen}
        onOpenChange={setBatchOpen}
        ids={selectedBills.map((b) => b.id)}
        total={selectedTotal}
        tab={tab}
        onDone={() => {
          clearSelection();
          fetchData();
        }}
      />

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.action === 'cancel' ? 'Cancelar esta conta?' : 'Reabrir esta conta?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm && (
                <>
                  <strong>{confirm.bill.description}</strong> ({fmt(Number(confirm.bill.net_amount))}){' '}
                  {confirm.action === 'cancel'
                    ? 'sai das pendentes e deixa de contar nos relatórios. Ela continua no histórico e pode ser reaberta em Canceladas.'
                    : confirm.bill.status === 'cancelado'
                      ? 'volta para as pendentes.'
                      : 'volta para as pendentes e a data de pagamento é apagada. O valor não muda.'}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className={confirm?.action === 'cancel' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : ''}
              onClick={runConfirm}
            >
              {confirm?.action === 'cancel' ? 'Cancelar conta' : 'Reabrir conta'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Nova conta ou edição da conta escolhida, no mesmo formulário de Lançamentos */}
      <TransactionFormDialog
        open={!readOnly && (newTxOpen || !!editBill)}
        onOpenChange={(open) => { if (!open) { setNewTxOpen(false); setEditBill(null); } }}
        onSave={async (input: TransactionInput) => {
          const ok = editBill ? await updateTransaction(editBill.id, input) : await createTransaction(input);
          if (ok) fetchData();
          return ok;
        }}
        initialData={editBill ? {
          id: editBill.id,
          type: editBill.type,
          description: editBill.description,
          amount: Number(editBill.amount),
          tax_amount: Number(editBill.tax_amount),
          competence_date: editBill.competence_date,
          due_date: editBill.due_date || undefined,
          payment_date: editBill.payment_date || undefined,
          status: editBill.status,
          payment_method: editBill.payment_method || undefined,
          category_id: editBill.category_id || undefined,
          account_id: editBill.account_id || undefined,
          partner_id: editBill.partner_id || undefined,
          unit_id: editBill.unit_id || undefined,
          front_id: editBill.front_id || undefined,
          notes: editBill.notes || undefined,
          affects_dre: editBill.affects_dre,
          affects_cashflow: editBill.affects_cashflow,
          is_reversal: editBill.is_reversal,
        } : { type: defaultType, status: 'pendente' }}
      />
    </div>
  );
}

export default function Accounts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'receber' ? 'receber' : 'pagar';
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-card-foreground">Contas a Pagar / Receber</h1>
        <p className="text-sm text-muted-foreground">Gerencie vencimentos e pagamentos</p>
      </div>

      {/* Trocar de aba zera busca, filtros e visão: eles valem para a aba em que foram escolhidos. */}
      <Tabs value={tab} onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })} className="w-full">
        <TabsList className="w-full grid grid-cols-2 rounded-xl bg-muted">
          <TabsTrigger value="pagar" className="rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            A Pagar
          </TabsTrigger>
          <TabsTrigger value="receber" className="rounded-lg data-[state=active]:bg-secondary data-[state=active]:text-secondary-foreground">
            A Receber
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pagar" className="mt-4">
          <BillsTab tab="pagar" />
        </TabsContent>
        <TabsContent value="receber" className="mt-4">
          <BillsTab tab="receber" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
