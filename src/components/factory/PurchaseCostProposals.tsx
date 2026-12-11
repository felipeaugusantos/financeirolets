import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { purchaseCostProposals, type CostIngredient, type CostProposal, type ReceivedOrder } from '@/lib/purchaseOrderRules';
import { dbErrorHint } from '@/lib/priceHistory';

const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const fmtDate = (d: string) => d.split('-').reverse().join('/');

/**
 * Custo sugerido pelas compras recebidas na Importação de Notas. Nada muda sozinho: o operador aplica ou mantém o custo atual.
 * Só mexe no custo do ingrediente (o histórico de preços registra a mudança); não lança no financeiro.
 */
export function PurchaseCostProposals({ ingredients, onChanged }: { ingredients: CostIngredient[]; onChanged: () => void }) {
  const { toast } = useToast();
  const [orders, setOrders] = useState<ReceivedOrder[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('purchase_orders').select('id,number,received_at,purchase_order_items(ingredient_id,packages,quantity,package_cost)')
      .eq('status', 'recebida').not('received_at', 'is', null).order('received_at', { ascending: false }).limit(200);
    if (error) { toast({ title: 'Não foi possível carregar as compras recebidas', description: dbErrorHint(error.message, '17c-custo-pela-compra.sql'), variant: 'destructive' }); return; }
    setOrders((data ?? []) as ReceivedOrder[]);
  }, [toast]);
  useEffect(() => { void load(); }, [load]);

  const proposals = useMemo(() => purchaseCostProposals(ingredients, orders), [ingredients, orders]);

  const run = async (list: CostProposal[], apply: boolean) => {
    setBusy(true);
    let failed: string | null = null;
    for (const p of list) {
      const patch = apply
        ? { package_size: p.newSize, package_cost: p.newCost, last_purchase_order_id: p.order_id, last_purchase_date: p.received_date }
        : { last_purchase_order_id: p.order_id };
      const { error } = await supabase.from('factory_ingredients').update(patch).eq('id', p.ingredient_id);
      if (error) { failed = `${p.name}: ${error.message}`; break; }
    }
    setBusy(false);
    if (failed) toast({ title: 'Não foi possível salvar', description: failed, variant: 'destructive' });
    else toast({ title: apply ? 'Custos atualizados pelas compras' : 'Custos mantidos', description: `${list.length} ingrediente(s).` });
    onChanged();
  };

  if (!proposals.length) return null;
  return (
    <Card className="rounded-2xl border-primary/40"><CardContent className="space-y-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-medium">Custos sugeridos pelas compras recebidas ({proposals.length})</p>
          <p className="text-xs text-muted-foreground">Preço da última ordem de compra recebida pela nota fiscal, quando difere do custo cadastrado. Nada muda sem a sua confirmação; o histórico de preços guarda o valor anterior.</p></div>
        <Button mutation size="sm" disabled={busy} onClick={() => void run(proposals, true)}>Aplicar todos</Button>
      </div>
      <div className="overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Ingrediente</TableHead><TableHead>Compra</TableHead><TableHead className="text-right">Custo atual</TableHead><TableHead className="text-right">Custo na compra</TableHead><TableHead className="text-right">Variação</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>{proposals.map(p => <TableRow key={p.ingredient_id}>
          <TableCell className="font-medium">{p.name}</TableCell>
          <TableCell>{p.order_number} · {fmtDate(p.received_date)}</TableCell>
          <TableCell className="text-right">{money(p.oldPerUnit, 4)} / {p.unit}<span className="block text-xs text-muted-foreground">{money(p.oldCost)} por {p.oldSize.toLocaleString('pt-BR')} {p.unit}</span></TableCell>
          <TableCell className="text-right">{money(p.newPerUnit, 4)} / {p.unit}<span className="block text-xs text-muted-foreground">{money(p.newCost)} por {p.newSize.toLocaleString('pt-BR')} {p.unit}</span></TableCell>
          <TableCell className={`text-right ${p.variationPct === null ? '' : p.variationPct > 0 ? 'text-destructive' : 'text-success'}`}>{p.variationPct === null ? '—' : `${p.variationPct > 0 ? '+' : ''}${p.variationPct.toLocaleString('pt-BR')}%`}</TableCell>
          <TableCell className="whitespace-nowrap text-right"><Button mutation size="sm" disabled={busy} onClick={() => void run([p], true)}>Aplicar</Button> <Button mutation size="sm" variant="ghost" disabled={busy} onClick={() => void run([p], false)}>Manter atual</Button></TableCell>
        </TableRow>)}</TableBody></Table></div>
    </CardContent></Card>
  );
}
