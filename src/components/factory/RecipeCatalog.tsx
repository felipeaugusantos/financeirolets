import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { HEALTHY_MARGIN_PCT, canReceiveCopy, recipeCatalog, recipeCopy, recipeStatus, type CatalogProduct, type Ingredient, type Recipe, type RecipeStatus } from '@/lib/factoryRules';

const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const statusLabel: Record<RecipeStatus, string> = { pronta: 'Pronta', incompleta: 'Incompleta', sem_ficha: 'Sem ficha' };
const statusClass: Record<RecipeStatus, string> = { pronta: 'border-transparent bg-success text-success-foreground', incompleta: 'border-transparent bg-warning text-warning-foreground', sem_ficha: '' };
const marginClass = { boa: 'border-transparent bg-success text-success-foreground', atencao: 'border-transparent bg-warning text-warning-foreground', baixa: 'border-transparent bg-destructive text-destructive-foreground' } as const;
type RecipeWithId = Recipe & { id: string };

/** Visão geral das fichas técnicas (todos os produtos) e duplicação de ficha. Não lança nada no financeiro. */
export function RecipeCatalog({ products, recipes, ingredients, selectedId, onSelect, onChanged }: {
  products: CatalogProduct[]; recipes: RecipeWithId[]; ingredients: Ingredient[]; selectedId: string; onSelect: (productId: string) => void; onChanged: () => void;
}) {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const search = params.get('busca') ?? '';
  const status = params.get('situacao') ?? 'todas';
  const setParam = (key: string, value: string, empty: string) => setParams(prev => { const n = new URLSearchParams(prev); if (value === empty) n.delete(key); else n.set(key, value); return n; }, { replace: true });
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => recipeCatalog(products, recipes, ingredients), [products, recipes, ingredients]);
  const shown = rows.filter(r => (status === 'todas' || r.status === status) && `${r.name} ${r.code ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const count = (s: RecipeStatus) => rows.filter(r => r.status === s).length;
  const lowMargin = rows.filter(r => r.margin && r.margin !== 'boa').length;
  const recipeOf = (productId: string) => recipes.find(r => r.product_id === productId);
  const sources = products.filter(p => recipeOf(p.id)?.items.length);
  const targets = products.filter(p => p.id !== from && canReceiveCopy(recipeOf(p.id)));

  const duplicate = async () => {
    const source = recipeOf(from), target = recipeOf(to);
    if (!source || !to || !canReceiveCopy(target)) { toast({ title: 'Escolha a ficha de origem e o produto de destino', variant: 'destructive' }); return; }
    setSaving(true);
    const { items, ...fields } = recipeCopy(source);
    let recipeId = target?.id;
    let error: { message: string } | null = null;
    if (recipeId) ({ error } = await supabase.from('factory_recipes').update(fields).eq('id', recipeId));
    else { const res = await supabase.from('factory_recipes').insert({ product_id: to, ...fields }).select('id').single(); error = res.error; recipeId = res.data?.id; }
    if (!error && recipeId) ({ error } = await supabase.from('factory_recipe_items').insert(items.map(it => ({ recipe_id: recipeId, ...it }))));
    setSaving(false);
    onChanged();
    if (error) { toast({ title: 'Não foi possível duplicar a ficha', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Ficha duplicada', description: 'Ajuste os ingredientes que mudam neste sabor.' });
    setOpen(false); setFrom(''); setTo(''); onSelect(to);
  };

  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Fichas prontas</p><p className="text-lg font-bold">{count('pronta')} <span className="text-xs font-normal text-muted-foreground">de {rows.length}</span></p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Incompletas</p><p className="text-lg font-bold">{count('incompleta')}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Sem ficha</p><p className="text-lg font-bold">{count('sem_ficha')}</p></CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Margem abaixo de {HEALTHY_MARGIN_PCT}%</p><p className={`text-lg font-bold ${lowMargin ? 'text-destructive' : ''}`}>{lowMargin}</p></CardContent></Card>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <div><Label htmlFor="ficha-busca">Buscar produto</Label><Input id="ficha-busca" className="w-56" placeholder="Nome ou código" value={search} onChange={e => setParam('busca', e.target.value, '')} /></div>
      <div><Label>Situação</Label>
        <Select value={status} onValueChange={v => setParam('situacao', v, 'todas')}><SelectTrigger className="w-44" aria-label="Situação da ficha"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todas">Todas</SelectItem><SelectItem value="pronta">Prontas</SelectItem><SelectItem value="incompleta">Incompletas</SelectItem><SelectItem value="sem_ficha">Sem ficha</SelectItem></SelectContent></Select></div>
      <Button mutation variant="outline" className="gap-1" onClick={() => setOpen(true)}><Copy className="h-4 w-4" />Duplicar ficha</Button>
    </div>
    <div className="max-h-[28rem] overflow-auto rounded-2xl border">
      <Table><TableHeader><TableRow><TableHead>Produto</TableHead><TableHead className="text-right">Rende (bons)</TableHead><TableHead className="text-right">Custo por cookie</TableHead><TableHead className="text-right">Custo da embalagem</TableHead><TableHead className="text-right">Preço de venda</TableHead><TableHead className="text-right">Margem</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
        <TableBody>{shown.map(r => <TableRow key={r.product_id} data-state={r.product_id === selectedId ? 'selected' : undefined}>
          <TableCell><button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => onSelect(r.product_id)}>{r.name}</button>{r.code && <span className="block text-xs text-muted-foreground">{r.code}</span>}</TableCell>
          <TableCell className="text-right">{r.goodYield === null ? '—' : num(r.goodYield)}</TableCell>
          <TableCell className="text-right">{r.perUnit === null ? '—' : money(r.perUnit, 4)}</TableCell>
          <TableCell className="text-right">{r.packageCost === null ? '—' : money(r.packageCost)}</TableCell>
          <TableCell className="text-right">{r.price > 0 ? money(r.price) : '—'}</TableCell>
          <TableCell className="text-right">{r.marginPct === null || !r.margin ? '—' : <Badge className={marginClass[r.margin]}>{num(r.marginPct)}%</Badge>}</TableCell>
          <TableCell><Badge variant="outline" className={`whitespace-nowrap ${statusClass[r.status]}`}>{statusLabel[r.status]}</Badge></TableCell>
        </TableRow>)}</TableBody></Table>
      {!shown.length && <p className="p-4 text-sm text-muted-foreground">Nenhum produto com esse filtro.</p>}
    </div>
    <p className="text-xs text-muted-foreground">Margem = (preço de venda − custo da embalagem) ÷ preço. Verde a partir de {HEALTHY_MARGIN_PCT}%. Só aparece para ficha pronta com preço cadastrado. Clique no produto para abrir a ficha.</p>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>Duplicar ficha técnica</DialogTitle><DialogDescription>Copia rendimento, custos, perda e todos os ingredientes para outro produto. Depois é só trocar o que muda no sabor.</DialogDescription></DialogHeader>
        <div className="space-y-3 text-sm">
          <div><Label>Copiar a ficha de</Label>
            <Select value={from} onValueChange={v => { setFrom(v); if (v === to) setTo(''); }}><SelectTrigger aria-label="Ficha de origem"><SelectValue placeholder="Escolha a ficha de origem" /></SelectTrigger>
              <SelectContent>{sources.map(p => <SelectItem key={p.id} value={p.id}>{p.name}{recipeStatus(recipeOf(p.id), ingredients) === 'incompleta' ? ' (incompleta)' : ''}</SelectItem>)}</SelectContent></Select>
            {!sources.length && <p className="mt-1 text-xs text-muted-foreground">Ainda não há ficha com ingredientes para copiar. Monte a primeira ficha abaixo.</p>}</div>
          <div><Label>Para o produto</Label>
            <Select value={to} onValueChange={setTo}><SelectTrigger aria-label="Produto de destino"><SelectValue placeholder="Escolha o produto de destino" /></SelectTrigger>
              <SelectContent>{targets.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
            <p className="mt-1 text-xs text-muted-foreground">Só aparecem produtos sem ingredientes na ficha, para nunca apagar uma ficha já preenchida.</p></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Voltar</Button><Button mutation disabled={!from || !to || saving} onClick={() => void duplicate()}>Duplicar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
