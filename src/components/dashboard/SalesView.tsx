import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, Percent, Receipt, ShoppingBag, Store, TrendingUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { toLocalISODate } from '@/lib/utils';
import { compactBRL } from '@/lib/dashboardView';
import { marginLevel, type Ingredient, type PreparationItem, type Recipe } from '@/lib/factoryRules';
import { abcCurve, flavorRanking, type SoldItem, type SoldOption } from '@/lib/itemSalesRules';
import { itemsMargin, mergeItemReports, monthsInPeriod, productStoreCosts, salesSummary, type CostProduct, type SalesSummary } from '@/lib/salesDashboard';
import { Kpi } from './ExecutiveView';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const int = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const monthLabel = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

type ItemReport = { unit_id: string; month: string; items: SoldItem[] | null; options: SoldOption[] | null };
type Costs = ReturnType<typeof productStoreCosts>;

export interface SalesViewProps {
  from: string; to: string; periodLabel: string;
  unitId?: string;
  units: { id: string; name: string }[];
  /** Muda quando o operador clica em Atualizar: refaz as leituras. */
  refreshKey: number | null;
}

function ShareBars({ rows, empty }: { rows: { name: string; gross: number; sharePct: number; orders?: number }[]; empty: string }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="truncate text-xs font-medium text-card-foreground" title={r.name}>{r.name}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {brl(r.gross)} <span className="opacity-60">· {pct(r.sharePct)}{r.orders !== undefined ? ` · ${int(r.orders)} ped.` : ''}</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted/40"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(r.sharePct, 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Aba Vendas do Dashboard: vendas importadas da Saipos e relatórios de itens. Só leitura; não lança no financeiro. */
export function SalesView({ from, to, periodLabel, unitId, units, refreshKey }: SalesViewProps) {
  const today = toLocalISODate(new Date());
  // Período em andamento compara só os dias já passados com o mesmo número de dias anteriores.
  const until = to > today && from <= today ? today : to;
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [reports, setReports] = useState<ItemReport[]>([]);
  /** null = ainda não carregados: não dá para dizer que os nomes não batem. */
  const [costs, setCosts] = useState<Costs | null>(null);
  const [costsFailed, setCostsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [costsAttempt, setCostsAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    (async () => {
      let items = supabase.from('store_item_reports').select('unit_id,month,items,options')
        .gte('month', `${from.slice(0, 7)}-01`).lte('month', `${until.slice(0, 7)}-01`).order('month').order('unit_id');
      if (unitId) items = items.eq('unit_id', unitId);
      const [s, r] = await Promise.all([
        supabase.rpc('sales_dashboard', unitId ? { p_from: from, p_to: until, p_unit: unitId } : { p_from: from, p_to: until }),
        items,
      ]);
      if (!alive) return;
      const failed = s.error ?? r.error;
      if (failed) {
        setError(/sales_dashboard/.test(failed.message) ? 'A consulta de vendas ainda não existe neste banco. Rode o script scripts/producao/19-dashboard-vendas.sql.' : failed.message);
        setSales(null); setReports([]);
      } else {
        setSales(salesSummary(s.data)); setReports((r.data ?? []) as unknown as ItemReport[]);
      }
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [from, until, unitId, refreshKey, attempt]);

  useEffect(() => {
    let alive = true;
    setCostsFailed(false);
    (async () => {
      const [p, rc, ing, prep] = await Promise.all([
        supabase.from('crm_products').select('id,name,code,cookies_per_package,price,factory_price,transport_pack_cost,store_finish_cost,store_pack_cost').eq('active', true),
        supabase.from('factory_recipes').select('product_id,yield_units,labor_cost,overhead_cost,loss_pct,factory_recipe_items(ingredient_id,quantity)'),
        supabase.from('factory_ingredients').select('id,name,unit,package_size,package_cost,loss_pct,kind').eq('active', true),
        supabase.from('factory_preparation_items').select('preparation_id,ingredient_id,quantity'),
      ]);
      if (!alive) return;
      if (p.error || rc.error || ing.error || prep.error) { setCostsFailed(true); return; }
      const recipes = ((rc.data ?? []) as unknown as (Omit<Recipe, 'items'> & { factory_recipe_items: Recipe['items'] })[]).map(({ factory_recipe_items, ...r }) => ({ ...r, items: factory_recipe_items ?? [] }));
      setCosts(productStoreCosts((p.data ?? []) as CostProduct[], recipes, (ing.data ?? []) as Ingredient[], (prep.data ?? []) as PreparationItem[]));
    })();
    return () => { alive = false; };
  }, [refreshKey, costsAttempt]);

  const merged = useMemo(() => mergeItemReports(reports), [reports]);
  const top = useMemo(() => abcCurve(merged.items).slice(0, 10), [merged]);
  const flavors = useMemo(() => flavorRanking(merged.options).slice(0, 10), [merged]);
  const margin = useMemo(() => itemsMargin(merged.items, costs ?? []), [merged, costs]);
  const itemMonths = [...new Set(reports.map((r) => r.month.slice(0, 7)))].sort();
  const missingMonths = monthsInPeriod(from, until).filter((m) => !itemMonths.includes(m));
  const unitName = (id: string | null) => units.find((u) => u.id === id)?.name ?? 'Sem loja';
  const itemsScope = itemMonths.length ? `Meses inteiros: ${itemMonths.map(monthLabel).join(', ')}` : '';

  if (loading) {
    return (
      <div role="status" className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 2xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        <span className="sr-only">Carregando vendas…</span>
      </div>
    );
  }
  if (error) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="space-y-2 text-xs">
          <p>Não foi possível carregar as vendas: {error}</p>
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setAttempt((n) => n + 1)}>Tentar novamente</Button>
        </AlertDescription>
      </Alert>
    );
  }

  const hasOrders = !!sales && sales.orders > 0;
  const hasItems = merged.items.length > 0;
  const importLinks = (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
      <Link to="/vendas-lojas" className="inline-flex items-center gap-1 text-primary hover:underline">Importar vendas da Saipos <ArrowRight className="h-3 w-3" /></Link>
      <Link to="/vendas-lojas/itens" className="inline-flex items-center gap-1 text-primary hover:underline">Salvar relatório de itens vendidos <ArrowRight className="h-3 w-3" /></Link>
    </div>
  );

  if (!hasOrders && !hasItems) {
    return (
      <Card className="rounded-2xl border-border shadow-card" data-testid="sales-empty">
        <CardContent className="space-y-3 p-6">
          <p className="font-heading text-base font-semibold">Ainda não há vendas importadas para {periodLabel}{unitId ? ` em ${unitName(unitId)}` : ''}</p>
          <p className="text-sm text-muted-foreground">
            Esta aba mostra faturamento, pedidos, ticket médio, canais e produtos a partir dos relatórios da Saipos.
            Importe o relatório de vendas (uma linha por pedido) e salve o relatório de itens vendidos de cada loja e mês.
          </p>
          {importLinks}
        </CardContent>
      </Card>
    );
  }

  const s = sales!;
  const marginTone = margin.marginPct === null ? 'neutral' : ({ boa: 'good', atencao: 'warn', baixa: 'bad' } as const)[marginLevel(margin.marginPct)];
  return (
    <div className="space-y-4">
      {hasOrders && !unitId && s.byUnit.length > 1 && (
        <Card className="rounded-2xl border-border shadow-card"><CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Comparativo entre lojas</CardTitle></CardHeader>
          <CardContent className="p-4 pt-2"><ShareBars rows={s.byUnit.map((u) => ({ name: unitName(u.unitId), gross: u.gross, sharePct: u.sharePct, orders: u.orders }))} empty="" /></CardContent></Card>
      )}

      <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 2xl:grid-cols-5">
        <Kpi title="Faturamento" icon={TrendingUp} value={hasOrders ? brl(s.gross) : '—'}
          tone={s.variationPct === null ? 'neutral' : s.variationPct >= 0 ? 'good' : 'bad'}
          hint={!hasOrders ? 'Sem vendas por pedido importadas' : s.variationPct === null ? 'Sem vendas no período anterior para comparar' : `${s.variationPct >= 0 ? '+' : ''}${pct(s.variationPct)} contra o período anterior de mesmo tamanho`} />
        <Kpi title="Pedidos" icon={Receipt} value={hasOrders ? int(s.orders) : '—'}
          hint={hasOrders ? `${s.dailyAverage !== null ? `${brl(s.dailyAverage)} por dia com venda` : ''}${s.cancelledOrders ? ` · ${int(s.cancelledOrders)} cancelado${s.cancelledOrders > 1 ? 's' : ''} fora da conta` : ''}` : 'Sem vendas por pedido importadas'} />
        <Kpi title="Ticket médio" icon={ShoppingBag} value={s.ticket !== null ? brl(s.ticket) : '—'}
          hint={hasOrders ? `Descontos ${brl(s.discount)} · entrega ${brl(s.deliveryFee)}` : 'Faturamento ÷ pedidos'} />
        <Kpi title="Canal líder" icon={Store} value={s.leader ? s.leader.name : '—'}
          hint={s.leader ? `${pct(s.leader.sharePct)} do faturamento · ${int(s.leader.orders)} pedidos` : 'Sem vendas por pedido importadas'} />
        <Kpi title="Margem bruta estimada" icon={Percent} value={margin.marginPct !== null ? pct(margin.marginPct) : '—'} tone={marginTone}
          hint={margin.marginPct !== null ? `Custo ligado a ${pct(margin.coveragePct)} do faturamento de itens · lucro bruto ${brl(margin.profit)}` : !hasItems ? 'Depende do relatório de itens vendidos' : costsFailed ? 'Os custos dos produtos não carregaram' : costs === null ? 'Carregando custos…' : 'Nenhum item vendido tem o mesmo nome de um produto com custo'}>
          {costsFailed && <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setCostsAttempt((n) => n + 1)}>Tentar novamente</Button>}
        </Kpi>
      </div>

      {hasOrders && (
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Faturamento por dia</CardTitle></CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="sr-only">
              <table>
                <caption>Faturamento por dia</caption>
                <thead><tr><th scope="col">Dia</th><th scope="col">Faturamento</th><th scope="col">Pedidos</th></tr></thead>
                <tbody>{s.byDay.map((d) => <tr key={d.day}><th scope="row">{dm(d.day)}</th><td>{brl(d.gross)}</td><td>{int(d.orders)}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="h-56" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={s.byDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="day" tickFormatter={dm} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" minTickGap={16} />
                  <YAxis tickFormatter={compactBRL} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={64} />
                  <RTooltip labelFormatter={(d) => dm(String(d))} formatter={(v: number, _n, p) => [`${brl(v)} · ${int(p.payload.orders)} pedidos`, 'Faturamento']}
                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                  <Area type="monotone" dataKey="gross" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" strokeWidth={2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {hasOrders && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl border-border shadow-card"><CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Vendas por canal</CardTitle></CardHeader>
            <CardContent className="p-4 pt-2"><ShareBars rows={s.byChannel} empty="Sem canal informado" /></CardContent></Card>
          <Card className="rounded-2xl border-border shadow-card"><CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Formas de pagamento</CardTitle></CardHeader>
            <CardContent className="p-4 pt-2"><ShareBars rows={s.byPayment} empty="Sem forma de pagamento informada" /></CardContent></Card>
        </div>
      )}

      {hasItems ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl border-border shadow-card">
            <CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Produtos que mais faturam</CardTitle><p className="text-[11px] text-muted-foreground">{itemsScope}</p></CardHeader>
            <CardContent className="p-4 pt-2"><ShareBars rows={top.map((i) => ({ name: `${i.name} (${int(i.quantity)} un.)`, gross: i.total, sharePct: i.share }))} empty="" /></CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardHeader className="p-4 pb-2"><CardTitle className="text-sm font-semibold">Sabores mais escolhidos nos combos</CardTitle><p className="text-[11px] text-muted-foreground">{itemsScope}</p></CardHeader>
            <CardContent className="p-4 pt-2">
              {flavors.length ? (
                <ol className="space-y-2">
                  {flavors.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate"><span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>{f.name}</span>
                      <span className="shrink-0 font-medium tabular-nums">{int(f.quantity)} un.</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="py-8 text-center text-sm text-muted-foreground">O relatório não traz escolhas de sabores</p>}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="rounded-2xl border-border shadow-card"><CardContent className="space-y-2 p-4">
          <p className="text-sm">Produtos, sabores e margem aparecem depois que o relatório de itens vendidos for salvo para este período.</p>
          {importLinks}
        </CardContent></Card>
      )}

      <p className="text-[11px] text-muted-foreground">
        Vendas importadas da Saipos, sem pedidos cancelados. São informativas: não criam lançamentos nem alteram o DRE.
        Frente de negócio, regime e provisionados não se aplicam a esta aba.
        {hasItems && missingMonths.length > 0 && ` Sem relatório de itens para ${missingMonths.map(monthLabel).join(', ')}.`}
        {!hasOrders && ' Sem vendas por pedido importadas neste período.'}
        {' '}A margem considera o custo do produto na loja, sem taxas de iFood, cartão e impostos.
      </p>
    </div>
  );
}
