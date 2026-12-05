import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { balanceKey, productBalances, type ProductMovement } from '@/lib/transferRules';

const FACTORY = 'fabrica';
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
type Mov = ProductMovement & { id: string; movement_date: string; notes: string | null };

/** Estoque de produtos prontos por local (Fábrica + lojas). Livro de movimentos, sem exclusões; não toca o financeiro. */
export function ProductStock() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [movs, setMovs] = useState<Mov[]>([]);
  const [units, setUnits] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<{ id: string; name: string; code: string | null }[]>([]);
  const [draft, setDraft] = useState<{ product_id: string; location: string; kind: 'entrada' | 'saida' | 'ajuste'; quantity: string; notes: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [{ data: m }, { data: u }, { data: p }] = await Promise.all([
      supabase.from('product_stock_movements').select('id,product_id,unit_id,kind,quantity,movement_date,notes').order('created_at', { ascending: false }).limit(5000),
      supabase.from('units').select('id,name').eq('active', true).order('name'),
      supabase.from('crm_products').select('id,name,code').eq('active', true).order('name'),
    ]);
    setMovs((m ?? []) as Mov[]); setUnits(u ?? []); setProducts(p ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const balances = useMemo(() => productBalances(movs), [movs]);
  const locations = [{ id: null as string | null, name: 'Fábrica' }, ...units.map(u => ({ id: u.id as string | null, name: u.name }))];
  const productIds = new Set(movs.map(m => m.product_id));
  const shown = products.filter(p => productIds.has(p.id));
  const locName = (id: string | null) => locations.find(l => l.id === id)?.name ?? '—';
  const productName = (id: string) => products.find(p => p.id === id)?.name ?? 'Produto';

  const save = async () => {
    if (!draft || !user) return;
    const q = Number(draft.quantity);
    if (!draft.product_id || !q || (draft.kind !== 'ajuste' && q < 0)) { toast({ title: 'Informe produto e quantidade', variant: 'destructive' }); return; }
    setBusy(true);
    const { error } = await supabase.from('product_stock_movements').insert({ product_id: draft.product_id, unit_id: draft.location === FACTORY ? null : draft.location, kind: draft.kind, quantity: q, notes: draft.notes || null, created_by: user.id });
    toast(error ? { title: 'Erro', description: error.message, variant: 'destructive' } : { title: 'Movimento registrado' });
    setBusy(false); setDraft(null); void load();
  };

  return <div className="space-y-4">
    <Card className="rounded-2xl">
      <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
        <div><CardTitle className="text-base">Estoque de produtos prontos</CardTitle>
          <p className="text-xs text-muted-foreground">Saldo por local. Transferências despachadas baixam a Fábrica e as recebidas dão entrada na loja.</p></div>
        <Button mutation size="sm" onClick={() => setDraft({ product_id: '', location: FACTORY, kind: 'entrada', quantity: '', notes: '' })}><Plus className="mr-1 h-4 w-4" />Registrar movimento</Button>
      </CardHeader>
      <CardContent>
        {!shown.length ? <p className="text-sm text-muted-foreground">Nenhum movimento ainda. Registre o estoque inicial da Fábrica e das lojas.</p> :
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Produto</TableHead>{locations.map(l => <TableHead key={l.id ?? FACTORY} className="text-right">{l.name}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{shown.map(p => <TableRow key={p.id}><TableCell className="font-medium">{p.code ? `${p.code} · ` : ''}{p.name}</TableCell>
            {locations.map(l => { const v = balances.get(balanceKey(p.id, l.id)) ?? 0; return <TableCell key={l.id ?? FACTORY} className={`text-right ${v < 0 ? 'text-destructive font-medium' : ''}`}>{num(v)}</TableCell>; })}</TableRow>)}</TableBody></Table></div>}
      </CardContent>
    </Card>
    <Card className="rounded-2xl">
      <CardHeader className="pb-2"><CardTitle className="text-base">Últimos movimentos</CardTitle></CardHeader>
      <CardContent>{!movs.length ? <p className="text-sm text-muted-foreground">—</p> :
        <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Produto</TableHead><TableHead>Local</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Qtd.</TableHead><TableHead>Obs.</TableHead></TableRow></TableHeader>
          <TableBody>{movs.slice(0, 50).map(m => <TableRow key={m.id}><TableCell>{m.movement_date.split('-').reverse().join('/')}</TableCell><TableCell>{productName(m.product_id)}</TableCell><TableCell>{locName(m.unit_id)}</TableCell><TableCell className="capitalize">{m.kind === 'saida' ? 'saída' : m.kind}</TableCell><TableCell className="text-right">{num(Number(m.quantity))}</TableCell><TableCell className="text-muted-foreground">{m.notes}</TableCell></TableRow>)}</TableBody></Table></div>}
      </CardContent>
    </Card>

    <Dialog open={!!draft} onOpenChange={o => !o && setDraft(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Registrar movimento</DialogTitle></DialogHeader>
        {draft && <div className="space-y-3">
          <div className="space-y-1"><Label>Produto</Label><Select value={draft.product_id} onValueChange={v => setDraft({ ...draft, product_id: v })}><SelectTrigger><SelectValue placeholder="Escolha o produto" /></SelectTrigger><SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ''}{p.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>Local</Label><Select value={draft.location} onValueChange={v => setDraft({ ...draft, location: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{locations.map(l => <SelectItem key={l.id ?? FACTORY} value={l.id ?? FACTORY}>{l.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>Tipo</Label><Select value={draft.kind} onValueChange={v => setDraft({ ...draft, kind: v as 'entrada' })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="entrada">Entrada</SelectItem><SelectItem value="saida">Saída (venda, perda)</SelectItem><SelectItem value="ajuste">Ajuste (+ ou −)</SelectItem></SelectContent></Select></div>
          <div className="space-y-1"><Label>Quantidade</Label><Input type="number" value={draft.quantity} onChange={e => setDraft({ ...draft, quantity: e.target.value })} placeholder={draft.kind === 'ajuste' ? 'Ex.: -3 ou 5' : 'Unidades'} /></div>
          <div className="space-y-1"><Label>Observações</Label><Input value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></div>
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setDraft(null)}>Voltar</Button><Button mutation disabled={busy} onClick={() => void save()}>{busy ? 'Salvando...' : 'Registrar'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
