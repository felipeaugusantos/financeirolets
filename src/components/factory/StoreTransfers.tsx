import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Truck, PackageCheck, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { canMoveTo, defaultDispatch, defaultReceipt, totalQty, transferDivergences, transferPricing, TRANSFER_MARKUP_PCT, type TransferItem } from '@/lib/transferRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const fmtDate = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
const statusLabel: Record<string, string> = { solicitada: 'Solicitada', despachada: 'Despachada', recebida: 'Recebida', cancelada: 'Cancelada' };
type Item = TransferItem & { id: string };
type Transfer = { id: string; number: string; unit_id: string; status: string; requested_date: string; dispatched_at: string | null; received_at: string | null; notes: string | null; store_transfer_items: Item[] };
type Step = { transfer: Transfer; mode: 'despachar' | 'receber'; qty: Record<string, number> };

/** Pedido da loja → despacho da fábrica → recebimento na loja. Operacional: não lança no financeiro nem no DRE. */
export function StoreTransfers({ unitCosts }: { unitCosts?: Map<string, number> } = {}) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const markupParam = Number(params.get('margem'));
  const markup = params.get('margem') !== null && Number.isFinite(markupParam) && markupParam >= 0 ? markupParam : TRANSFER_MARKUP_PCT;
  const setMarkup = (v: string) => setParams(prev => { const n = new URLSearchParams(prev); if (v === '' || Number(v) === TRANSFER_MARKUP_PCT) n.delete('margem'); else n.set('margem', v); return n; }, { replace: true });
  const { toast } = useToast();
  const [rows, setRows] = useState<Transfer[]>([]);
  const [units, setUnits] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<{ id: string; name: string; code: string | null }[]>([]);
  const [draft, setDraft] = useState<{ unit_id: string; requested_date: string; notes: string; items: { product_id: string; qty: number }[] } | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const productName = useMemo(() => { const m = new Map(products.map(p => [p.id, p.name])); return (id: string) => m.get(id) ?? 'Produto'; }, [products]);
  const unitName = (id: string) => units.find(u => u.id === id)?.name ?? '—';

  const load = useCallback(async () => {
    const [{ data: t }, { data: u }, { data: p }] = await Promise.all([
      supabase.from('store_transfers').select('id,number,unit_id,status,requested_date,dispatched_at,received_at,notes,store_transfer_items(id,product_id,requested_qty,dispatched_qty,received_qty)').order('created_at', { ascending: false }).limit(200),
      supabase.from('units').select('id,name').eq('active', true).order('name'),
      supabase.from('crm_products').select('id,name,code').eq('active', true).order('name'),
    ]);
    setRows((t ?? []) as Transfer[]); setUnits(u ?? []); setProducts(p ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!draft || !user) return;
    const items = draft.items.filter(i => i.product_id && i.qty > 0);
    if (!draft.unit_id) { toast({ title: 'Escolha a loja de destino', variant: 'destructive' }); return; }
    if (!items.length) { toast({ title: 'Inclua ao menos um produto', variant: 'destructive' }); return; }
    setBusy(true);
    const { data: tr, error } = await supabase.from('store_transfers').insert({ unit_id: draft.unit_id, requested_date: draft.requested_date, notes: draft.notes || null, created_by: user.id }).select('id,number').single();
    if (error) toast({ title: 'Não foi possível criar a transferência', description: error.message, variant: 'destructive' });
    else {
      const { error: e2 } = await supabase.from('store_transfer_items').insert(items.map(i => ({ transfer_id: tr.id, product_id: i.product_id, requested_qty: i.qty })));
      toast(e2 ? { title: 'Itens não salvos', description: e2.message, variant: 'destructive' } : { title: `${tr.number} solicitada` });
    }
    setBusy(false); setDraft(null); void load();
  };

  const openStep = (transfer: Transfer, mode: Step['mode']) => setStep({ transfer, mode, qty: Object.fromEntries(transfer.store_transfer_items.map(i => [i.id, mode === 'despachar' ? defaultDispatch(i) : defaultReceipt(i)])) });

  const confirmStep = async () => {
    if (!step) return;
    const { transfer, mode, qty } = step;
    const to = mode === 'despachar' ? 'despachada' : 'recebida';
    if (!canMoveTo(transfer.status, to)) return;
    setBusy(true);
    // One database call updates quantities, status and the stock movements together.
    const { error } = await supabase.rpc('advance_store_transfer', { p_transfer: transfer.id, p_step: mode, p_qty: qty });
    toast(error ? { title: 'Erro', description: error.message, variant: 'destructive' } : { title: `${transfer.number}: ${statusLabel[to]}` });
    setBusy(false); setStep(null); void load();
  };

  const cancel = async (t: Transfer) => {
    if (!canMoveTo(t.status, 'cancelada')) return;
    const { error } = await supabase.from('store_transfers').update({ status: 'cancelada' }).eq('id', t.id);
    toast(error ? { title: 'Erro', description: error.message, variant: 'destructive' } : { title: `${t.number} cancelada` });
    void load();
  };

  const today = new Date().toISOString().slice(0, 10);
  const pricing = useMemo(() => transferPricing(rows.map(r => ({ unit_id: r.unit_id, status: r.status, dispatched_at: r.dispatched_at, items: r.store_transfer_items })), unitCosts ?? new Map(), markup, today.slice(0, 7)), [rows, unitCosts, markup, today]);
  const open = rows.filter(r => r.status === 'solicitada').length;
  const inTransit = rows.filter(r => r.status === 'despachada').length;

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Aguardando despacho</p><p className="text-2xl font-semibold">{open}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Em trânsito</p><p className="text-2xl font-semibold">{inTransit}</p></CardContent></Card>
    </div>
    <Card className="rounded-2xl">
      <CardHeader className="flex-row flex-wrap items-end justify-between gap-2 pb-2">
        <div><CardTitle className="text-base">Preço de transferência — despachado neste mês</CardTitle>
          <p className="text-xs text-muted-foreground">Quanto a fábrica "vendeu" para cada loja: custo da ficha técnica mais a margem da fábrica. É só uma visão gerencial; não gera lançamentos nem altera o DRE.</p></div>
        <div><Label htmlFor="margem-fabrica" className="text-xs">Margem da fábrica (%)</Label><Input id="margem-fabrica" type="number" min={0} className="w-28" value={markup} onChange={e => setMarkup(e.target.value)} /></div>
      </CardHeader>
      <CardContent>
        {!pricing.rows.length ? <p className="text-sm text-muted-foreground">Nada despachado neste mês.</p> :
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Loja</TableHead><TableHead className="text-right">Unidades</TableHead><TableHead className="text-right">A custo</TableHead><TableHead className="text-right">Preço de transferência</TableHead><TableHead className="text-right">Margem da fábrica</TableHead></TableRow></TableHeader>
          <TableBody>{pricing.rows.map(r => <TableRow key={r.unit_id}><TableCell>{unitName(r.unit_id)}</TableCell><TableCell className="text-right">{num(r.quantidade)}</TableCell><TableCell className="text-right">{money(r.custo)}</TableCell><TableCell className="text-right">{money(r.valor)}</TableCell><TableCell className="text-right">{money(r.margem)}</TableCell></TableRow>)}
            <TableRow className="font-semibold"><TableCell>Total</TableCell><TableCell className="text-right">{num(pricing.total.quantidade)}</TableCell><TableCell className="text-right">{money(pricing.total.custo)}</TableCell><TableCell className="text-right">{money(pricing.total.valor)}</TableCell><TableCell className="text-right">{money(pricing.total.margem)}</TableCell></TableRow></TableBody></Table></div>}
        {pricing.total.semCusto > 0 && <p className="mt-2 text-xs text-warning-text">{num(pricing.total.semCusto)} unidade(s) de produtos sem ficha técnica ficaram sem valor.</p>}
      </CardContent>
    </Card>
    <Card className="rounded-2xl">
      <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
        <div><CardTitle className="text-base">Transferências para as lojas</CardTitle>
          <p className="text-xs text-muted-foreground">A loja pede, a fábrica despacha e a loja confirma o que chegou. Despachar baixa o estoque da Fábrica e receber dá entrada na loja. Não gera lançamentos nem altera o DRE.</p></div>
        <Button mutation size="sm" onClick={() => setDraft({ unit_id: '', requested_date: today, notes: '', items: [{ product_id: '', qty: 0 }] })}><Plus className="mr-1 h-4 w-4" />Nova transferência</Button>
      </CardHeader>
      <CardContent>
        {!rows.length ? <p className="text-sm text-muted-foreground">Nenhuma transferência ainda.</p> :
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Número</TableHead><TableHead>Loja</TableHead><TableHead>Pedido em</TableHead><TableHead className="text-right">Pedido</TableHead><TableHead className="text-right">Enviado</TableHead><TableHead className="text-right">Recebido</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{rows.map(t => { const it = t.store_transfer_items; const div = transferDivergences(it); return <TableRow key={t.id}>
            <TableCell className="font-medium">{t.number}</TableCell>
            <TableCell>{unitName(t.unit_id)}</TableCell>
            <TableCell>{fmtDate(t.requested_date)}</TableCell>
            <TableCell className="text-right">{num(totalQty(it, 'requested_qty'))}</TableCell>
            <TableCell className="text-right">{t.dispatched_at ? num(totalQty(it, 'dispatched_qty')) : '—'}</TableCell>
            <TableCell className="text-right">{t.received_at ? num(totalQty(it, 'received_qty')) : '—'}</TableCell>
            <TableCell><div className="flex flex-wrap gap-1"><Badge variant={t.status === 'cancelada' ? 'destructive' : t.status === 'recebida' ? 'default' : 'secondary'}>{statusLabel[t.status] ?? t.status}</Badge>
              {div.length > 0 && <Badge variant="outline" className="border-warning text-warning-text" title={div.map(d => `${productName(d.product_id)} (${d.kind}): ${d.diff > 0 ? '+' : ''}${num(d.diff)}`).join('\n')}>Divergência</Badge>}</div></TableCell>
            <TableCell className="whitespace-nowrap text-right">
              {t.status === 'solicitada' && <Button mutation size="sm" variant="ghost" onClick={() => openStep(t, 'despachar')}><Truck className="mr-1 h-4 w-4" />Despachar</Button>}
              {t.status === 'despachada' && <Button mutation size="sm" variant="ghost" onClick={() => openStep(t, 'receber')}><PackageCheck className="mr-1 h-4 w-4" />Receber</Button>}
              {t.status === 'solicitada' && <Button mutation size="sm" variant="ghost" className="text-destructive" onClick={() => void cancel(t)}><XCircle className="mr-1 h-4 w-4" />Cancelar</Button>}
            </TableCell>
          </TableRow>; })}</TableBody></Table></div>}
      </CardContent>
    </Card>

    <Dialog open={!!draft} onOpenChange={o => !o && setDraft(null)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Nova transferência</DialogTitle></DialogHeader>
        {draft && <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Loja de destino</Label>
              <Select value={draft.unit_id} onValueChange={v => setDraft({ ...draft, unit_id: v })}><SelectTrigger><SelectValue placeholder="Escolha a loja" /></SelectTrigger>
                <SelectContent>{units.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label>Data do pedido</Label><Input type="date" value={draft.requested_date} onChange={e => setDraft({ ...draft, requested_date: e.target.value })} /></div>
          </div>
          {draft.items.map((it, idx) => <div key={idx} className="flex items-end gap-2">
            <div className="flex-1 space-y-1"><Label>Produto</Label>
              <Select value={it.product_id} onValueChange={v => setDraft({ ...draft, items: draft.items.map((x, i) => i === idx ? { ...x, product_id: v } : x) })}><SelectTrigger><SelectValue placeholder="Escolha o produto" /></SelectTrigger>
                <SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ''}{p.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="w-24 space-y-1"><Label>Qtd.</Label><Input type="number" min={0} value={it.qty || ''} onChange={e => setDraft({ ...draft, items: draft.items.map((x, i) => i === idx ? { ...x, qty: Number(e.target.value) } : x) })} /></div>
            <Button variant="ghost" size="icon" aria-label="Remover produto" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) })}><Trash2 className="h-4 w-4" /></Button>
          </div>)}
          <Button variant="outline" size="sm" onClick={() => setDraft({ ...draft, items: [...draft.items, { product_id: '', qty: 0 }] })}><Plus className="mr-1 h-4 w-4" />Adicionar produto</Button>
          <div className="space-y-1"><Label>Observações</Label><Input value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></div>
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setDraft(null)}>Voltar</Button><Button mutation disabled={busy} onClick={() => void save()}>{busy ? 'Salvando...' : 'Solicitar'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={!!step} onOpenChange={o => !o && setStep(null)}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{step?.mode === 'despachar' ? `Despachar ${step.transfer.number}` : `Receber ${step?.transfer.number}`}</DialogTitle></DialogHeader>
        {step && <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{step.mode === 'despachar' ? 'Informe quanto está saindo da fábrica.' : 'Informe quanto chegou na loja.'}</p>
          {step.transfer.store_transfer_items.map(i => <div key={i.id} className="flex items-center gap-2">
            <span className="flex-1 text-sm">{productName(i.product_id)} <span className="text-muted-foreground">({step.mode === 'despachar' ? `pedido ${num(i.requested_qty)}` : `enviado ${num(defaultDispatch(i))}`})</span></span>
            <Input className="w-24" type="number" min={0} aria-label={`Quantidade de ${productName(i.product_id)}`} value={step.qty[i.id] ?? 0} onChange={e => setStep({ ...step, qty: { ...step.qty, [i.id]: Number(e.target.value) } })} />
          </div>)}
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setStep(null)}>Voltar</Button><Button mutation disabled={busy} onClick={() => void confirmStep()}>{busy ? 'Salvando...' : step?.mode === 'despachar' ? 'Confirmar envio' : 'Confirmar recebimento'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
