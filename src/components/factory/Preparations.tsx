import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ingredientCostPerUnit, parsePackageSizeInput, preparationSummary, type Ingredient, type PreparationItem } from '@/lib/factoryRules';

const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const bigUnit = (unit: string) => (unit === 'g' ? 'kg' : unit === 'ml' ? 'litro' : null);

type IngredientRow = Ingredient & { kind: string };
type ItemRow = PreparationItem & { id: string };
interface Props { ingredients: IngredientRow[]; items: ItemRow[]; onChanged: () => void }

/** Massas e recheios: cada preparo é feito de insumos comprados e o custo vem sempre da soma deles. */
export function Preparations({ ingredients, items, onChanged }: Props) {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState({ name: '', size: '' });
  const preparations = ingredients.filter(i => i.kind === 'preparo');
  const raw = ingredients.filter(i => i.kind !== 'preparo');
  const selected = preparations.find(p => p.id === params.get('base'));
  const select = (id: string) => setParams(prev => { const next = new URLSearchParams(prev); next.set('base', id); return next; }, { replace: true });
  const done = (error: { message: string } | null) => { if (error) toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }); else onChanged(); return !error; };
  const invalid = (input: HTMLInputElement, previous: number, what: string) => { input.value = String(previous); toast({ title: `${what} inválido`, description: 'Digite um número maior que zero. O valor anterior foi mantido.', variant: 'destructive' }); };

  const add = async () => {
    const size = parsePackageSizeInput(draft.size);
    if (!draft.name.trim() || size === null) { toast({ title: 'Confira o nome e o rendimento da batelada', variant: 'destructive' }); return; }
    const { data, error } = await supabase.from('factory_ingredients').insert({ name: draft.name.trim(), unit: 'g', package_size: size, package_cost: 0, kind: 'preparo' }).select('id').single();
    if (done(error) && data) { setDraft({ name: '', size: '' }); select(data.id); }
  };
  const saveYield = async (p: IngredientRow, input: HTMLInputElement) => {
    const size = parsePackageSizeInput(input.value);
    if (size === null) { invalid(input, p.package_size, 'Rendimento'); return; }
    if (size !== Number(p.package_size)) done((await supabase.from('factory_ingredients').update({ package_size: size }).eq('id', p.id)).error);
  };
  const saveLoss = async (p: IngredientRow, input: HTMLInputElement) => {
    const text = input.value.replace('%', '').replace(/\s/g, '').replace(',', '.');
    const loss = text === '' ? 0 : /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
    if (loss === null || loss >= 100) { input.value = String(p.loss_pct ?? 0).replace('.', ','); toast({ title: 'Perda inválida', description: 'Digite um percentual de 0 a menos de 100, por exemplo 6,5. O valor anterior foi mantido.', variant: 'destructive' }); return; }
    if (loss !== Number(p.loss_pct ?? 0)) done((await supabase.from('factory_ingredients').update({ loss_pct: loss }).eq('id', p.id)).error);
  };
  const archive = async (p: IngredientRow) => { done((await supabase.from('factory_ingredients').update({ active: false }).eq('id', p.id)).error); };
  const addItem = async (ingredient_id: string) => { if (selected) done((await supabase.from('factory_preparation_items').insert({ preparation_id: selected.id, ingredient_id, quantity: 0 })).error); };
  const saveQty = async (it: ItemRow, input: HTMLInputElement) => {
    const quantity = parsePackageSizeInput(input.value);
    if (quantity === null) { invalid(input, it.quantity, 'Quantidade'); return; }
    if (quantity !== Number(it.quantity)) done((await supabase.from('factory_preparation_items').update({ quantity }).eq('id', it.id)).error);
  };
  const removeItem = async (id: string) => { done((await supabase.from('factory_preparation_items').delete().eq('id', id)).error); };

  const mine = selected ? items.filter(it => it.preparation_id === selected.id) : [];
  const summary = selected ? preparationSummary(selected, items, ingredients) : null;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Massas e recheios feitos na casa a partir dos ingredientes comprados. O custo de cada um é a soma dos insumos da batelada e muda sozinho quando o preço de um ingrediente muda.</p>
      {!readOnly && <div className="flex flex-wrap items-end gap-2">
        <div><Label htmlFor="prep-name">Nova massa ou recheio</Label><Input id="prep-name" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Massa tradicional" /></div>
        <div><Label htmlFor="prep-size">Rendimento da batelada (g)</Label><Input id="prep-size" className="w-44" inputMode="decimal" value={draft.size} onChange={e => setDraft({ ...draft, size: e.target.value })} placeholder="18000" /></div>
        <Button mutation onClick={() => void add()}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
      </div>}
      {!preparations.length ? <p className="text-sm text-muted-foreground">Nenhuma massa ou recheio cadastrado.</p> : <div className="overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>Massa ou recheio</TableHead><TableHead className="text-right">Rendimento da batelada</TableHead><TableHead className="text-right">Perda</TableHead><TableHead className="text-right">Insumos</TableHead><TableHead className="text-right">Custo da batelada</TableHead><TableHead className="text-right">Custo por kg</TableHead><TableHead className="text-right">Custo por medida</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>{preparations.map(p => { const s = preparationSummary(p, items, ingredients); const big = bigUnit(p.unit); return <TableRow key={p.id} data-state={selected?.id === p.id ? 'selected' : undefined}>
          <TableCell><button type="button" className="text-left font-medium text-primary-text underline-offset-2 hover:underline" onClick={() => select(p.id)}>{p.name}</button>{!s.complete && <Badge variant="outline" className="ml-2">Incompleta</Badge>}</TableCell>
          <TableCell className="text-right"><span className="inline-flex items-center justify-end gap-1"><Input readOnly={readOnly} key={p.id + p.package_size} className="w-28 text-right" inputMode="decimal" aria-label={`Rendimento da batelada de ${p.name}`} defaultValue={p.package_size} onBlur={readOnly ? undefined : (e => void saveYield(p, e.target))} /><span className="text-xs text-muted-foreground">{p.unit}</span></span></TableCell>
          <TableCell className="text-right"><span className="inline-flex items-center justify-end gap-1"><Input readOnly={readOnly} key={p.id + (p.loss_pct ?? 0)} className="w-20 text-right" inputMode="decimal" aria-label={`Perda da batelada de ${p.name}`} defaultValue={String(p.loss_pct ?? 0).replace('.', ',')} onBlur={readOnly ? undefined : (e => void saveLoss(p, e.target))} /><span className="text-xs text-muted-foreground">%</span></span></TableCell>
          <TableCell className="text-right">{s.items}</TableCell>
          <TableCell className="text-right">{money(s.batchCost)}</TableCell>
          <TableCell className="text-right">{big ? money(s.perThousand) : '—'}</TableCell>
          <TableCell className="text-right">{money(s.perUnit, 4)} / {p.unit}</TableCell>
          <TableCell><Button mutation size="icon" variant="ghost" aria-label={`Arquivar ${p.name}`} onClick={() => void archive(p)}><Trash2 className="h-4 w-4" /></Button></TableCell>
        </TableRow>; })}</TableBody></Table></div>}

      {selected && summary && <div className="space-y-3">
        <div><h2 className="font-heading text-lg font-semibold">Composição de {selected.name}</h2><p className="text-sm text-muted-foreground">Quantidade de cada insumo em uma batelada de {num(Number(selected.package_size))} {selected.unit}{summary.lossPct > 0 && <>, com perda de {num(summary.lossPct)}%: rendem {num(summary.goodYield)} {selected.unit} aproveitáveis e o custo por {selected.unit} usa só esse rendimento</>}.</p></div>
        {summary.costIssue && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">O custo desta batelada não é confiável: há um insumo ausente ou sem tamanho de embalagem, ou os preparos se referem uns aos outros em ciclo (ou em mais de 5 níveis). Fichas que usam este preparo ficam incompletas até corrigir.</p>}
        <div className="flex flex-wrap gap-3">
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo da batelada</p><p className="text-lg font-bold">{money(summary.batchCost)}</p></CardContent></Card>
          {bigUnit(selected.unit) && <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo por {bigUnit(selected.unit)}</p><p className="text-lg font-bold">{money(summary.perThousand)}</p></CardContent></Card>}
          <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo por {selected.unit}</p><p className="text-lg font-bold text-primary-text">{money(summary.perUnit, 4)}</p></CardContent></Card>
        </div>
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="text-right">Quantidade na batelada</TableHead><TableHead className="text-right">Custo por medida</TableHead><TableHead className="text-right">Custo</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>{mine.map(it => { const ing = ingredients.find(i => i.id === it.ingredient_id); return <TableRow key={it.id}>
            <TableCell>{ing?.name ?? <span className="text-muted-foreground">Insumo arquivado</span>}</TableCell>
            <TableCell className="text-right"><span className="inline-flex items-center justify-end gap-1"><Input readOnly={readOnly} key={it.id + it.quantity} className="w-28 text-right" inputMode="decimal" aria-label={`Quantidade de ${ing?.name ?? 'insumo'}`} defaultValue={it.quantity} onBlur={readOnly ? undefined : (e => void saveQty(it, e.target))} /><span className="w-6 text-left text-xs text-muted-foreground">{ing?.unit}</span></span></TableCell>
            <TableCell className="text-right">{ing ? `${money(ingredientCostPerUnit(ing), 4)} / ${ing.unit}` : '—'}</TableCell>
            <TableCell className="text-right">{money(ing ? ingredientCostPerUnit(ing) * Number(it.quantity) : 0)}</TableCell>
            <TableCell><Button mutation size="icon" variant="ghost" aria-label={`Remover ${ing?.name ?? 'insumo'}`} onClick={() => void removeItem(it.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
          </TableRow>; })}</TableBody></Table></div>
        {!readOnly && <Select value="" onValueChange={v => void addItem(v)}><SelectTrigger className="w-72"><SelectValue placeholder="+ Adicionar insumo" /></SelectTrigger><SelectContent>{raw.filter(i => !mine.some(it => it.ingredient_id === i.id)).map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select>}
      </div>}
    </div>
  );
}
