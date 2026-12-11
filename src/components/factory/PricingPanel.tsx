import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { HEALTHY_MARGIN_PCT, expandPreparations, ingredientCostPerUnit, parsePriceInput, recipeCatalog, recipeCost, type Ingredient, type MarginLevel, type PreparationItem, type Recipe } from '@/lib/factoryRules';
import { PricingSheetImport } from '@/components/factory/PricingSheetImport';
import { BulkRepriceDialog } from '@/components/factory/BulkRepriceDialog';
import { PriceHistoryDialog } from '@/components/factory/PriceHistoryDialog';
import { MarginAlerts } from '@/components/factory/MarginAlerts';
import { ChannelMarginPanel } from '@/components/factory/ChannelMarginPanel';
import { FACTORY_HEALTHY_MARGIN_PCT, FACTORY_MIN_MARGIN_PCT, parseUnitCostInput, priceForCmv, priceForMargin, pricingRow, pricingSummary } from '@/lib/pricingRules';

const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const plain = (v: number) => String(v).replace('.', ',');
const levelClass: Record<MarginLevel, string> = { boa: 'border-transparent bg-success text-success-foreground', atencao: 'border-transparent bg-warning text-warning-foreground', baixa: 'border-transparent bg-destructive text-destructive-foreground' };
const categoryKey = (v: string | null) => (v ?? '').trim().toLowerCase();
const categoryLabel = (v: string) => v.trim().toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());

export interface PricingProduct { id: string; name: string; code: string | null; flavor_type: string | null; cookies_per_package: number; price: number; factory_price: number | null; transport_pack_cost: number; store_finish_cost: number; store_pack_cost: number }
type ProductField = 'price' | 'factory_price' | 'transport_pack_cost' | 'store_finish_cost' | 'store_pack_cost';
interface Props { products: PricingProduct[]; recipes: (Recipe & { id: string })[]; ingredients: (Ingredient & { kind: string })[]; prepItems: PreparationItem[]; onChanged: () => void }

/** Painel de precificação: custo da ficha → preço da fábrica → custo na vitrine → preço de balcão, tudo editável em uma tela. Não lança no financeiro. */
export function PricingPanel({ products, recipes, ingredients, prepItems, onChanged }: Props) {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const setParam = (key: string, value: string) => setParams(prev => { const next = new URLSearchParams(prev); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const search = params.get('busca') ?? '';
  const category = params.get('categoria') ?? '';
  const all = params.get('todos') === '1';
  const targetMarginText = params.get('margem') ?? '';
  const targetCmvText = params.get('cmv') ?? '';
  const targetMargin = Number(targetMarginText.replace(',', '.'));
  const targetCmv = Number(targetCmvText.replace(',', '.'));
  const selectedId = params.get('produto') ?? '';

  const rows = useMemo(() => {
    const catalog = new Map(recipeCatalog(products, recipes, ingredients).map(c => [c.product_id, c]));
    return products.map(p => {
      const c = catalog.get(p.id);
      // Custo com 4 casas: o arredondamento em centavos distorce a margem de produtos baratos.
      const unitCost = c?.status === 'pronta' && c.perUnit !== null ? Math.round(c.perUnit * Number(p.cookies_per_package || 1) * 10000) / 10000 : null;
      const calc = pricingRow({ packageCost: unitCost, transport_pack_cost: p.transport_pack_cost, factory_price: p.factory_price, store_finish_cost: p.store_finish_cost, store_pack_cost: p.store_pack_cost, price: p.price });
      return { product: p, status: c?.status ?? 'sem_ficha', recipeUnitCost: unitCost, calc };
    });
  }, [products, recipes, ingredients]);
  const withRecipe = rows.filter(r => r.status !== 'sem_ficha');
  const pool = all ? rows : withRecipe;
  const categories = [...new Map(pool.filter(r => categoryKey(r.product.flavor_type)).map(r => [categoryKey(r.product.flavor_type), categoryLabel(r.product.flavor_type ?? '')])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const shown = pool.filter(r => (!category || categoryKey(r.product.flavor_type) === category) && `${r.product.name} ${r.product.code ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const summary = pricingSummary(shown.map(r => r.calc));
  const selected = rows.find(r => r.product.id === selectedId);

  const done = (error: { message: string } | null) => { if (error) toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }); else onChanged(); return !error; };
  const saveField = async (p: PricingProduct, field: ProductField, input: HTMLInputElement) => {
    const current = p[field];
    const empty = input.value.trim() === '';
    const value = field === 'factory_price' && empty ? null : field === 'price' || field === 'factory_price' ? parsePriceInput(input.value) : parseUnitCostInput(input.value);
    if (value === null && !(field === 'factory_price' && empty)) {
      input.value = current === null ? '' : plain(Number(current));
      toast({ title: 'Valor inválido', description: 'Digite só o número, por exemplo 4,26. O valor anterior foi mantido.', variant: 'destructive' });
      return;
    }
    if (value === (current === null ? null : Number(current))) return;
    done((await supabase.from('crm_products').update({ [field]: value }).eq('id', p.id)).error);
  };
  const applyPrice = async (p: PricingProduct, field: 'price' | 'factory_price', value: number) => {
    if (done((await supabase.from('crm_products').update({ [field]: value }).eq('id', p.id)).error)) toast({ title: field === 'price' ? 'Preço de balcão atualizado' : 'Preço da fábrica atualizado', description: `${p.name}: ${money(value)}` });
  };
  const saveIngredientPrice = async (i: Ingredient, input: HTMLInputElement) => {
    const cost = parsePriceInput(input.value);
    if (cost === null) { input.value = plain(Number(i.package_cost)); toast({ title: 'Preço inválido', description: 'Digite só o valor, por exemplo 12,50. O preço anterior foi mantido.', variant: 'destructive' }); return; }
    if (cost !== Number(i.package_cost)) done((await supabase.from('factory_ingredients').update({ package_cost: cost }).eq('id', i.id)).error);
  };

  const cell = (p: PricingProduct, field: ProductField, label: string, width = 'w-24') => (
    <Input readOnly={readOnly} key={`${p.id}${field}${p[field] ?? ''}`} className={`ml-auto h-8 ${width} text-right`} inputMode="decimal" placeholder={field === 'factory_price' ? 'definir' : undefined}
      aria-label={`${label} de ${p.name}`} defaultValue={p[field] === null ? '' : plain(Number(p[field]))} onBlur={readOnly ? undefined : (e => void saveField(p, field, e.target))} />
  );
  const badge = (pct: number | null, level: MarginLevel | null) => (pct === null || !level ? <span className="text-muted-foreground">—</span> : <Badge className={levelClass[level]}>{num(pct)}%</Badge>);

  const breakdown = useMemo(() => {
    if (!selected) return null;
    const recipe = recipes.find(r => r.product_id === selected.product.id);
    if (!recipe) return null;
    const cost = recipeCost(recipe, ingredients);
    const perSale = Number(selected.product.cookies_per_package || 1) / (cost.goodYield || 1);
    const byId = new Map(ingredients.map(i => [i.id, i]));
    const lines = expandPreparations(recipe.items, ingredients, prepItems).flatMap(it => {
      const ing = byId.get(it.ingredient_id);
      return ing ? [{ ing, quantity: Number(it.quantity) * perSale, cost: ingredientCostPerUnit(ing) * Number(it.quantity) * perSale }] : [];
    }).sort((a, b) => b.cost - a.cost);
    const total = lines.reduce((s, l) => s + l.cost, 0);
    return { lines, total, other: (cost.labor + cost.overhead) * perSale };
  }, [selected, recipes, ingredients, prepItems]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Da compra do insumo ao preço de balcão em uma tela só. Mude um preço e veja na hora a margem da fábrica e o CMV da loja. Nada aqui gera lançamento financeiro.</p>

      <MarginAlerts rows={rows.map(r => ({ id: r.product.id, name: r.product.name, calc: r.calc }))} onSelect={id => setParam('produto', id)} />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Margem média da fábrica</p><p className="text-lg font-bold">{summary.factoryMarginAvg === null ? '—' : `${num(summary.factoryMarginAvg)}%`}</p><p className="text-xs text-muted-foreground">{summary.factoryPriced} produto(s) com preço da fábrica</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">CMV médio da loja</p><p className="text-lg font-bold">{summary.cmvAvg === null ? '—' : `${num(summary.cmvAvg)}%`}</p><p className="text-xs text-muted-foreground">{summary.storePriced} produto(s) com preço de balcão</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Fábrica abaixo de {FACTORY_MIN_MARGIN_PCT}%</p><p className={`text-lg font-bold ${summary.factoryLow ? 'text-destructive' : ''}`}>{summary.factoryLow}</p><p className="text-xs text-muted-foreground">{summary.withoutFactoryPrice} sem preço da fábrica</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Loja com margem abaixo de {HEALTHY_MARGIN_PCT}%</p><p className={`text-lg font-bold ${summary.storeBelowHealthy ? 'text-destructive' : ''}`}>{summary.storeBelowHealthy}</p></CardContent></Card>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div><Label htmlFor="preco-busca">Buscar produto</Label><Input id="preco-busca" className="w-52" placeholder="Nome ou código" value={search} onChange={e => setParam('busca', e.target.value)} /></div>
        <div><Label>Categoria</Label>
          <Select value={category || 'todas'} onValueChange={v => setParam('categoria', v === 'todas' ? '' : v)}><SelectTrigger className="w-48" aria-label="Categoria"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todas">Todas</SelectItem>{categories.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>Produtos</Label>
          <Select value={all ? 'todos' : 'ficha'} onValueChange={v => setParam('todos', v === 'todos' ? '1' : '')}><SelectTrigger className="w-44" aria-label="Produtos mostrados"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="ficha">Com ficha técnica</SelectItem><SelectItem value="todos">Todos</SelectItem></SelectContent></Select></div>
        <div><Label htmlFor="preco-margem">Margem desejada da fábrica (%)</Label><Input id="preco-margem" className="w-44" inputMode="decimal" placeholder="ex.: 35" value={targetMarginText} onChange={e => setParam('margem', e.target.value)} /></div>
        <div><Label htmlFor="preco-cmv">CMV desejado da loja (%)</Label><Input id="preco-cmv" className="w-44" inputMode="decimal" placeholder="ex.: 25" value={targetCmvText} onChange={e => setParam('cmv', e.target.value)} /></div>
        <BulkRepriceDialog rows={pool.map(r => ({ product: r.product, recipeUnitCost: r.recipeUnitCost, category: categoryKey(r.product.flavor_type) }))} categories={categories} defaultMargin={targetMarginText} defaultCmv={targetCmvText} defaultCategory={category} onChanged={onChanged} />
        <PricingSheetImport ingredients={ingredients} preparationItems={prepItems} products={products} recipes={recipes} onChanged={onChanged} />
      </div>

      <div className="overflow-x-auto rounded-2xl border">
        <Table className="min-w-[72rem]">
          <TableHeader>
            <TableRow><TableHead /><TableHead colSpan={5} className="border-l text-center">Fábrica</TableHead><TableHead colSpan={6} className="border-l text-center">Loja</TableHead></TableRow>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead className="border-l text-right">Custo da ficha</TableHead><TableHead className="text-right">Emb. transporte</TableHead><TableHead className="text-right">Preço para a loja</TableHead><TableHead className="text-right">Margem</TableHead><TableHead className="text-right">Lucro</TableHead>
              <TableHead className="border-l text-right">Finalização</TableHead><TableHead className="text-right">Emb. individual</TableHead><TableHead className="text-right">Custo na vitrine</TableHead><TableHead className="text-right">Preço de balcão</TableHead><TableHead className="text-right">CMV</TableHead><TableHead className="text-right">Lucro</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>{shown.map(({ product: p, status, recipeUnitCost, calc }) => {
            const factorySuggestion = priceForMargin(calc.factoryCost, targetMargin);
            const storeSuggestion = priceForCmv(calc.storeCost, targetCmv);
            return <TableRow key={p.id} data-state={p.id === selectedId ? 'selected' : undefined}>
              <TableCell><button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => setParam('produto', p.id === selectedId ? '' : p.id)}>{p.name}</button>
                <span className="block text-xs text-muted-foreground">{p.flavor_type ? categoryLabel(p.flavor_type) : 'Sem categoria'}{status !== 'pronta' && ` · ${status === 'incompleta' ? 'ficha incompleta' : 'sem ficha'}`}</span></TableCell>
              <TableCell className="border-l text-right">{recipeUnitCost === null ? '—' : money(recipeUnitCost, 4)}</TableCell>
              <TableCell className="text-right">{cell(p, 'transport_pack_cost', 'Embalagem de transporte', 'w-20')}</TableCell>
              <TableCell className="text-right">{cell(p, 'factory_price', 'Preço para a loja')}
                {targetMarginText && factorySuggestion !== null && factorySuggestion !== calc.factoryPrice && <span className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">sugerido {money(factorySuggestion)}<Button mutation size="sm" variant="outline" className="h-6 px-2 text-xs" aria-label={`Aplicar preço da fábrica sugerido em ${p.name}`} onClick={() => void applyPrice(p, 'factory_price', factorySuggestion)}>Aplicar</Button></span>}</TableCell>
              <TableCell className="text-right">{badge(calc.factoryMarginPct, calc.factoryLevel)}</TableCell>
              <TableCell className="text-right">{calc.factoryProfit === null ? '—' : money(calc.factoryProfit)}</TableCell>
              <TableCell className="border-l text-right">{cell(p, 'store_finish_cost', 'Finalização na loja', 'w-20')}</TableCell>
              <TableCell className="text-right">{cell(p, 'store_pack_cost', 'Embalagem individual', 'w-20')}</TableCell>
              <TableCell className="text-right">{calc.storeCost === null ? '—' : money(calc.storeCost, 4)}{calc.storeCost !== null && calc.storeBase === 'custo' && <span className="block text-xs text-muted-foreground">a custo da fábrica</span>}</TableCell>
              <TableCell className="text-right">{cell(p, 'price', 'Preço de balcão')}
                {targetCmvText && storeSuggestion !== null && storeSuggestion !== calc.price && <span className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">sugerido {money(storeSuggestion)}<Button mutation size="sm" variant="outline" className="h-6 px-2 text-xs" aria-label={`Aplicar preço de balcão sugerido em ${p.name}`} onClick={() => void applyPrice(p, 'price', storeSuggestion)}>Aplicar</Button></span>}</TableCell>
              <TableCell className="text-right">{badge(calc.cmvPct, calc.storeLevel)}</TableCell>
              <TableCell className="text-right">{calc.storeProfit === null ? '—' : money(calc.storeProfit)}</TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
        {!shown.length && <p className="p-4 text-sm text-muted-foreground">Nenhum produto com esse filtro.</p>}
      </div>
      <p className="text-xs text-muted-foreground">Margem da fábrica = (preço para a loja − custo da ficha − embalagem de transporte) ÷ preço para a loja: verde a partir de {FACTORY_HEALTHY_MARGIN_PCT}%, amarelo de {FACTORY_MIN_MARGIN_PCT}% a {FACTORY_HEALTHY_MARGIN_PCT}%, vermelho abaixo. CMV = custo na vitrine ÷ preço de balcão: verde quando a margem da loja é de {HEALTHY_MARGIN_PCT}% ou mais. Sem preço da fábrica, a loja é calculada a custo da fábrica. Clique no produto para ver e ajustar os insumos.</p>

      <ChannelMarginPanel products={shown.map(r => ({ id: r.product.id, name: r.product.name, storeCost: r.calc.storeCost, price: r.calc.price }))} />

      {selected && <div className="space-y-3">
        <div><div className="flex flex-wrap items-center gap-2"><h2 className="font-heading text-lg font-semibold">De onde vem o custo de {selected.product.name}</h2><PriceHistoryDialog entity="produto" entityId={selected.product.id} name={selected.product.name} /></div><p className="text-sm text-muted-foreground">Insumos comprados que entram em uma unidade, já contando massas e recheios. Mudar o preço aqui recalcula todos os produtos que usam o insumo.</p></div>
        {!breakdown?.lines.length ? <p className="text-sm text-muted-foreground">Este produto ainda não tem ficha técnica com insumos. Monte a ficha em Produção › Fichas técnicas.</p> : <div className="overflow-x-auto rounded-2xl border"><Table>
          <TableHeader><TableRow><TableHead>Insumo</TableHead><TableHead className="text-right">Quantidade por unidade</TableHead><TableHead className="text-right">Embalagem</TableHead><TableHead className="text-right">Preço da embalagem</TableHead><TableHead className="text-right">Custo no produto</TableHead><TableHead className="text-right">Peso no custo</TableHead></TableRow></TableHeader>
          <TableBody>{breakdown.lines.map(({ ing, quantity, cost }) => <TableRow key={ing.id}>
            <TableCell>{ing.name}{ing.kind !== 'preparo' && <PriceHistoryDialog entity="ingrediente" entityId={ing.id} name={ing.name} />}</TableCell>
            <TableCell className="text-right">{num(quantity, 2)} {ing.unit}</TableCell>
            <TableCell className="text-right">{num(Number(ing.package_size), 0)} {ing.unit}</TableCell>
            <TableCell className="text-right">{ing.kind === 'preparo' ? money(Number(ing.package_cost)) : <Input readOnly={readOnly} key={`${ing.id}${ing.package_cost}`} className="ml-auto h-8 w-28 text-right" inputMode="decimal" aria-label={`Preço da embalagem de ${ing.name}`} defaultValue={plain(Number(ing.package_cost))} onBlur={readOnly ? undefined : (e => void saveIngredientPrice(ing, e.target))} />}</TableCell>
            <TableCell className="text-right">{money(cost, 4)}</TableCell>
            <TableCell className="text-right">{breakdown.total > 0 ? `${num((cost / breakdown.total) * 100)}%` : '—'}</TableCell>
          </TableRow>)}</TableBody></Table></div>}
        {breakdown && breakdown.other > 0 && <p className="text-xs text-muted-foreground">Mão de obra e custos indiretos da ficha somam mais {money(breakdown.other, 4)} por unidade.</p>}
      </div>}
    </div>
  );
}
