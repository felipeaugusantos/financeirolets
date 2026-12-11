import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { areaForPath, migrateLegacyUrl, operationAreas, tabUrl } from '@/lib/factoryAreas';
import { useSupabaseCrud } from '@/hooks/useSupabaseCrud';
import type { Tables } from '@/integrations/supabase/types';
import { CrmOrders } from '@/components/crm/CrmOrders';
import { CrmProducts } from '@/components/crm/CrmProducts';
import { DeliveryCouriers } from '@/components/delivery/DeliveryCouriers';
import { FactoryBatches } from '@/components/factory/FactoryBatches';
import { RecipeCatalog } from '@/components/factory/RecipeCatalog';
import { PurchaseOrders } from '@/components/factory/PurchaseOrders';
import { PurchaseCostProposals } from '@/components/factory/PurchaseCostProposals';
import { FactoryStock } from '@/components/factory/FactoryStock';
import { ProductStock } from '@/components/factory/ProductStock';
import { StoreTransfers } from '@/components/factory/StoreTransfers';
import { Preparations } from '@/components/factory/Preparations';
import { PricingPanel } from '@/components/factory/PricingPanel';
import { PriceChangeReport } from '@/components/factory/PriceChangeReport';
import { ChefHat, FileDown, Package, Plus, Trash2, Truck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { CostIngredient } from '@/lib/purchaseOrderRules';
import { ordersDemand, purchaseToIngredient, ingredientCostPerUnit, parsePriceInput, parsePackageSizeInput, productionPlan, recipeCost, expandPreparations, withPreparationCosts, type Ingredient, type PreparationItem, type Recipe } from '@/lib/factoryRules';

const money = (v: number, d = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
type Row = { id: string; name: string };
type ProductRow = Row & { code: string | null; cookies_per_package: number; price: number; flavor_type: string | null; factory_price: number | null; transport_pack_cost: number; store_finish_cost: number; store_pack_cost: number };
type RecipeRow = { id: string; product_id: string; yield_units: number; labor_cost: number; overhead_cost: number; loss_pct: number; factory_recipe_items: { id: string; ingredient_id: string; quantity: number }[] };

export default function Factory() {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const area = areaForPath(location.pathname) ?? operationAreas[0];
  const tab = location.pathname.split('/')[2] || area.tabs[0].key;
  const AreaIcon = area.key === 'suprimentos' ? Package : area.key === 'logistica' ? Truck : ChefHat;
  const companies = useSupabaseCrud<Tables<'crm_companies'>>('crm_companies');
  const [ingredients, setIngredients] = useState<(Ingredient & { kind: string; min_stock: number })[]>([]);
  const [prepItems, setPrepItems] = useState<(PreparationItem & { id: string })[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [units, setUnits] = useState<Row[]>([]);
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [date, setDate] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA'); });
  const [forecasts, setForecasts] = useState<{ id: string; unit_id: string; product_id: string; quantity: number }[]>([]);
  const [newIng, setNewIng] = useState({ name: '', unit: 'g', package_size: '1000', package_cost: '', kind: 'ingrediente' });
  const [productId, setProductId] = useState('');
  const recipeDetail = useRef<HTMLDivElement>(null);
  // No celular as abas ficam em uma linha que rola para o lado; a aba aberta precisa estar à vista.
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsRef.current?.querySelector('[data-state="active"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [tab, area.key]);
  const openRecipe = (id: string) => { setProductId(id); requestAnimationFrame(() => recipeDetail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  type Payable = { id: string; description: string; amount: number; competence_date: string; status: string; categories: { name: string } | null; partners: { name: string } | null };
  const [payables, setPayables] = useState<Payable[]>([]);
  const [buyFor, setBuyFor] = useState<Ingredient | null>(null);
  const [buy, setBuy] = useState({ tx: '', qty: '' });
  const [linked, setLinked] = useState<Record<string, { tx: string | null; date: string | null }>>({});
  useEffect(() => {
    const since = new Date(); since.setMonth(since.getMonth() - 3);
    supabase.from('transactions').select('id,description,amount,competence_date,status,categories(name),partners(name)').eq('type', 'despesa').neq('status', 'cancelado')
      .gte('competence_date', since.toLocaleDateString('en-CA')).order('competence_date', { ascending: false }).limit(1000)
      .then(({ data }) => setPayables(((data ?? []) as unknown as Payable[]).filter(t => /mat[eé]ria|embalag|insumo|ingred/i.test(t.categories?.name ?? ''))));
  }, []);
  const monthStart = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const realMonth = payables.filter(p => p.competence_date.startsWith(monthStart)).reduce((s, p) => s + Number(p.amount), 0);
  const registerPurchase = async () => {
    const tx = payables.find(p => p.id === buy.tx); const calc = tx && purchaseToIngredient(Number(tx.amount), Number(buy.qty));
    if (!buyFor || !tx || !calc) { toast({ title: 'Escolha a conta e a quantidade comprada', variant: 'destructive' }); return; }
    const { error } = await supabase.from('factory_ingredients').update({ package_size: calc.package_size, package_cost: calc.package_cost, last_purchase_tx_id: tx.id, last_purchase_date: tx.competence_date }).eq('id', buyFor.id);
    if (fail(error)) { toast({ title: 'Custo atualizado pela compra', description: `${money(calc.costPerUnit, 4)} por ${buyFor.unit}` }); setBuyFor(null); setBuy({ tx: '', qty: '' }); void load(); }
  };

  const fail = (e: { message: string } | null) => { if (e) toast({ title: 'Não foi possível salvar', description: e.message, variant: 'destructive' }); return !e; };
  const load = useCallback(async () => {
    const [i, p, u, r, pi] = await Promise.all([
      supabase.from('factory_ingredients').select('id,name,unit,package_size,package_cost,last_purchase_tx_id,last_purchase_date,last_purchase_order_id,loss_pct,kind,min_stock').eq('active', true).order('name'),
      supabase.from('crm_products').select('id,name,code,cookies_per_package,price,flavor_type,factory_price,transport_pack_cost,store_finish_cost,store_pack_cost').eq('active', true).order('name'),
      supabase.from('units').select('id,name').eq('active', true).order('name'),
      supabase.from('factory_recipes').select('id,product_id,yield_units,labor_cost,overhead_cost,loss_pct,factory_recipe_items(id,ingredient_id,quantity)'),
      supabase.from('factory_preparation_items').select('id,preparation_id,ingredient_id,quantity').order('created_at'),
    ]);
    setPrepItems(pi.data ?? []); setIngredients(withPreparationCosts(i.data ?? [], pi.data ?? [])); setLinked(Object.fromEntries((i.data ?? []).map(x => [x.id, { tx: x.last_purchase_tx_id, date: x.last_purchase_date }]))); setProducts(p.data ?? []); setUnits(u.data ?? []); setRecipes((r.data ?? []) as RecipeRow[]);
  }, []);
  type DemandOrder = { id: string; unit_id: string; company_id: string; delivery_date: string | null; status: string; crm_order_items: { product_id: string; packages: number; cookies_per_package: number }[] };
  const [demandOrders, setDemandOrders] = useState<DemandOrder[]>([]);
  const horizon = (() => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2); return d.toISOString().slice(0, 10); })();
  const loadDemand = useCallback(async () => {
    const { data } = await supabase.from('crm_orders').select('id,unit_id,company_id,delivery_date,status,crm_order_items(product_id,packages,cookies_per_package)')
      .eq('active', true).in('status', ['pendente', 'em_producao']).gte('delivery_date', date).lte('delivery_date', horizon).order('delivery_date');
    setDemandOrders((data ?? []) as DemandOrder[]);
  }, [date, horizon]);
  useEffect(() => { void loadDemand(); }, [loadDemand]);
  const demand = useMemo(() => ordersDemand(demandOrders.map(o => ({ unit_id: o.unit_id, items: o.crm_order_items }))), [demandOrders]);
  const startProduction = async () => {
    const ids = demandOrders.filter(o => o.status === 'pendente').map(o => o.id);
    if (!ids.length) return;
    if (fail((await supabase.from('crm_orders').update({ status: 'em_producao' }).in('id', ids)).error)) { toast({ title: `${ids.length} pedido(s) em produção` }); void loadDemand(); }
  };
  const printRomaneio = async () => {
    const { data, error } = await supabase.from('crm_orders').select('id,unit_id,company_id,delivery_date,crm_order_items(product_id,packages,cookies_per_package)')
      .eq('active', true).in('status', ['pendente', 'em_producao', 'enviado']).eq('delivery_date', date);
    if (!fail(error)) return;
    const rows = (data ?? []) as { id: string; unit_id: string; company_id: string; delivery_date: string | null; crm_order_items: { product_id: string; packages: number; cookies_per_package: number }[] }[];
    if (!rows.length) { toast({ title: 'Nenhum pedido com entrega nesse dia' }); return; }
    const { buildRomaneioPdf } = await import('@/lib/romaneioPdf');
    buildRomaneioPdf(date, rows.map(o => ({ id: o.id, unit: units.find(u => u.id === o.unit_id)?.name ?? 'Sem unidade', customer: companies.data.find(c => c.id === o.company_id)?.name ?? '—', deliveryDate: o.delivery_date,
      items: o.crm_order_items.map(it => ({ product: productName(it.product_id), packages: Number(it.packages), cookiesPerPackage: Number(it.cookies_per_package) })) }))).save(`romaneio-${date}.pdf`);
  };
  const loadForecasts = useCallback(async () => {
    const { data } = await supabase.from('factory_forecasts').select('id,unit_id,product_id,quantity').eq('production_date', date);
    setForecasts(data ?? []);
  }, [date]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadForecasts(); }, [loadForecasts]);

  const recipeList: Recipe[] = useMemo(() => recipes.map(r => ({ product_id: r.product_id, yield_units: r.yield_units, labor_cost: r.labor_cost, overhead_cost: r.overhead_cost, loss_pct: r.loss_pct, items: expandPreparations(r.factory_recipe_items, ingredients, prepItems) })), [recipes, ingredients, prepItems]);
  // Massas e recheios têm aba própria: não são comprados nem guardados como insumo.
  const purchased = useMemo(() => ingredients.filter(i => i.kind !== 'preparo'), [ingredients]);
  const unitCosts = useMemo(() => new Map(recipeList.map(r => [r.product_id, recipeCost(r, ingredients).perUnit])), [recipeList, ingredients]);
  const plan = useMemo(() => productionPlan([...forecasts, ...demand], recipeList, ingredients), [forecasts, demand, recipeList, ingredients]);
  const productName = (id: string) => products.find(p => p.id === id)?.name ?? '—';
  const ingById = (id: string) => ingredients.find(i => i.id === id);

  const addIngredient = async () => {
    const size = Number(newIng.package_size), cost = parsePriceInput(newIng.package_cost);
    if (!newIng.name.trim() || !(size > 0) || cost === null) { toast({ title: 'Confira nome, tamanho e preço da embalagem', variant: 'destructive' }); return; }
    if (fail((await supabase.from('factory_ingredients').insert({ name: newIng.name.trim(), unit: newIng.unit, package_size: size, package_cost: cost, kind: newIng.kind })).error)) { setNewIng({ name: '', unit: 'g', package_size: '1000', package_cost: '', kind: newIng.kind }); void load(); }
  };
  const savePrice = (i: { id: string; package_cost: number }, input: HTMLInputElement) => {
    const cost = parsePriceInput(input.value);
    if (cost === null) { input.value = String(i.package_cost); toast({ title: 'Preço inválido', description: 'Digite só o valor, por exemplo 12,50. O preço anterior foi mantido.', variant: 'destructive' }); return; }
    if (cost !== Number(i.package_cost)) void updateIngredient(i.id, { package_cost: cost });
  };
  const saveSize = (i: { id: string; package_size: number }, input: HTMLInputElement) => {
    const size = parsePackageSizeInput(input.value);
    if (size === null) { input.value = String(i.package_size); toast({ title: 'Tamanho inválido', description: 'Digite um número maior que zero, por exemplo 1000. O tamanho anterior foi mantido.', variant: 'destructive' }); return; }
    if (size !== Number(i.package_size)) void updateIngredient(i.id, { package_size: size });
  };
  const updateIngredient = async (id: string, patch: { package_cost?: number; package_size?: number; unit?: string; active?: boolean }) => { if (fail((await supabase.from('factory_ingredients').update(patch).eq('id', id)).error)) void load(); };

  const recipe = recipes.find(r => r.product_id === productId);
  const product = products.find(p => p.id === productId);
  const ensureRecipe = async () => {
    if (recipe) return recipe.id;
    const { data, error } = await supabase.from('factory_recipes').insert({ product_id: productId, yield_units: 1 }).select('id').single();
    fail(error); return data?.id;
  };
  const addItem = async (ingredient_id: string) => { const id = await ensureRecipe(); if (id && fail((await supabase.from('factory_recipe_items').insert({ recipe_id: id, ingredient_id, quantity: 0 })).error)) void load(); };
  const setItemQty = async (id: string, quantity: number) => { if (fail((await supabase.from('factory_recipe_items').update({ quantity }).eq('id', id)).error)) void load(); };
  const removeItem = async (id: string) => { if (fail((await supabase.from('factory_recipe_items').delete().eq('id', id)).error)) void load(); };
  const setRecipeField = async (patch: { labor_cost?: number; overhead_cost?: number; loss_pct?: number }) => { const id = await ensureRecipe(); if (id && fail((await supabase.from('factory_recipes').update(patch).eq('id', id)).error)) void load(); };
  const setYield = async (v: number) => { const id = await ensureRecipe(); if (id && v > 0 && fail((await supabase.from('factory_recipes').update({ yield_units: v }).eq('id', id)).error)) void load(); };

  const qty = (unit_id: string, product_id: string) => forecasts.find(f => f.unit_id === unit_id && f.product_id === product_id)?.quantity ?? 0;
  const setForecast = async (unit_id: string, product_id: string, quantity: number) => {
    if (fail((await supabase.from('factory_forecasts').upsert({ production_date: date, unit_id, product_id, quantity: Math.max(0, quantity) }, { onConflict: 'production_date,unit_id,product_id' })).error)) void loadForecasts();
  };

  // Uma aba de outra área (ou inexistente) abre na página a que pertence.
  if (!area.tabs.some(t => t.key === tab)) return <Navigate to={migrateLegacyUrl(`/fabrica/${tab}${location.search}`)} replace />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold"><AreaIcon className="h-6 w-6 text-primary" /> {area.title}</h1>
        <p className="text-sm text-muted-foreground">{area.description}</p>
      </div>
      <Tabs value={tab} onValueChange={v => navigate(tabUrl(area, v))}>
        <TabsList ref={tabsRef} className="flex h-auto w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inline-flex sm:w-auto sm:flex-wrap">{area.tabs.map(t => <TabsTrigger key={t.key} value={t.key} className="shrink-0">{t.label}</TabsTrigger>)}</TabsList>
        <TabsContent value="pedidos"><CrmOrders companies={companies.data} unitFilter="all" search="" /></TabsContent>
        <TabsContent value="produtos"><CrmProducts /></TabsContent>
        <TabsContent value="prontos"><ProductStock /></TabsContent>
        <TabsContent value="transferencias"><StoreTransfers unitCosts={unitCosts} /></TabsContent>
        <TabsContent value="entregas"><DeliveryCouriers units={units as { id: string; name: string }[]} /></TabsContent>
        <TabsContent value="fornadas"><FactoryBatches products={products} recipes={recipeList} ingredients={ingredients} plannedToday={{ date, items: plan.products.map(p => ({ product_id: p.product_id, units: p.units })) }} /></TabsContent>

        <TabsContent value="compras"><PurchaseOrders ingredients={purchased} onIngredientsChanged={() => void load()} /></TabsContent>
        <TabsContent value="estoque"><FactoryStock ingredients={purchased} onChanged={() => void load()} /></TabsContent>
        <TabsContent value="ingredientes" className="space-y-3">
          <PurchaseCostProposals ingredients={purchased as unknown as CostIngredient[]} onChanged={() => void load()} />
          <Card className="rounded-2xl"><CardContent className="p-3 text-sm"><p className="text-muted-foreground">Matéria-prima e embalagens no Contas a Pagar neste mês</p><p className="text-lg font-bold">{money(realMonth)}</p><p className="text-xs text-muted-foreground">Use "Pela conta a pagar" para atualizar o custo do ingrediente com o valor real da compra.</p></CardContent></Card>
          <div className="flex flex-wrap items-end gap-2">
            <div><Label>Ingrediente</Label><Input value={newIng.name} onChange={e => setNewIng({ ...newIng, name: e.target.value })} placeholder="Farinha de trigo" /></div>
            <div><Label>Medida</Label><Select value={newIng.unit} onValueChange={unit => setNewIng({ ...newIng, unit })}><SelectTrigger className="w-24"><SelectValue /></SelectTrigger><SelectContent>{['g', 'ml', 'un'].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Tipo</Label><Select value={newIng.kind} onValueChange={kind => setNewIng({ ...newIng, kind })}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ingrediente">Ingrediente</SelectItem><SelectItem value="embalagem">Embalagem</SelectItem></SelectContent></Select></div>
            <div><Label>Tamanho da embalagem</Label><Input type="number" className="w-36" value={newIng.package_size} onChange={e => setNewIng({ ...newIng, package_size: e.target.value })} /></div>
            <div><Label>Preço da embalagem (R$)</Label><Input className="w-36" value={newIng.package_cost} onChange={e => setNewIng({ ...newIng, package_cost: e.target.value })} /></div>
            <Button mutation onClick={addIngredient}><Plus className="mr-1 h-4 w-4" />Adicionar</Button>
          </div>
          <Table><TableHeader><TableRow><TableHead>Ingrediente</TableHead><TableHead className="text-right">Embalagem</TableHead><TableHead className="text-right">Preço</TableHead><TableHead className="text-right">Custo por medida</TableHead><TableHead>Última compra</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{purchased.map(i => <TableRow key={i.id}>
              <TableCell>{i.name}{i.kind === 'embalagem' && <Badge variant="outline" className="ml-2">Embalagem</Badge>}</TableCell><TableCell className="text-right"><span className="inline-flex items-center justify-end gap-1"><Input readOnly={readOnly} className="w-24 text-right" inputMode="decimal" aria-label={`Tamanho da embalagem de ${i.name}`} defaultValue={i.package_size} onBlur={readOnly ? undefined : (e => saveSize(i, e.target))} /><Select value={i.unit} disabled={readOnly} onValueChange={unit => unit !== i.unit && updateIngredient(i.id, { unit })}><SelectTrigger className="w-20" aria-label={`Medida de ${i.name}`}><SelectValue /></SelectTrigger><SelectContent>{[...new Set(['g', 'ml', 'un', i.unit])].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></span></TableCell>
              <TableCell className="text-right"><Input readOnly={readOnly} className="ml-auto w-28 text-right" defaultValue={i.package_cost} inputMode="decimal" aria-label={`Preço da embalagem de ${i.name}`} onBlur={readOnly ? undefined : (e => savePrice(i, e.target))} /></TableCell>
              <TableCell className="text-right">{money(ingredientCostPerUnit(i), 4)} / {i.unit}</TableCell>
              <TableCell><Button mutation size="sm" variant="outline" onClick={() => setBuyFor(i)}>Pela conta a pagar</Button>{linked[i.id]?.date && <span className="block text-xs text-muted-foreground">{linked[i.id]?.date?.split('-').reverse().join('/')} · {payables.find(p => p.id === linked[i.id]?.tx)?.description ?? 'conta vinculada'}</span>}</TableCell>
              <TableCell><Button mutation size="icon" variant="ghost" aria-label="Arquivar" onClick={() => updateIngredient(i.id, { active: false })}><Trash2 className="h-4 w-4" /></Button></TableCell>
            </TableRow>)}</TableBody></Table>
        </TabsContent>

        <TabsContent value="bases"><Preparations ingredients={ingredients} items={prepItems} onChanged={() => void load()} /></TabsContent>

        <TabsContent value="alteracoes-preco"><PriceChangeReport /></TabsContent>

        <TabsContent value="precificacao"><PricingPanel products={products} recipes={recipes.map(r => ({ id: r.id, product_id: r.product_id, yield_units: r.yield_units, labor_cost: r.labor_cost, overhead_cost: r.overhead_cost, loss_pct: r.loss_pct, items: r.factory_recipe_items }))} ingredients={ingredients} prepItems={prepItems} onChanged={() => void load()} /></TabsContent>

        <TabsContent value="fichas" className="space-y-4">
          <RecipeCatalog products={products} recipes={recipes.map(r => ({ id: r.id, product_id: r.product_id, yield_units: r.yield_units, labor_cost: r.labor_cost, overhead_cost: r.overhead_cost, loss_pct: r.loss_pct, items: r.factory_recipe_items }))} ingredients={ingredients} selectedId={productId} onSelect={openRecipe} onChanged={() => void load()} />
          <div ref={recipeDetail} className="scroll-mt-4"><h2 className="font-heading text-lg font-semibold">Ficha do produto</h2><p className="text-sm text-muted-foreground">Escolha um produto na tabela acima ou na lista abaixo para montar ou ajustar a ficha.</p></div>
          <Select value={productId} onValueChange={setProductId}><SelectTrigger className="w-72"><SelectValue placeholder="Escolha o produto" /></SelectTrigger><SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
          {!products.length && <p className="text-sm text-muted-foreground">Cadastre os produtos em Produção › Produtos.</p>}
          {productId && <>
            <div className="flex flex-wrap items-end gap-4">
              <div><Label>Rendimento da receita (cookies)</Label><Input readOnly={readOnly} key={productId + (recipe?.yield_units ?? 1)} type="number" className="w-40" defaultValue={recipe?.yield_units ?? 1} onBlur={readOnly ? undefined : (e => setYield(Number(e.target.value)))} /></div>
              <div><Label>Mão de obra por receita (R$)</Label><Input readOnly={readOnly} key={'l' + productId + (recipe?.labor_cost ?? 0)} type="number" className="w-36" defaultValue={recipe?.labor_cost ?? 0} onBlur={readOnly ? undefined : (e => Number(e.target.value) !== Number(recipe?.labor_cost ?? 0) && setRecipeField({ labor_cost: Number(e.target.value) }))} /></div>
              <div><Label>Custos indiretos (gás, energia) R$</Label><Input readOnly={readOnly} key={'o' + productId + (recipe?.overhead_cost ?? 0)} type="number" className="w-36" defaultValue={recipe?.overhead_cost ?? 0} onBlur={readOnly ? undefined : (e => Number(e.target.value) !== Number(recipe?.overhead_cost ?? 0) && setRecipeField({ overhead_cost: Number(e.target.value) }))} /></div>
              <div><Label>Perda esperada (%)</Label><Input readOnly={readOnly} key={'p' + productId + (recipe?.loss_pct ?? 0)} type="number" className="w-28" defaultValue={recipe?.loss_pct ?? 0} onBlur={readOnly ? undefined : (e => Number(e.target.value) !== Number(recipe?.loss_pct ?? 0) && setRecipeField({ loss_pct: Number(e.target.value) }))} /></div>
              {recipe && product && (() => { const c = recipeCost({ product_id: productId, yield_units: recipe.yield_units, labor_cost: recipe.labor_cost, overhead_cost: recipe.overhead_cost, loss_pct: recipe.loss_pct, items: recipe.factory_recipe_items }, ingredients); const pkg = c.perUnit * product.cookies_per_package; return <>
                <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo da receita</p><p className="text-lg font-bold">{money(c.total)}</p><p className="text-xs text-muted-foreground">insumos {money(c.ingredients)} · mão de obra {money(c.labor)} · indiretos {money(c.overhead)}</p><p className="text-xs text-muted-foreground">rende {num(c.goodYield)} bons</p></CardContent></Card>
                <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo por cookie</p><p className="text-lg font-bold text-primary">{money(c.perUnit, 4)}</p></CardContent></Card>
                <Card className="rounded-2xl"><CardContent className="p-3"><p className="text-xs text-muted-foreground">Custo da embalagem ({product.cookies_per_package} un.)</p><p className="text-lg font-bold">{money(pkg)}</p>{Number(product.price) > 0 && <p className="text-xs text-muted-foreground">margem {num(((product.price - pkg) / product.price) * 100)}% sobre {money(product.price)}</p>}</CardContent></Card>
              </>; })()}
            </div>
            <Table><TableHeader><TableRow><TableHead>Ingrediente</TableHead><TableHead className="text-right">Quantidade na receita</TableHead><TableHead className="text-right">Custo</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{recipe?.factory_recipe_items.map(it => { const ing = ingById(it.ingredient_id); return <TableRow key={it.id}>
                <TableCell>{ing?.name ?? '—'}{ing?.kind === 'preparo' && <Badge variant="outline" className="ml-2">Massa ou recheio</Badge>}</TableCell>
                <TableCell className="text-right"><div className="flex items-center justify-end gap-1"><Input readOnly={readOnly} className="w-28 text-right" defaultValue={it.quantity} onBlur={readOnly ? undefined : (e => Number(e.target.value) !== Number(it.quantity) && setItemQty(it.id, Number(e.target.value)))} /><span className="text-xs text-muted-foreground">{ing?.unit}</span></div></TableCell>
                <TableCell className="text-right">{money(ing ? ingredientCostPerUnit(ing) * it.quantity : 0)}</TableCell>
                <TableCell><Button mutation size="icon" variant="ghost" aria-label="Remover" onClick={() => removeItem(it.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
              </TableRow>; })}</TableBody></Table>
            {!readOnly && <Select value="" onValueChange={addItem}><SelectTrigger className="w-72"><SelectValue placeholder="+ Adicionar ingrediente" /></SelectTrigger><SelectContent>{ingredients.filter(i => !recipe?.factory_recipe_items.some(it => it.ingredient_id === i.id)).map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}</SelectContent></Select>}
          </>}
        </TabsContent>

        <TabsContent value="producao" className="space-y-4">
          <div><Label>Dia da produção</Label><Input type="date" className="w-44" value={date} onChange={e => setDate(e.target.value)} /></div>
          <Card className="rounded-2xl"><CardHeader className="flex flex-row items-center justify-between gap-2 pb-2"><CardTitle className="text-base">Pedidos com entrega até {horizon.split('-').reverse().join('/')}</CardTitle>
            <div className="flex gap-2"><Button size="sm" variant="outline" className="gap-1" onClick={() => void printRomaneio()}><FileDown className="h-4 w-4" />Romaneio do dia</Button>{demandOrders.some(o => o.status === 'pendente') && <Button mutation size="sm" onClick={() => void startProduction()}>Iniciar produção</Button>}</div></CardHeader>
            <CardContent>{!demandOrders.length ? <p className="text-sm text-muted-foreground">Nenhum pedido pendente para esta fornada.</p> : <Table>
              <TableHeader><TableRow><TableHead>Entrega</TableHead><TableHead>Unidade</TableHead><TableHead>Produtos</TableHead><TableHead>Situação</TableHead></TableRow></TableHeader>
              <TableBody>{demandOrders.map(o => <TableRow key={o.id}><TableCell>{(o.delivery_date ?? '').split('-').reverse().join('/')}</TableCell><TableCell>{units.find(u => u.id === o.unit_id)?.name ?? '—'}</TableCell>
                <TableCell>{o.crm_order_items.length ? o.crm_order_items.map(it => `${num(it.packages)}× ${productName(it.product_id)}`).join(', ') : <Badge variant="destructive">sem produtos</Badge>}</TableCell>
                <TableCell><Badge variant={o.status === 'em_producao' ? 'default' : 'outline'}>{o.status === 'em_producao' ? 'Em produção' : 'Pendente'}</Badge></TableCell></TableRow>)}</TableBody></Table>}
              <p className="mt-2 text-xs text-muted-foreground">Esses pedidos já entram em "O que produzir" e nos ingredientes, somados à previsão das lojas abaixo.</p></CardContent></Card>
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Previsão por unidade (quantidade de cookies)</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">{!products.length ? <p className="text-sm text-muted-foreground">Cadastre os produtos em Produção › Produtos.</p> : <Table>
              <TableHeader><TableRow><TableHead>Produto</TableHead>{units.map(u => <TableHead key={u.id} className="text-right">{u.name}</TableHead>)}<TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
              <TableBody>{products.map(p => <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                {units.map(u => <TableCell key={u.id} className="text-right"><Input readOnly={readOnly} key={date + qty(u.id, p.id)} type="number" min={0} className="ml-auto w-20 text-right" defaultValue={qty(u.id, p.id) || ''} onBlur={readOnly ? undefined : (e => Number(e.target.value || 0) !== qty(u.id, p.id) && setForecast(u.id, p.id, Number(e.target.value || 0)))} /></TableCell>)}
                <TableCell className="text-right font-semibold">{num(forecasts.filter(f => f.product_id === p.id).reduce((s, f) => s + Number(f.quantity), 0))}</TableCell>
              </TableRow>)}</TableBody></Table>}</CardContent></Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">O que produzir</CardTitle></CardHeader><CardContent>
              <Table><TableHeader><TableRow><TableHead>Produto</TableHead><TableHead className="text-right">Cookies</TableHead><TableHead className="text-right">Receitas</TableHead><TableHead className="text-right">Custo</TableHead></TableRow></TableHeader>
                <TableBody>{plan.products.filter(p => p.units > 0).map(p => <TableRow key={p.product_id}><TableCell>{productName(p.product_id)} {p.missingRecipe && <Badge variant="destructive">sem ficha</Badge>}</TableCell><TableCell className="text-right">{num(p.units)}</TableCell><TableCell className="text-right">{num(p.batches)}</TableCell><TableCell className="text-right">{money(p.cost)}</TableCell></TableRow>)}</TableBody></Table>
              <p className="mt-2 text-right text-sm font-semibold">Custo total previsto: {money(plan.totalCost)}</p>
            </CardContent></Card>
            <Card className="rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base">Ingredientes a separar / comprar</CardTitle></CardHeader><CardContent>
              <Table><TableHeader><TableRow><TableHead>Ingrediente</TableHead><TableHead className="text-right">Quantidade</TableHead><TableHead className="text-right">Embalagens</TableHead><TableHead className="text-right">Custo</TableHead></TableRow></TableHeader>
                <TableBody>{plan.shopping.map(s => <TableRow key={s.ingredient_id}><TableCell>{s.name}</TableCell><TableCell className="text-right">{num(s.quantity)} {s.unit}</TableCell><TableCell className="text-right">{s.packages}</TableCell><TableCell className="text-right">{money(s.cost)}</TableCell></TableRow>)}</TableBody></Table>
            </CardContent></Card>
          </div>
        </TabsContent>
      </Tabs>
      <Dialog open={!!buyFor} onOpenChange={o => !o && setBuyFor(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Custo real de {buyFor?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div><Label>Conta a pagar da compra (últimos 3 meses)</Label>
              <Select value={buy.tx} onValueChange={tx => setBuy({ ...buy, tx })}><SelectTrigger><SelectValue placeholder="Escolha a conta" /></SelectTrigger>
                <SelectContent>{payables.map(p => <SelectItem key={p.id} value={p.id}>{p.competence_date.split('-').reverse().join('/')} · {p.partners?.name ?? p.description} · {money(Number(p.amount))}</SelectItem>)}</SelectContent></Select>
              {!payables.length && <p className="text-xs text-muted-foreground">Nenhuma conta de matéria-prima ou embalagens nos últimos 3 meses.</p>}</div>
            <div><Label>Quantidade comprada ({buyFor?.unit})</Label><Input type="number" min={0} value={buy.qty} onChange={e => setBuy({ ...buy, qty: e.target.value })} placeholder="ex.: 50000 para 50 kg" /></div>
            {(() => { const tx = payables.find(p => p.id === buy.tx); const c = tx && purchaseToIngredient(Number(tx.amount), Number(buy.qty)); return c ? <p>Novo custo: <strong>{money(c.costPerUnit, 4)} por {buyFor?.unit}</strong>. A conta a pagar não é alterada.</p> : null; })()}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setBuyFor(null)}>Voltar</Button><Button mutation onClick={() => void registerPurchase()}>Atualizar custo</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
