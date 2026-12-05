import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardCopy, ShoppingCart } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { movementDelta, purchaseSuggestions, stockBalances, type PurchaseInput, type PurchaseSuggestion, type StockMovement } from '@/lib/stockRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const levelLabel = { ruptura: 'Sem estoque', urgente: 'Urgente', atencao: 'Atenção' } as const;

/** Sugestão de compras pelo estoque mínimo. Somente leitura: não cria contas a pagar. */
export function PurchaseSuggestions({ ingredients, onGenerate }: { ingredients: PurchaseInput[]; onGenerate?: (list: PurchaseSuggestion[]) => void }) {
  const { toast } = useToast();
  const [moves, setMoves] = useState<(StockMovement & { movement_date: string })[]>([]);
  useEffect(() => { void (async () => {
    const all: (StockMovement & { movement_date: string })[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase.from('factory_stock_movements').select('ingredient_id,kind,quantity,movement_date').order('id').range(from, from + 999);
      all.push(...(data ?? [])); if (!data || data.length < 1000) break;
    }
    setMoves(all);
  })(); }, []);

  const list = useMemo(() => {
    const since = new Date(); since.setDate(since.getDate() - 30); const s = since.toLocaleDateString('en-CA');
    const used = new Map<string, number>();
    moves.filter(m => m.kind === 'saida' && m.movement_date >= s).forEach(m => used.set(m.ingredient_id, (used.get(m.ingredient_id) ?? 0) - movementDelta(m)));
    return purchaseSuggestions(ingredients, stockBalances(moves), used);
  }, [moves, ingredients]);
  const total = list.reduce((a, r) => a + r.cost, 0);
  const noMin = ingredients.filter(i => !(Number(i.min_stock ?? 0) > 0)).length;

  const copy = async () => {
    const text = ['Lista de compras — Let\'s Cookies', ...list.map(r => `• ${r.name}: ${r.packages} emb. (${num(r.quantity)} ${r.unit})`), `Estimado: ${money(total)}`].join('\n');
    await navigator.clipboard.writeText(text); toast({ title: 'Lista copiada' });
  };

  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-3">
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Sem estoque</p><p className={`text-lg font-bold ${list.some(r => r.level === 'ruptura') ? 'text-destructive' : ''}`}>{list.filter(r => r.level === 'ruptura').length}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Abaixo do mínimo</p><p className="text-lg font-bold">{list.length}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Reposição estimada</p><p className="text-lg font-bold">{money(total)}</p></CardContent></Card>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" disabled={!list.length} onClick={() => void copy()}><ClipboardCopy className="mr-1 h-4 w-4" />Copiar lista de compras</Button>
      {onGenerate && <Button mutation disabled={!list.length} onClick={() => onGenerate(list)}><ShoppingCart className="mr-1 h-4 w-4" />Gerar ordem de compra</Button>}
      <p className="text-xs text-muted-foreground">Custo pelo último preço da embalagem. Não cria contas a pagar.{noMin > 0 && ` ${noMin} insumo(s) sem mínimo definido (aba Estoque).`}</p>
    </div>
    {!list.length ? <p className="text-sm text-muted-foreground">Nenhum insumo abaixo do mínimo.</p> :
    <Table><TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="text-right">Saldo</TableHead><TableHead className="text-right">Mínimo</TableHead><TableHead>Comprar</TableHead><TableHead className="text-right">Custo</TableHead><TableHead className="text-right">Dura</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
      <TableBody>{list.map(r => <TableRow key={r.id}>
        <TableCell className="font-medium">{r.name}</TableCell>
        <TableCell className="text-right">{num(r.balance)} {r.unit}</TableCell>
        <TableCell className="text-right">{num(r.minStock)} {r.unit}</TableCell>
        <TableCell>{r.packages} emb. ({num(r.quantity)} {r.unit})</TableCell>
        <TableCell className="text-right">{money(r.cost)}</TableCell>
        <TableCell className="text-right">{r.daysLeft === null ? '—' : `${r.daysLeft} dia(s)`}</TableCell>
        <TableCell><Badge variant={r.level === 'atencao' ? 'secondary' : 'destructive'}>{r.level !== 'atencao' && <AlertTriangle className="mr-1 h-3 w-3" />}{levelLabel[r.level]}</Badge></TableCell>
      </TableRow>)}</TableBody></Table>}
  </div>;
}
