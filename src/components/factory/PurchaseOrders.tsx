import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardCopy, Plus, Send, Trash2, XCircle } from 'lucide-react';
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
import SelectWithAdd from '@/components/ui/select-with-add';
import { PurchaseSuggestions } from '@/components/factory/PurchaseSuggestions';
import type { PurchaseInput, PurchaseSuggestion } from '@/lib/stockRules';
import { addableIngredients, blankItem, deliveryDelayDays, emptyIngredientForm, newIngredientInput, type IngredientForm, isOpen, itemTotal, itemsFromSuggestions, orderTotal, quantityFor, type PoItem } from '@/lib/purchaseOrderRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const fmtDate = (d: string | null) => (d ? d.split('-').reverse().join('/') : '—');
const statusLabel: Record<string, string> = { rascunho: 'Rascunho', enviada: 'Enviada', recebida: 'Recebida', cancelada: 'Cancelada' };
type Order = { id: string; number: string; status: string; partner_id: string | null; expected_date: string | null; notes: string | null; total: number; nfe_access_key: string | null; created_at: string; purchase_order_items: PoItem[] };

/** Sugestão de compras + ordens de compra. A OC não lança no financeiro; o recebimento acontece na Importação de Notas. */
export function PurchaseOrders({ ingredients: loaded, onIngredientsChanged }: { ingredients: PurchaseInput[]; onIngredientsChanged?: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [draft, setDraft] = useState<{ partner_id: string; expected_date: string; notes: string; items: PoItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<Order | null>(null);
  const [search, setSearch] = useState('');
  const [created, setCreated] = useState<PurchaseInput[]>([]);
  const [newIng, setNewIng] = useState<IngredientForm | null>(null);
  /** Insumos da tela + os cadastrados aqui, até a lista principal recarregar. */
  const ingredients = useMemo(() => { const ids = new Set(loaded.map(i => i.id)); return [...loaded, ...created.filter(i => !ids.has(i.id))].sort((a, b) => a.name.localeCompare(b.name)); }, [loaded, created]);
  const today = new Date().toLocaleDateString('en-CA');
  const byId = useMemo(() => new Map(ingredients.map(i => [i.id, i])), [ingredients]);
  const partnerName = (id: string | null) => partners.find(p => p.id === id)?.name ?? '—';

  const load = useCallback(async () => {
    const [{ data: o }, { data: p }] = await Promise.all([
      supabase.from('purchase_orders').select('id,number,status,partner_id,expected_date,notes,total,nfe_access_key,created_at,purchase_order_items(ingredient_id,packages,quantity,package_cost)').order('created_at', { ascending: false }).limit(200),
      supabase.from('partners').select('id,name').eq('active', true).in('type', ['fornecedor', 'ambos']).order('name'),
    ]);
    setOrders((o ?? []) as Order[]); setPartners(p ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openDraft = (list: PurchaseSuggestion[]) => { setSearch(''); setNewIng(null); setDraft({ partner_id: '', expected_date: '', notes: '', items: itemsFromSuggestions(list) }); };
  const addItem = (ing: PurchaseInput) => { setSearch(''); setDraft(d => d && { ...d, items: [...d.items, blankItem(ing)] }); };
  const removeItem = (idx: number) => setDraft(d => d && { ...d, items: d.items.filter((_, i) => i !== idx) });
  const saveIngredient = async () => {
    if (!newIng) return;
    const checked = newIngredientInput(newIng, ingredients);
    if ('error' in checked) { toast({ title: checked.error, variant: 'destructive' }); return; }
    setBusy(true);
    const { data, error } = await supabase.from('factory_ingredients').insert(checked.row).select('id,name,unit,package_size,package_cost,min_stock').single();
    setBusy(false);
    if (error) { toast({ title: 'Não foi possível cadastrar o insumo', description: error.message, variant: 'destructive' }); return; }
    setCreated(c => [...c, data as PurchaseInput]); addItem(data as PurchaseInput); setNewIng(null); onIngredientsChanged?.();
    toast({ title: `${data.name} cadastrado e incluído na ordem` });
  };
  const addable = draft ? addableIngredients(ingredients, draft.items, search) : [];
  const setItem = (idx: number, patch: Partial<PoItem>) => setDraft(d => d && { ...d, items: d.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) });

  const save = async () => {
    if (!draft || !user) return;
    if (!draft.partner_id) { toast({ title: 'Escolha o fornecedor', variant: 'destructive' }); return; }
    const items = draft.items.filter(i => Number(i.packages) > 0);
    if (!items.length) { toast({ title: 'Inclua ao menos um item', variant: 'destructive' }); return; }
    setBusy(true);
    const { data: po, error } = await supabase.from('purchase_orders').insert({ partner_id: draft.partner_id, expected_date: draft.expected_date || null, notes: draft.notes || null, total: orderTotal(items), created_by: user.id }).select('id,number').single();
    if (!error) {
      const { error: e2 } = await supabase.from('purchase_order_items').insert(items.map(i => ({ ...i, order_id: po.id })));
      if (e2) toast({ title: 'Itens não salvos', description: e2.message, variant: 'destructive' });
      else toast({ title: `${po.number} criada`, description: 'Ordem em rascunho. Não gera conta a pagar.' });
    } else toast({ title: 'Não foi possível criar a ordem', description: error.message, variant: 'destructive' });
    setBusy(false); setDraft(null); void load();
  };

  const setStatus = async (o: Order, status: 'enviada' | 'cancelada') => {
    const { error } = await supabase.from('purchase_orders').update({ status }).eq('id', o.id);
    toast(error ? { title: 'Erro', description: error.message, variant: 'destructive' } : { title: `${o.number}: ${statusLabel[status]}` });
    void load();
  };

  const copy = async (o: Order) => {
    const lines = o.purchase_order_items.map(i => { const ing = byId.get(i.ingredient_id); return `• ${ing?.name ?? 'Insumo'}: ${num(i.packages)} emb. (${num(i.quantity)} ${ing?.unit ?? ''})`; });
    const text = [`Pedido de compra ${o.number} — Let's Cookies`, `Fornecedor: ${partnerName(o.partner_id)}`, o.expected_date ? `Entrega: ${fmtDate(o.expected_date)}` : '', ...lines, `Total estimado: ${money(Number(o.total))}`, o.notes ?? ''].filter(Boolean).join('\n');
    await navigator.clipboard.writeText(text); toast({ title: 'Pedido copiado' });
  };

  const addPartner = async (d: Record<string, string>) => {
    const { data, error } = await supabase.from('partners').insert({ name: d.name, document: d.document || null, type: 'fornecedor' }).select('id,name').single();
    if (error) { toast({ title: 'Erro', description: error.message, variant: 'destructive' }); return null; }
    setPartners(p => [...p, data].sort((a, b) => a.name.localeCompare(b.name))); return data.id;
  };

  return <div className="space-y-4">
    <PurchaseSuggestions ingredients={ingredients} onGenerate={openDraft} />
    <Card className="rounded-2xl">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">Ordens de compra</CardTitle>
          <Button mutation size="sm" onClick={() => openDraft([])}><Plus className="mr-1 h-4 w-4" />Nova ordem de compra</Button></div>
        <p className="text-xs text-muted-foreground">Ao chegar a mercadoria, importe o XML da nota em Gestão › Importação de Notas e escolha a ordem: o estoque recebe as entradas e as parcelas vão para Contas a Pagar.</p></CardHeader>
      <CardContent>
        {!orders.length ? <p className="text-sm text-muted-foreground">Nenhuma ordem de compra ainda.</p> :
        <Table><TableHeader><TableRow><TableHead>Ordem</TableHead><TableHead>Fornecedor</TableHead><TableHead>Entrega</TableHead><TableHead className="text-right">Itens</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{orders.map(o => <TableRow key={o.id}>
            <TableCell className="font-medium"><button type="button" className="text-primary-text underline-offset-2 hover:underline" onClick={() => setView(o)} aria-label={`Ver itens da ${o.number}`}>{o.number}</button></TableCell>
            <TableCell>{partnerName(o.partner_id)}</TableCell>
            <TableCell>{fmtDate(o.expected_date)}{deliveryDelayDays(o.status, o.expected_date, today) > 0 && <Badge variant="destructive" className="ml-2 whitespace-nowrap"><AlertTriangle className="mr-1 h-3 w-3" />Atrasada há {deliveryDelayDays(o.status, o.expected_date, today)} dia(s)</Badge>}</TableCell>
            <TableCell className="text-right">{o.purchase_order_items.length}</TableCell>
            <TableCell className="text-right">{money(Number(o.total))}</TableCell>
            <TableCell><Badge variant={o.status === 'cancelada' ? 'destructive' : o.status === 'recebida' ? 'default' : 'secondary'}>{statusLabel[o.status] ?? o.status}</Badge></TableCell>
            <TableCell className="whitespace-nowrap text-right">
              <Button size="sm" variant="ghost" onClick={() => void copy(o)} aria-label="Copiar pedido"><ClipboardCopy className="h-4 w-4" /></Button>
              {o.status === 'rascunho' && <Button mutation size="sm" variant="ghost" onClick={() => void setStatus(o, 'enviada')}><Send className="mr-1 h-4 w-4" />Enviada</Button>}
              {isOpen(o.status) && <Button mutation size="sm" variant="ghost" className="text-destructive" onClick={() => void setStatus(o, 'cancelada')}><XCircle className="mr-1 h-4 w-4" />Cancelar</Button>}
            </TableCell>
          </TableRow>)}</TableBody></Table>}
      </CardContent>
    </Card>

    <Dialog open={!!draft} onOpenChange={o => !o && setDraft(null)}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Nova ordem de compra</DialogTitle></DialogHeader>
        {draft && <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Fornecedor</Label>
              <SelectWithAdd value={draft.partner_id} onValueChange={v => setDraft({ ...draft, partner_id: v })} options={partners} placeholder="Escolha o fornecedor" addLabel="+ Adicionar" dialogTitle="Novo fornecedor" extraFields={[{ key: 'document', label: 'CNPJ/CPF' }]} onAdd={addPartner} /></div>
            <div className="space-y-1"><Label>Entrega prevista</Label><Input type="date" value={draft.expected_date} onChange={e => setDraft({ ...draft, expected_date: e.target.value })} /></div>
          </div>
          <Table><TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="w-24">Embalagens</TableHead><TableHead className="text-right">Quantidade</TableHead><TableHead className="w-32">R$/embalagem</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{!draft.items.length && <TableRow><TableCell colSpan={6} className="text-sm text-muted-foreground">Nenhum item ainda. Inclua os insumos abaixo.</TableCell></TableRow>}{draft.items.map((it, idx) => { const ing = byId.get(it.ingredient_id); return <TableRow key={it.ingredient_id}>
              <TableCell>{ing?.name}</TableCell>
              <TableCell><Input type="number" min={0} value={it.packages} onChange={e => { const p = Number(e.target.value); setItem(idx, { packages: p, quantity: quantityFor(p, ing?.package_size ?? 1) }); }} /></TableCell>
              <TableCell className="text-right">{num(it.quantity)} {ing?.unit}</TableCell>
              <TableCell><Input type="number" min={0} step="0.01" value={it.package_cost} onChange={e => setItem(idx, { package_cost: Number(e.target.value) })} /></TableCell>
              <TableCell className="text-right">{money(itemTotal(it))}</TableCell>
              <TableCell className="text-right"><Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeItem(idx)} aria-label={`Tirar ${ing?.name ?? 'item'}`}><Trash2 className="h-4 w-4" /></Button></TableCell>
            </TableRow>; })}</TableBody></Table>
          <div className="space-y-2 rounded-xl border p-3">
            <Label htmlFor="po-add-item">Incluir insumo</Label>
            {!ingredients.length ? <p className="text-sm text-muted-foreground">Nenhum insumo cadastrado ainda. Cadastre o primeiro aqui mesmo.</p> : <>
              <Input id="po-add-item" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar insumo pelo nome" />
              <div className="flex flex-wrap gap-2">
                {addable.slice(0, 12).map(i => <Button key={i.id} type="button" size="sm" variant="outline" onClick={() => addItem(i)}><Plus className="mr-1 h-3 w-3" />{i.name}</Button>)}
                {!addable.length && <p className="text-sm text-muted-foreground">{search ? 'Nenhum insumo com esse nome.' : 'Todos os insumos já estão na ordem.'}</p>}
                {addable.length > 12 && <p className="self-center text-xs text-muted-foreground">+{addable.length - 12} insumo(s): use a busca.</p>}
              </div></>}
            {!newIng ? <Button mutation type="button" size="sm" variant="ghost" onClick={() => setNewIng(emptyIngredientForm(addable.length ? '' : search.trim()))}><Plus className="mr-1 h-4 w-4" />Cadastrar novo insumo</Button> :
            <div className="space-y-2 rounded-lg bg-muted/50 p-3">
              <p className="text-sm font-medium">Novo insumo</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2"><Label htmlFor="po-new-name">Nome</Label><Input id="po-new-name" autoFocus value={newIng.name} onChange={e => setNewIng({ ...newIng, name: e.target.value })} placeholder="Farinha de trigo" /></div>
                <div className="space-y-1"><Label>Medida</Label><Select value={newIng.unit} onValueChange={unit => setNewIng({ ...newIng, unit })}><SelectTrigger aria-label="Medida"><SelectValue /></SelectTrigger><SelectContent>{['g', 'ml', 'un'].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Tipo</Label><Select value={newIng.kind} onValueChange={kind => setNewIng({ ...newIng, kind })}><SelectTrigger aria-label="Tipo"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ingrediente">Ingrediente</SelectItem><SelectItem value="embalagem">Embalagem</SelectItem></SelectContent></Select></div>
                <div className="space-y-1"><Label htmlFor="po-new-size">Tamanho da embalagem ({newIng.unit})</Label><Input id="po-new-size" inputMode="decimal" value={newIng.package_size} onChange={e => setNewIng({ ...newIng, package_size: e.target.value })} /></div>
                <div className="space-y-1"><Label htmlFor="po-new-cost">Preço da embalagem (R$)</Label><Input id="po-new-cost" inputMode="decimal" value={newIng.package_cost} onChange={e => setNewIng({ ...newIng, package_cost: e.target.value })} placeholder="0,00" /></div>
              </div>
              <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setNewIng(null)}>Cancelar</Button><Button mutation type="button" size="sm" disabled={busy} onClick={() => void saveIngredient()}>Cadastrar e incluir</Button></div>
            </div>}
          </div>
          <div className="space-y-1"><Label>Observações</Label><Input value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} placeholder="Condições combinadas com o fornecedor" /></div>
          <p className="text-right font-semibold">Total: {money(orderTotal(draft.items))}</p>
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setDraft(null)}>Voltar</Button><Button mutation disabled={busy} onClick={() => void save()}>{busy ? 'Salvando...' : 'Criar ordem'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={!!view} onOpenChange={o => !o && setView(null)}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Ordem {view?.number}</DialogTitle></DialogHeader>
        {view && <div className="space-y-3">
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">Fornecedor</p><p className="font-medium">{partnerName(view.partner_id)}</p></div>
            <div><p className="text-xs text-muted-foreground">Entrega prevista</p><p className="font-medium">{fmtDate(view.expected_date)}{deliveryDelayDays(view.status, view.expected_date, today) > 0 && <span className="text-destructive"> · atrasada há {deliveryDelayDays(view.status, view.expected_date, today)} dia(s)</span>}</p></div>
            <div><p className="text-xs text-muted-foreground">Situação</p><Badge variant={view.status === 'cancelada' ? 'destructive' : view.status === 'recebida' ? 'default' : 'secondary'}>{statusLabel[view.status] ?? view.status}</Badge></div>
          </div>
          <Table><TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="text-right">Embalagens</TableHead><TableHead className="text-right">Quantidade</TableHead><TableHead className="text-right">R$/embalagem</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>{!view.purchase_order_items.length && <TableRow><TableCell colSpan={5} className="text-sm text-muted-foreground">Esta ordem não tem itens.</TableCell></TableRow>}{view.purchase_order_items.map(it => { const ing = byId.get(it.ingredient_id); return <TableRow key={it.ingredient_id}>
              <TableCell className="font-medium">{ing?.name ?? 'Insumo inativo'}</TableCell>
              <TableCell className="text-right">{num(Number(it.packages))}</TableCell>
              <TableCell className="text-right">{num(Number(it.quantity))} {ing?.unit}</TableCell>
              <TableCell className="text-right">{money(Number(it.package_cost))}</TableCell>
              <TableCell className="text-right">{money(itemTotal(it))}</TableCell>
            </TableRow>; })}</TableBody></Table>
          {view.notes && <div className="text-sm"><p className="text-xs text-muted-foreground">Observações</p><p>{view.notes}</p></div>}
          {view.nfe_access_key && <p className="break-all text-xs text-muted-foreground">Recebida pela nota de chave {view.nfe_access_key}</p>}
          <p className="text-right font-semibold">Total: {money(Number(view.total))}</p>
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setView(null)}>Fechar</Button>{view && <Button variant="outline" onClick={() => void copy(view)}><ClipboardCopy className="mr-1 h-4 w-4" />Copiar pedido</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
