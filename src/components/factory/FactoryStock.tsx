import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ingredientCostPerUnit } from '@/lib/factoryRules';
import { movementDelta, stockBalances, stockStatus } from '@/lib/stockRules';
import { StockCmv } from '@/components/factory/StockCmv';

export interface StockIngredient { id: string; name: string; unit: string; package_size: number; package_cost: number; kind?: string; min_stock?: number }
type Movement = { id: string; ingredient_id: string; movement_date: string; kind: string; quantity: number; unit_cost: number | null; batch_id: string | null; notes: string | null };
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const kindLabel: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste' };

export function FactoryStock({ ingredients, onChanged }: { ingredients: StockIngredient[]; onChanged: () => void }) {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const [moves, setMoves] = useState<Movement[]>([]);
  const [filter, setFilter] = useState<'all' | 'ingrediente' | 'embalagem' | 'alerta'>('all');
  const [form, setForm] = useState<{ ingredient_id: string; kind: string; quantity: string; notes: string } | null>(null);
  const [kardex, setKardex] = useState<StockIngredient | null>(null);

  const load = useCallback(async () => {
    const all: Movement[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from('factory_stock_movements').select('id,ingredient_id,movement_date,kind,quantity,unit_cost,batch_id,notes').order('movement_date', { ascending: false }).order('created_at', { ascending: false }).range(from, from + 999);
      all.push(...(data ?? [])); if (!data || data.length < 1000) break;
    }
    setMoves(all);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const balances = useMemo(() => stockBalances(moves), [moves]);
  const rows = ingredients.map(i => { const bal = balances.get(i.id) ?? 0; return { ...i, bal, status: stockStatus(bal, Number(i.min_stock ?? 0)), value: Math.max(bal, 0) * ingredientCostPerUnit(i) }; })
    .filter(r => filter === 'all' || (filter === 'alerta' ? r.status !== 'ok' : (r.kind ?? 'ingrediente') === filter));
  const alerts = ingredients.filter(i => stockStatus(balances.get(i.id) ?? 0, Number(i.min_stock ?? 0)) !== 'ok' && Number(i.min_stock ?? 0) > 0).length;
  const totalValue = ingredients.reduce((s, i) => s + Math.max(balances.get(i.id) ?? 0, 0) * ingredientCostPerUnit(i), 0);

  const save = async () => {
    if (!form) return;
    const q = Number(form.quantity.replace(',', '.'));
    const ing = ingredients.find(i => i.id === form.ingredient_id);
    if (!ing || !q || (form.kind !== 'ajuste' && q <= 0)) { toast({ title: 'Escolha o insumo e a quantidade', variant: 'destructive' }); return; }
    const { error } = await supabase.from('factory_stock_movements').insert({ ingredient_id: ing.id, kind: form.kind, quantity: q, unit_cost: ingredientCostPerUnit(ing), notes: form.notes || null });
    if (error) { toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Movimento registrado' }); setForm(null); void load();
  };
  const setMin = async (id: string, v: number) => { if (v >= 0) { const { error } = await supabase.from('factory_ingredients').update({ min_stock: v }).eq('id', id); if (!error) onChanged(); } };

  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-3">
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Valor em estoque</p><p className="text-lg font-bold">{money(totalValue)}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Abaixo do mínimo</p><p className={`text-lg font-bold ${alerts ? 'text-destructive' : ''}`}>{alerts}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Insumos cadastrados</p><p className="text-lg font-bold">{ingredients.length}</p></CardContent></Card>
    </div>
    <StockCmv ingredients={ingredients} moves={moves} balances={balances} onCounted={() => void load()} />
    <div className="flex flex-wrap items-end gap-2">
      <Select value={filter} onValueChange={v => setFilter(v as typeof filter)}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos</SelectItem><SelectItem value="ingrediente">Ingredientes</SelectItem><SelectItem value="embalagem">Embalagens</SelectItem><SelectItem value="alerta">Só alertas</SelectItem></SelectContent></Select>
      <Button mutation onClick={() => setForm({ ingredient_id: '', kind: 'entrada', quantity: '', notes: '' })}><Plus className="mr-1 h-4 w-4" />Registrar movimento</Button>
      <p className="text-xs text-muted-foreground">Fornadas concluídas dão baixa automática pela ficha técnica.</p>
    </div>
    <Table><TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Saldo</TableHead><TableHead className="text-right">Mínimo</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
      <TableBody>{rows.map(r => <TableRow key={r.id}>
        <TableCell className="font-medium">{r.name}</TableCell>
        <TableCell className="text-xs">{r.kind === 'embalagem' ? 'Embalagem' : 'Ingrediente'}</TableCell>
        <TableCell className="text-right">{num(r.bal)} {r.unit}</TableCell>
        <TableCell className="text-right"><Input readOnly={readOnly} aria-label={`Mínimo de ${r.name}`} className="ml-auto w-24 text-right" defaultValue={r.min_stock ?? 0} onBlur={e => Number(e.target.value) !== Number(r.min_stock ?? 0) && setMin(r.id, Number(e.target.value))} /></TableCell>
        <TableCell className="text-right">{money(r.value)}</TableCell>
        <TableCell>{r.status === 'ok' ? <Badge variant="secondary">OK</Badge> : <Badge variant="destructive"><AlertTriangle className="mr-1 h-3 w-3" />{r.status === 'zerado' ? 'Sem estoque' : 'Comprar'}</Badge>}</TableCell>
        <TableCell><Button size="sm" variant="outline" onClick={() => setKardex(r)}>Extrato</Button></TableCell>
      </TableRow>)}</TableBody></Table>

    <Dialog open={!!form} onOpenChange={o => !o && setForm(null)}><DialogContent>
      <DialogHeader><DialogTitle>Registrar movimento de estoque</DialogTitle></DialogHeader>
      {form && <div className="space-y-3">
        <div><Label>Insumo</Label><Select value={form.ingredient_id} onValueChange={v => setForm({ ...form, ingredient_id: v })}><SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger><SelectContent>{ingredients.map(i => <SelectItem key={i.id} value={i.id}>{i.name} ({i.unit})</SelectItem>)}</SelectContent></Select></div>
        <div><Label>Tipo</Label><Select value={form.kind} onValueChange={v => setForm({ ...form, kind: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="entrada">Entrada (compra)</SelectItem><SelectItem value="saida">Saída manual</SelectItem><SelectItem value="ajuste">Ajuste de inventário (+/−)</SelectItem></SelectContent></Select></div>
        <div><Label>Quantidade</Label><Input value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} placeholder={form.kind === 'ajuste' ? 'ex.: -250' : 'ex.: 5000'} /></div>
        <div><Label>Observação</Label><Input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></div>
      </div>}
      <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>Voltar</Button><Button mutation onClick={() => void save()}>Salvar</Button></DialogFooter>
    </DialogContent></Dialog>

    <Dialog open={!!kardex} onOpenChange={o => !o && setKardex(null)}><DialogContent className="max-w-2xl">
      <DialogHeader><DialogTitle>Extrato — {kardex?.name}</DialogTitle></DialogHeader>
      <div className="max-h-[60vh] overflow-auto"><Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Quantidade</TableHead><TableHead>Observação</TableHead></TableRow></TableHeader>
        <TableBody>{moves.filter(m => m.ingredient_id === kardex?.id).map(m => <TableRow key={m.id}>
          <TableCell>{m.movement_date.split('-').reverse().join('/')}</TableCell><TableCell>{kindLabel[m.kind] ?? m.kind}{m.batch_id && ' (fornada)'}</TableCell>
          <TableCell className="text-right">{movementDelta(m) > 0 ? '+' : ''}{num(movementDelta(m))} {kardex?.unit}</TableCell><TableCell className="text-xs">{m.notes}</TableCell>
        </TableRow>)}</TableBody></Table></div>
    </DialogContent></Dialog>
  </div>;
}
