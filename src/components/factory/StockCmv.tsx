import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ingredientCostPerUnit } from '@/lib/factoryRules';
import { cmvSummary, countAdjustments, parseCount, type CmvMove } from '@/lib/cmvRules';
import { cn, toLocalISODate } from '@/lib/utils';

interface Ing { id: string; name: string; unit: string; package_size: number; package_cost: number }
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };

/** CMV real × teórico do mês e contagem de inventário. Operacional: não lança no financeiro. */
export function StockCmv({ ingredients, moves, balances, onCounted }: { ingredients: Ing[]; moves: CmvMove[]; balances: Map<string, number>; onCounted: () => void }) {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const thisMonth = toLocalISODate(new Date()).slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(params.get('cmv') ?? '') ? (params.get('cmv') as string) : thisMonth;
  const setMonth = (m: string) => setParams(prev => { const n = new URLSearchParams(prev); if (!m || m === thisMonth) n.delete('cmv'); else n.set('cmv', m); return n; }, { replace: true });
  const [counts, setCounts] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  const costNow = useMemo(() => new Map(ingredients.map(i => [i.id, ingredientCostPerUnit(i)])), [ingredients]);
  const name = useMemo(() => { const m = new Map(ingredients.map(i => [i.id, i.name])); return (id: string) => m.get(id) ?? 'Insumo arquivado'; }, [ingredients]);
  const s = useMemo(() => cmvSummary(moves, costNow, `${month}-01`, monthEnd(month)), [moves, costNow, month]);
  const adjustments = counts ? countAdjustments(counts, balances) : [];

  const post = async () => {
    if (!adjustments.length) return;
    setBusy(true);
    const note = `Contagem de inventário ${toLocalISODate(new Date()).split('-').reverse().join('/')}`;
    const { error } = await supabase.from('factory_stock_movements').insert(adjustments.map(a => ({ ingredient_id: a.ingredient_id, kind: 'ajuste', quantity: a.quantity, unit_cost: costNow.get(a.ingredient_id) ?? 0, notes: note })));
    setBusy(false);
    if (error) { toast({ title: 'Não foi possível lançar a contagem', description: error.message, variant: 'destructive' }); return; }
    toast({ title: `Contagem lançada: ${adjustments.length} ajuste(s)` });
    setCounts(null); onCounted();
  };

  return <Card className="rounded-2xl">
    <CardHeader className="flex-row flex-wrap items-end justify-between gap-2 pb-2">
      <div><CardTitle className="text-base">CMV real × teórico</CardTitle>
        <p className="text-xs text-muted-foreground">Teórico é o que as fornadas baixaram pela ficha. Real é estoque inicial + compras − estoque final, depois da contagem.</p></div>
      <div className="flex items-end gap-2">
        <div><Label htmlFor="cmv-mes" className="text-xs">Mês</Label><Input id="cmv-mes" type="month" className="w-40" value={month} max={thisMonth} onChange={e => setMonth(e.target.value)} /></div>
        <Button mutation variant="outline" disabled={!ingredients.length} onClick={() => setCounts({})}><ClipboardCheck className="mr-1 h-4 w-4" />Contagem de inventário</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">CMV teórico</p><p className="text-lg font-bold tabular-nums">{money(s.teorico)}</p></div>
        <div><p className="text-xs text-muted-foreground">CMV real</p><p className="text-lg font-bold tabular-nums">{money(s.real)}</p></div>
        <div><p className="text-xs text-muted-foreground">Desvio</p><p className={cn('text-lg font-bold tabular-nums', s.desvio > 0 ? 'text-destructive' : s.desvio < 0 ? 'text-success' : '')}>{money(s.desvio)}{s.desvioPct !== null && <span className="ml-1 text-xs font-medium">({s.desvioPct.toLocaleString('pt-BR')}%)</span>}</p></div>
        <div><p className="text-xs text-muted-foreground">Inicial + compras − final</p><p className="text-sm tabular-nums">{money(s.estoqueInicial)} + {money(s.compras)} − {money(s.estoqueFinal)}</p></div>
      </div>
      {s.byIngredient.length > 0 ? <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">Onde está o desvio</p>
        <ul className="space-y-1 text-sm">{s.byIngredient.slice(0, 5).map(d => <li key={d.ingredient_id} className="flex justify-between gap-3"><span>{name(d.ingredient_id)}</span><span className={cn('tabular-nums', d.desvio > 0 ? 'text-destructive' : 'text-success')}>{d.desvio > 0 ? '+' : ''}{money(d.desvio)}</span></li>)}</ul>
      </div> : <p className="text-xs text-muted-foreground">{s.teorico === 0 && s.real === 0 ? 'Sem baixas de estoque neste mês.' : 'Sem desvio neste mês: o estoque bateu com as fichas.'}</p>}
    </CardContent>

    <Dialog open={!!counts} onOpenChange={o => !o && setCounts(null)}><DialogContent className="max-w-2xl">
      <DialogHeader><DialogTitle>Contagem de inventário</DialogTitle>
        <DialogDescription>Digite o que foi contado. Só os itens preenchidos e com diferença geram ajuste; os demais ficam como estão.</DialogDescription></DialogHeader>
      {counts && <div className="max-h-[55vh] overflow-auto"><Table><TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="text-right">No sistema</TableHead><TableHead className="text-right">Contado</TableHead><TableHead className="text-right">Diferença</TableHead></TableRow></TableHeader>
        <TableBody>{ingredients.map(i => { const bal = balances.get(i.id) ?? 0; const c = parseCount(counts[i.id]); const diff = c === null ? null : c - bal; return <TableRow key={i.id}>
          <TableCell className="font-medium">{i.name}</TableCell>
          <TableCell className="text-right tabular-nums">{num(bal)} {i.unit}</TableCell>
          <TableCell className="text-right"><Input aria-label={`Contado de ${i.name}`} inputMode="decimal" className="ml-auto w-28 text-right" value={counts[i.id] ?? ''} onChange={e => setCounts({ ...counts, [i.id]: e.target.value })} /></TableCell>
          <TableCell className={cn('text-right tabular-nums', diff && diff < 0 ? 'text-destructive' : diff ? 'text-success' : 'text-muted-foreground')}>{diff === null ? '—' : `${diff > 0 ? '+' : ''}${num(diff)} ${i.unit}`}</TableCell>
        </TableRow>; })}</TableBody></Table></div>}
      <DialogFooter><Button variant="outline" onClick={() => setCounts(null)}>Voltar</Button><Button mutation disabled={busy || !adjustments.length} onClick={() => void post()}>Lançar contagem{adjustments.length ? ` (${adjustments.length})` : ''}</Button></DialogFooter>
    </DialogContent></Dialog>
  </Card>;
}
