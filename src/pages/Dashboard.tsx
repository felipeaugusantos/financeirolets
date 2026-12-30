import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { RefreshCw, Loader2, DollarSign, TrendingUp, TrendingDown, AlertTriangle, Clock, CalendarClock, BarChart3, Info, CalendarIcon, AlignLeft, Layers, LayoutGrid } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn, toLocalISODate, parseDateUTC } from '@/lib/utils';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RTooltip, Treemap } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useDashboard } from '@/hooks/useDashboard';
import { CashForecastCard } from '@/components/dashboard/CashForecastCard';
import { ReconciliationCard } from '@/components/dashboard/ReconciliationCard';
import { ExecutiveView } from '@/components/dashboard/ExecutiveView';
import { UnitResultCard } from '@/components/dashboard/UnitResultCard';
import { SalesView } from '@/components/dashboard/SalesView';
import { useSupabaseCrud } from '@/hooks/useSupabaseCrud';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DEFAULT_VIEW, parseView, serializeView, variationTone, compactBRL, drilldownUrl, type DashboardView, type PeriodPreset } from '@/lib/dashboardView';
import type { Tables } from '@/integrations/supabase/types';

const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const MAX_BARS = 8;

/** Groups small items into "Outros" so the chart stays readable with many categories. */
function condenseBars(data: Array<{ name: string; value: number }>) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (sorted.length <= MAX_BARS) return sorted;
  const top = sorted.slice(0, MAX_BARS - 1);
  const rest = sorted.slice(MAX_BARS - 1);
  const restValue = rest.reduce((s, d) => s + d.value, 0);
  return [...top, { name: `Outros (${rest.length})`, value: restValue }];
}

function CategoryBars({
  data, emptyLabel, accent, onSelect,
}: {
  data: Array<{ name: string; value: number }>;
  emptyLabel: string;
  accent: string;
  onSelect?: (name: string) => string | undefined;
}) {
  const navigate = useNavigate();
  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
        {emptyLabel}
      </div>
    );
  }
  const items = condenseBars(data);
  const total = items.reduce((s, d) => s + d.value, 0);
  const max = Math.max(...items.map((d) => d.value), 1);
  return (
    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
      {items.map((d) => {
        const pct = total > 0 ? (d.value / total) * 100 : 0;
        const width = (d.value / max) * 100;
        const href = onSelect?.(d.name);
        return (
          <div
            key={d.name}
            className={cn('group rounded-md', href && 'cursor-pointer hover:bg-muted/40 px-1 -mx-1')}
            {...(href ? {
              role: 'link', tabIndex: 0, title: 'Ver os lançamentos desta categoria',
              onClick: () => navigate(href),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') navigate(href); },
            } : {})}
          >
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-xs font-medium text-card-foreground truncate" title={d.name}>
                {d.name}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                {fmt(d.value)} <span>· {pct.toFixed(0)}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted/40 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${width}%`, background: accent }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

type ChartMode = 'bars' | 'stacked' | 'treemap';

function ChartModeToggle({ value, onChange }: { value: ChartMode; onChange: (v: ChartMode) => void }) {
  return (
    <ToggleGroup
      type="single"
      size="sm"
      value={value}
      onValueChange={(v) => v && onChange(v as ChartMode)}
      className="h-7"
    >
      <ToggleGroupItem value="bars" aria-label="Barras horizontais" className="relative h-7 w-7 p-0 after:absolute after:inset-x-0 after:-inset-y-2" title="Barras horizontais">
        <AlignLeft className="h-3.5 w-3.5" />
      </ToggleGroupItem>
      <ToggleGroupItem value="stacked" aria-label="Barra empilhada" className="relative h-7 w-7 p-0 after:absolute after:inset-x-0 after:-inset-y-2" title="Barra empilhada">
        <Layers className="h-3.5 w-3.5" />
      </ToggleGroupItem>
      <ToggleGroupItem value="treemap" aria-label="Treemap" className="relative h-7 w-7 p-0 after:absolute after:inset-x-0 after:-inset-y-2" title="Treemap">
        <LayoutGrid className="h-3.5 w-3.5" />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

/** Atributos de um elemento que abre os lançamentos da categoria, por clique ou Enter. */
function useDrillLink(onSelect?: (name: string) => string | undefined) {
  const navigate = useNavigate();
  return (name: string) => {
    const href = onSelect?.(name);
    if (!href) return undefined;
    return {
      role: 'link', tabIndex: 0,
      onClick: () => navigate(href),
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') navigate(href); },
    };
  };
}

function StackedBar({ data, total, onSelect }: { data: Array<{ name: string; value: number }>; total: number; onSelect?: (name: string) => string | undefined }) {
  const drillLink = useDrillLink(onSelect);
  return (
    <div className="space-y-3">
      <div className="flex h-8 w-full overflow-hidden rounded-lg border border-border">
        {data.map((d, i) => {
          const pct = total > 0 ? (d.value / total) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={d.name}
              className={cn('h-full transition-all hover:opacity-80', drillLink(d.name) && 'cursor-pointer')}
              onClick={drillLink(d.name)?.onClick}
              style={{ width: `${pct}%`, background: PIE_COLORS[i % PIE_COLORS.length] }}
              title={`${d.name}: ${fmt(d.value)} (${pct.toFixed(1)}%)`}
            />
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 max-h-64 overflow-y-auto pr-1">
        {data.map((d, i) => {
          const pct = total > 0 ? (d.value / total) * 100 : 0;
          const link = drillLink(d.name);
          return (
            <div
              key={d.name} {...link}
              className={cn('flex items-center gap-2 text-[11px]', link && 'cursor-pointer rounded-md hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
            >
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
              <span className="truncate flex-1" title={d.name}>{d.name}</span>
              <span className="sr-only">{fmt(d.value)}</span>
              <span className="text-muted-foreground tabular-nums">{pct.toFixed(0)}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TreemapChart({ data, onSelect }: { data: Array<{ name: string; value: number }>; onSelect?: (name: string) => string | undefined }) {
  const drillLink = useDrillLink(onSelect);
  const treeData = data.map((d, i) => ({ ...d, ...TREEMAP_STYLE[i % TREEMAP_STYLE.length] }));
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <Treemap
          data={treeData}
          dataKey="value"
          nameKey="name"
          stroke="hsl(var(--background))"
          content={<TreemapNode drillLink={drillLink} />}
        >
          <RTooltip
            formatter={(value: number) => [fmt(value), '']}
            contentStyle={{
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: 12,
              fontSize: 12,
            }}
          />
        </Treemap>
      </ResponsiveContainer>
    </div>
  );
}

/** Props injetadas pelo Recharts via content={<TreemapNode />}. */
interface TreemapNodeProps {
  x?: number; y?: number; width?: number; height?: number; name?: string; value?: number; fill?: string; labelColor?: string; depth?: number;
  drillLink?: ReturnType<typeof useDrillLink>;
}

function TreemapNode(props: TreemapNodeProps) {
  const { x = 0, y = 0, width = 0, height = 0, name = '', value = 0, fill, labelColor = '#FFFFFF' } = props;
  const showLabel = width > 60 && height > 28;
  const showValue = width > 80 && height > 44;
  // depth 0 é o contêiner do treemap, não uma categoria.
  const link = props.depth === 0 ? undefined : props.drillLink?.(name);
  return (
    <g
      {...link}
      aria-label={name ? `${name}: ${fmt(value)}` : undefined}
      className={link && 'cursor-pointer outline-none [&:focus-visible>rect]:stroke-[hsl(var(--ring))] [&:focus-visible>rect]:stroke-[4px]'}
    >
      <rect x={x} y={y} width={width} height={height} fill={fill} stroke="hsl(var(--background))" strokeWidth={2} rx={4} />
      {showLabel && (
        <text x={x + 6} y={y + 16} fill={labelColor} stroke="none" fontSize={11} fontWeight={600} style={{ pointerEvents: 'none' }}>
          {name.length > Math.floor(width / 7) ? name.slice(0, Math.floor(width / 7) - 1) + '…' : name}
        </text>
      )}
      {showValue && (
        <text x={x + 6} y={y + 30} fill={labelColor} stroke="none" fontSize={10} style={{ pointerEvents: 'none' }}>
          {fmt(value)}
        </text>
      )}
    </g>
  );
}

function CategoryChart({
  data, emptyLabel, accent, mode, onSelect,
}: {
  data: Array<{ name: string; value: number }>;
  emptyLabel: string;
  accent: string;
  mode: ChartMode;
  onSelect?: (name: string) => string | undefined;
}) {
  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
        {emptyLabel}
      </div>
    );
  }
  const items = condenseBars(data);
  const total = items.reduce((s, d) => s + d.value, 0);
  if (mode === 'stacked') return <StackedBar data={items} total={total} onSelect={onSelect} />;
  if (mode === 'treemap') return <TreemapChart data={items} onSelect={onSelect} />;
  return <CategoryBars data={data} emptyLabel={emptyLabel} accent={accent} onSelect={onSelect} />;
}

function resolvePeriod(preset: PeriodPreset, custom: { from?: string; to?: string }): { from: string; to: string; label: string; isMonth: boolean } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const ymd = (d: Date) => toLocalISODate(d);
  switch (preset) {
    case 'last_month': {
      const from = new Date(y, m - 1, 1);
      const to = new Date(y, m, 0);
      return { from: ymd(from), to: ymd(to), label: 'Mês anterior', isMonth: true };
    }
    case 'last_3_months': {
      const from = new Date(y, m - 2, 1);
      const to = new Date(y, m + 1, 0);
      return { from: ymd(from), to: ymd(to), label: 'Últimos 3 meses', isMonth: false };
    }
    case 'last_6_months': {
      const from = new Date(y, m - 5, 1);
      const to = new Date(y, m + 1, 0);
      return { from: ymd(from), to: ymd(to), label: 'Últimos 6 meses', isMonth: false };
    }
    case 'ytd': {
      const from = new Date(y, 0, 1);
      const to = new Date(y, m + 1, 0);
      return { from: ymd(from), to: ymd(to), label: `Ano atual (${y})`, isMonth: false };
    }
    case 'last_year': {
      const from = new Date(y - 1, 0, 1);
      const to = new Date(y - 1, 11, 31);
      return { from: ymd(from), to: ymd(to), label: `Ano anterior (${y - 1})`, isMonth: false };
    }
    case 'custom': {
      const from = custom.from || ymd(new Date(y, m, 1));
      const to = custom.to || ymd(new Date(y, m + 1, 0));
      return { from, to, label: 'Personalizado', isMonth: false };
    }
    case 'current_month':
    default: {
      const from = new Date(y, m, 1);
      const to = new Date(y, m + 1, 0);
      return { from: ymd(from), to: ymd(to), label: 'Mês atual', isMonth: true };
    }
  }
}

const PIE_COLORS = [
  'hsl(340, 82%, 52%)',
  'hsl(184, 100%, 39%)',
  'hsl(40, 75%, 38%)',
  'hsl(122, 52%, 33%)',
  'hsl(0, 69%, 50%)',
  'hsl(260, 60%, 55%)',
  'hsl(200, 70%, 50%)',
  'hsl(30, 80%, 55%)',
];

/** Rótulo do treemap por cor de PIE_COLORS, com pelo menos 4,5:1 de contraste. */
const TREEMAP_STYLE = PIE_COLORS.map((color, i) => ({
  fill: i === 0 ? 'hsl(340, 82%, 49%)' : color,
  labelColor: [1, 2, 6, 7].includes(i) ? '#1A1A1A' : '#FFFFFF',
}));

const chartConfig = {
  receitas: { label: 'Receitas', color: 'hsl(122, 52%, 33%)' },
  despesas: { label: 'Despesas', color: 'hsl(0, 69%, 50%)' },
  receitasProv: { label: 'Receitas provisionadas', color: 'hsl(122, 52%, 33%)' },
  despesasProv: { label: 'Despesas provisionadas', color: 'hsl(0, 69%, 50%)' },
};

export default function Dashboard() {
  // Filtros na URL: o link da tela reproduz a mesma visão e sobrevive ao recarregar.
  const [searchParams, setSearchParams] = useSearchParams();
  const view = useMemo(() => parseView(searchParams), [searchParams]);
  const updateView = (patch: Partial<DashboardView>) =>
    setSearchParams(serializeView({ ...view, ...patch }), { replace: true });
  const { unitId, frontId, regime, preset: periodPreset, from: customFrom, to: customTo } = view;
  const setUnitId = (v: string) => updateView({ unitId: v });
  const setFrontId = (v: string) => updateView({ frontId: v });
  // Provisionados só fazem sentido no regime de caixa (competência já inclui pagos e não pagos).
  const includeProvisioned = regime === 'caixa' && view.includeProvisioned;
  const setIncludeProvisioned = (v: boolean) => updateView({ includeProvisioned: v });
  const setPeriodPreset = (v: PeriodPreset) => updateView({ preset: v });
  const setCustomFrom = (v: string | undefined) => updateView({ from: v });
  const setCustomTo = (v: string | undefined) => updateView({ to: v });
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const [revenueChartMode, setRevenueChartMode] = useState<ChartMode>('bars');

  const { data: units } = useSupabaseCrud<Tables<'units'>>('units');
  const { data: fronts } = useSupabaseCrud<Tables<'business_fronts'>>('business_fronts');
  const { data: categories } = useSupabaseCrud<Tables<'categories'>>('categories');

  const period = useMemo(
    () => resolvePeriod(periodPreset, { from: customFrom, to: customTo }),
    [periodPreset, customFrom, customTo]
  );

  const dashFilters = {
    unitId: unitId && unitId !== 'all' ? unitId : undefined,
    frontId: frontId && frontId !== 'all' ? frontId : undefined,
    includeProvisioned,
    regime,
    period: { from: period.from, to: period.to },
  };

  const { saldoTotal, saldoInicialConfigurado, receitasMes, despesasMes, receitasProvisionadas, despesasProvisionadas, contasAtrasadas, vencendoHoje, overdueBills, dueTodayBills, monthlyData, categoryData, receitaCategoryData, loading, semCategoria, semUnidade, margemContribuicao, variacaoReceita, variacaoDespesa, unitRanking, error, refreshing, updatedAt, reload } = useDashboard(dashFilters);
  const navigate = useNavigate();

  const activeUnits = (units)?.filter((u) => u.active) ?? [];
  const activeFronts = (fronts)?.filter((f) => f.active) ?? [];

  const fmtPct = (v: number | null) => v !== null ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}%` : '';

  const receitasTotal = receitasMes + (includeProvisioned ? receitasProvisionadas : 0);
  const despesasTotal = despesasMes + (includeProvisioned ? despesasProvisionadas : 0);
  const periodSuffix = period.isMonth ? 'mês' : 'período';
  const variationLabel = period.isMonth ? 'vs mês anterior' : 'vs período anterior';
  const toneClass = { good: 'text-success', bad: 'text-destructive', neutral: 'text-muted-foreground' } as const;
  const variationSub = (kind: 'receita' | 'despesa', v: number | null) =>
    v !== null ? <span className={toneClass[variationTone(kind, v)]}>{fmtPct(v)} {variationLabel}</span> : '';
  const receitasSub = includeProvisioned && receitasProvisionadas > 0
    ? `Realizado ${fmt(receitasMes)} • Prov. ${fmt(receitasProvisionadas)}`
    : variationSub('receita', variacaoReceita);
  const despesasSub = includeProvisioned && despesasProvisionadas > 0
    ? `Realizado ${fmt(despesasMes)} • Prov. ${fmt(despesasProvisionadas)}`
    : variationSub('despesa', variacaoDespesa);

  // Detalhar um cartão só é possível sem filtro de unidade/frente: a lista de lançamentos não divide rateios.
  const canDrill = regime === 'caixa' && !dashFilters.unitId && !dashFilters.frontId;
  const drill = (kind: 'receita' | 'despesa') =>
    canDrill ? drilldownUrl({ kind, from: period.from, to: period.to, includeProvisioned }) : undefined;
  // Categoria → lançamentos: só quando o nome identifica uma única categoria do mesmo tipo.
  const drillCategory = (kind: 'receita' | 'despesa', name: string) => {
    if (!canDrill) return undefined;
    const matches = (categories ?? []).filter((c) => c.name === name && (!('type' in c) || !c.type || c.type === kind));
    if (matches.length !== 1) return undefined;
    return drilldownUrl({ kind, from: period.from, to: period.to, includeProvisioned, categoryId: matches[0].id });
  };
  const margemPct = receitasTotal > 0 ? `${((margemContribuicao / receitasTotal) * 100).toFixed(1)}% da receita` : '';

  const cards: { title: string; value: string; icon: typeof DollarSign; color: string; sub: React.ReactNode; href?: string }[] = [
    {
      title: saldoInicialConfigurado ? 'Saldo Total' : 'Movimentação calculada',
      value: fmt(saldoTotal),
      icon: DollarSign,
      color: 'text-secondary',
      sub: saldoInicialConfigurado ? '' : 'Saldo inicial não configurado — não é o saldo bancário',
    },
    { title: `Receitas do ${periodSuffix}`, value: fmt(receitasTotal), icon: TrendingUp, color: 'text-success', sub: receitasSub, href: drill('receita') },
    { title: `Despesas do ${periodSuffix}`, value: fmt(despesasTotal), icon: TrendingDown, color: 'text-destructive', sub: despesasSub, href: drill('despesa') },
    { title: 'Resultado', value: fmt(margemContribuicao), icon: BarChart3, color: margemContribuicao >= 0 ? 'text-success' : 'text-destructive', sub: margemPct },
    { title: 'Contas em Atraso', value: String(contasAtrasadas), icon: AlertTriangle, color: contasAtrasadas > 0 ? 'text-warning-text' : 'text-muted-foreground', sub: '', href: contasAtrasadas > 0 ? '/contas' : undefined },
  ];

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const i = tabs.indexOf(e.target as HTMLButtonElement);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (i < 0 || next === undefined) return;
    e.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    tab.focus();
    tab.click();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-heading text-2xl font-bold text-card-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Visão geral financeira do grupo</p>
        </div>
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 2xl:grid-cols-5 gap-3 md:gap-4">
          {[1, 2, 3, 4, 5].map(i => (
            <Card key={i} className="shadow-card rounded-2xl border-border min-w-0">
              <CardHeader className="pb-2"><Skeleton className="h-4 w-24" /></CardHeader>
              <CardContent><Skeleton className="h-8 w-32" /></CardContent>
            </Card>
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
        <span role="status" className="sr-only">Carregando os números…</span>
      </div>
    );
  }

  // Sem uma primeira carga bem-sucedida os valores são só os zeros iniciais: não podem ser exibidos.
  const temNumeros = updatedAt !== null;

  return (
    <div className="space-y-6" aria-busy={refreshing}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-card-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            Visão geral financeira do grupo
            {refreshing ? (
              <span className="inline-flex items-center gap-1 text-xs" role="status">
                <Loader2 className="h-3 w-3 animate-spin" /> Atualizando…
              </span>
            ) : updatedAt && (
              <span className="text-xs">· atualizado às {format(new Date(updatedAt), 'HH:mm')}</span>
            )}
            <button
              type="button"
              onClick={reload}
              disabled={refreshing}
              className="relative inline-flex items-center gap-1 text-xs text-primary-text hover:underline disabled:opacity-50 after:absolute after:-inset-x-2 after:-inset-y-3.5"
              aria-label="Atualizar números"
            >
              <RefreshCw className="h-3 w-3" /> Atualizar
            </button>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={periodPreset} onValueChange={(v) => setPeriodPreset(v as PeriodPreset)}>
            <SelectTrigger className="w-[180px] h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current_month">Mês atual</SelectItem>
              <SelectItem value="last_month">Mês anterior</SelectItem>
              <SelectItem value="last_3_months">Últimos 3 meses</SelectItem>
              <SelectItem value="last_6_months">Últimos 6 meses</SelectItem>
              <SelectItem value="ytd">Ano atual (YTD)</SelectItem>
              <SelectItem value="last_year">Ano anterior</SelectItem>
              <SelectItem value="custom">Personalizado…</SelectItem>
            </SelectContent>
          </Select>
          {periodPreset === 'custom' && (
            <>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn('h-9 text-xs font-normal', !customFrom && 'text-muted-foreground')}>
                    <CalendarIcon className="mr-1 h-3 w-3" />
                    {customFrom ? format(parseDateUTC(customFrom), 'dd/MM/yy') : 'De'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customFrom ? parseDateUTC(customFrom) : undefined} onSelect={(d) => setCustomFrom(d ? format(d, 'yyyy-MM-dd') : undefined)} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn('h-9 text-xs font-normal', !customTo && 'text-muted-foreground')}>
                    <CalendarIcon className="mr-1 h-3 w-3" />
                    {customTo ? format(parseDateUTC(customTo), 'dd/MM/yy') : 'Até'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customTo ? parseDateUTC(customTo) : undefined} onSelect={(d) => setCustomTo(d ? format(d, 'yyyy-MM-dd') : undefined)} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </>
          )}
          <Select value={unitId} onValueChange={setUnitId}>
            <SelectTrigger className="w-[160px] h-9 text-xs">
              <SelectValue placeholder="Todas Unidades" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas Unidades</SelectItem>
              {activeUnits.map((u) => (
                <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={frontId} onValueChange={setFrontId}>
            <SelectTrigger className="w-[160px] h-9 text-xs">
              <SelectValue placeholder="Todas Frentes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas Frentes</SelectItem>
              {activeFronts.map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={regime} onValueChange={(v) => updateView({ regime: v as 'competencia' | 'caixa' })}>
            <SelectTrigger className="w-[190px] rounded-xl h-9" aria-label="Regime">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="competencia">Por competência (DRE)</SelectItem>
              <SelectItem value="caixa">Por caixa (pagamento)</SelectItem>
            </SelectContent>
          </Select>
          {regime === 'caixa' && (
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 h-9">
                  <Switch id="prov" checked={includeProvisioned} onCheckedChange={setIncludeProvisioned} />
                  <Label htmlFor="prov" className="text-xs cursor-pointer whitespace-nowrap">Incluir provisionados</Label>
                  <Info className="h-3 w-3 text-muted-foreground" />
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-[240px] text-xs">
                Realizado = pagamentos efetivados. Provisionado = lançamentos do mês ainda não pagos (regime de competência).
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-xs text-muted-foreground"
            onClick={() => setSearchParams(serializeView({ ...DEFAULT_VIEW, tab: view.tab }), { replace: true })}
          >
            Limpar filtros
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Visão do Dashboard" onKeyDown={onTabKeyDown} className="inline-flex rounded-xl border border-border bg-muted/40 p-1">
        {([['operacional', 'Operacional', 'Rotina: contas, vencimentos e caixa'], ['executivo', 'Executivo', 'Diretoria e consultoria: EBITDA, equilíbrio, caixa e ciclo'], ['vendas', 'Vendas', 'Lojas: faturamento, pedidos, ticket médio, canais e produtos']] as const).map(([key, label, title]) => (
          <button
            key={key} type="button" role="tab" aria-selected={view.tab === key} title={title}
            id={`aba-${key}`} aria-controls="painel-dashboard" tabIndex={view.tab === key ? 0 : -1}
            onClick={() => updateView({ tab: key })}
            className={cn('rounded-lg px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              view.tab === key ? 'bg-card text-card-foreground shadow-sm' : 'text-muted-foreground hover:text-card-foreground')}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              {temNumeros
                ? `Não foi possível carregar todos os números (${error}). Os valores abaixo podem estar desatualizados ou incompletos.`
                : `Não foi possível carregar os números (${error}).`}
            </span>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={reload}>Tentar novamente</Button>
          </AlertDescription>
        </Alert>
      )}

      <div role="tabpanel" id="painel-dashboard" aria-labelledby={`aba-${view.tab}`} className="space-y-6">
      {!temNumeros && refreshing && view.tab !== 'vendas' && <Skeleton className="h-72 rounded-2xl" />}

      {view.tab === 'vendas' ? (
        <SalesView from={period.from} to={period.to} periodLabel={period.label} unitId={dashFilters.unitId} units={units ?? []} refreshKey={updatedAt} />
      ) : view.tab === 'executivo' ? (
        temNumeros && <ExecutiveView
          from={period.from} to={period.to} periodLabel={period.label}
          unitId={dashFilters.unitId} frontId={dashFilters.frontId} regime={regime}
          refreshKey={updatedAt} saldoInicialConfigurado={saldoInicialConfigurado}
          semCategoria={semCategoria} semUnidade={semUnidade} unitRanking={unitRanking}
        />
      ) : (
        <>
      {/* Destaque do resultado + atalhos de atenção */}
      {temNumeros && (() => {
        const resultado = receitasMes - despesasMes;
        const positivo = resultado >= 0;
        const margem = receitasMes > 0 ? (resultado / receitasMes) * 100 : 0;
        const chips = [
          overdueBills.length > 0 && { label: `${overdueBills.length} vencida${overdueBills.length > 1 ? 's' : ''}`, tone: 'border-destructive/50 bg-destructive/10 text-destructive', href: '/contas' },
          dueTodayBills.length > 0 && { label: `${dueTodayBills.length} vence${dueTodayBills.length > 1 ? 'm' : ''} hoje`, tone: 'border-warning/50 bg-warning/10 text-warning-text', href: '/contas' },
          semCategoria > 0 && { label: `${semCategoria} sem categoria`, tone: 'border-border bg-muted text-muted-foreground', href: '/lancamentos' },
        ].filter(Boolean) as Array<{ label: string; tone: string; href: string }>;
        return (
          <Card className={cn('rounded-2xl shadow-card border-2', positivo ? 'border-success/40 bg-success/5' : 'border-destructive/40 bg-destructive/5')}>
            <CardContent className="p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Resultado do período</p>
                <p className={cn('font-heading font-bold text-2xl md:text-3xl tabular-nums', positivo ? 'text-success' : 'text-destructive')}>
                  {fmt(resultado)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {positivo ? 'Superávit' : 'Déficit'} · margem {margem.toFixed(1).replace('.', ',')}% sobre receitas
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {chips.length === 0 ? (
                  <span className="rounded-full border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-medium text-success">Nenhuma pendência urgente</span>
                ) : chips.map((c) => (
                  <button key={c.label} type="button" onClick={() => navigate(c.href)}
                    className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring', c.tone)}>
                    {c.label} →
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* KPI Cards */}
      {temNumeros && <div data-testid="operational-kpis" className={cn('grid grid-cols-1 min-[400px]:grid-cols-2 2xl:grid-cols-5 gap-3 md:gap-4 transition-opacity', refreshing && 'opacity-60')}>
        {cards.map((card) => (
          <Card
            key={card.title}
            className={cn('shadow-card rounded-2xl border-border min-w-0', card.href && 'cursor-pointer transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring')}
            {...(card.href ? {
              role: 'link', tabIndex: 0, title: 'Ver os lançamentos',
              onClick: () => navigate(card.href!),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') navigate(card.href!); },
            } : {})}
          >
            <CardHeader className="flex flex-row items-start justify-between p-4 pb-2 space-y-0 gap-2">
              <CardTitle className="dashboard-kpi-title text-xs font-medium leading-4">{card.title}</CardTitle>
              <card.icon className={`h-4 w-4 shrink-0 ${card.color}`} />
            </CardHeader>
            <CardContent className="dashboard-number-container px-4 pb-4">
              <div className="dashboard-number font-heading text-card-foreground" data-testid="dashboard-kpi-value">
                {card.value}
              </div>
              {card.sub && (
                <p className="text-[10px] text-muted-foreground mt-1 break-words">{card.sub}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>}

      <ReconciliationCard from={period.from} to={period.to} unitId={dashFilters.unitId} refreshKey={updatedAt} />

      {/* Incomplete data alert */}
      {(semCategoria > 0 || semUnidade > 0) && (
        <Alert variant="default" className="border-warning/50 bg-warning/5">
          <Info className="h-4 w-4 text-warning" />
          <AlertDescription className="text-xs text-warning-text">
            {semCategoria > 0 && <span>{semCategoria} lançamento{semCategoria > 1 ? 's' : ''} sem categoria. </span>}
            {semUnidade > 0 && <span>{semUnidade} sem unidade. </span>}
            <span>Esses dados não aparecerão corretamente nos relatórios DRE.</span>
          </AlertDescription>
        </Alert>
      )}

      {/* Alerts */}
      {(overdueBills.length > 0 || dueTodayBills.length > 0) && (
        <div className="space-y-3">
          {dueTodayBills.length > 0 && (
            <Card
              className="shadow-card rounded-2xl border-warning/50 bg-warning/5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              role="link" tabIndex={0}
              onClick={() => navigate('/contas')}
              onKeyDown={(e) => { if (e.key === 'Enter') navigate('/contas'); }}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <CalendarClock className="h-4 w-4 text-warning" />
                  <span className="text-sm font-heading font-semibold text-warning-text">
                    {dueTodayBills.length} conta{dueTodayBills.length > 1 ? 's' : ''} vencendo hoje
                  </span>
                </div>
                <div className="space-y-1">
                  {dueTodayBills.slice(0, 5).map(b => (
                    <div key={b.id} className="flex items-center justify-between text-xs">
                      <span className="text-card-foreground truncate max-w-[60%]">
                        {b.description} {b.partner_name && <span className="text-muted-foreground">• {b.partner_name}</span>}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] border-warning text-warning-text">
                          {b.type === 'despesa' ? 'Pagar' : 'Receber'}
                        </Badge>
                        <span className="font-bold font-heading">{fmt(Number(b.net_amount))}</span>
                      </div>
                    </div>
                  ))}
                  {dueTodayBills.length > 5 && (
                    <p className="text-xs text-muted-foreground mt-1">+ {dueTodayBills.length - 5} outras</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {overdueBills.length > 0 && (
            <Card
              className="shadow-card rounded-2xl border-destructive/50 bg-destructive/5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              role="link" tabIndex={0}
              onClick={() => navigate('/contas')}
              onKeyDown={(e) => { if (e.key === 'Enter') navigate('/contas'); }}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-4 w-4 text-destructive" />
                  <span className="text-sm font-heading font-semibold text-destructive">
                    {overdueBills.length} conta{overdueBills.length > 1 ? 's' : ''} vencida{overdueBills.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="space-y-1">
                  {overdueBills.slice(0, 5).map(b => {
                    const [y, m, d] = b.due_date.split('-');
                    return (
                      <div key={b.id} className="flex items-center justify-between text-xs">
                        <span className="text-card-foreground truncate max-w-[50%]">
                          {b.description} {b.partner_name && <span className="text-muted-foreground">• {b.partner_name}</span>}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">{d}/{m}</span>
                          <Badge variant="destructive" className="text-[10px]">
                            {b.type === 'despesa' ? 'Pagar' : 'Receber'}
                          </Badge>
                          <span className="font-bold font-heading">{fmt(Number(b.net_amount))}</span>
                        </div>
                      </div>
                    );
                  })}
                  {overdueBills.length > 5 && (
                    <p className="text-xs text-muted-foreground mt-1">+ {overdueBills.length - 5} outras</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <CashForecastCard />

      {/* Charts */}
      {temNumeros && <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader>
            <CardTitle className="text-sm font-heading">Receitas vs Despesas ({period.label})</CardTitle>
          </CardHeader>
          <CardContent>
            {monthlyData.every(m => m.receitas === 0 && m.despesas === 0) ? (
              <div className="h-56 flex items-center justify-center text-muted-foreground text-sm">
                {regime === 'caixa' ? 'Nenhuma transação paga no período' : 'Nenhuma transação no período'}
              </div>
            ) : (
              <>
              <div className="sr-only">
                <table>
                  <caption>Receitas vs Despesas por mês</caption>
                  <thead>
                    <tr>
                      <th scope="col">Mês</th><th scope="col">Receitas</th><th scope="col">Despesas</th>
                      {includeProvisioned && <><th scope="col">Receitas provisionadas</th><th scope="col">Despesas provisionadas</th></>}
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyData.map((m) => (
                      <tr key={m.label}>
                        <th scope="row">{m.label}</th><td>{fmt(m.receitas)}</td><td>{fmt(m.despesas)}</td>
                        {includeProvisioned && <><td>{fmt(m.receitasProv)}</td><td>{fmt(m.despesasProv)}</td></>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={72} tickFormatter={(v) => compactBRL(Number(v))} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => (
                    <div className="flex flex-1 items-center justify-between gap-2">
                      <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label ?? name}</span>
                      <span className="tabular-nums">{fmt(Number(value))}</span>
                    </div>
                  )} />} />
                  <Bar dataKey="receitas" stackId="r" fill="var(--color-receitas)" radius={includeProvisioned ? [0,0,0,0] : [4,4,0,0]} />
                  {includeProvisioned && (
                    <Bar dataKey="receitasProv" stackId="r" fill="var(--color-receitas)" fillOpacity={0.4} radius={[4,4,0,0]} />
                  )}
                  <Bar dataKey="despesas" stackId="d" fill="var(--color-despesas)" radius={includeProvisioned ? [0,0,0,0] : [4,4,0,0]} />
                  {includeProvisioned && (
                    <Bar dataKey="despesasProv" stackId="d" fill="var(--color-despesas)" fillOpacity={0.4} radius={[4,4,0,0]} />
                  )}
                </BarChart>
              </ChartContainer>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm font-heading">Despesas por Categoria ({period.label})</CardTitle>
            <ChartModeToggle value={chartMode} onChange={setChartMode} />
          </CardHeader>
          <CardContent>
            <CategoryChart mode={chartMode} data={categoryData} emptyLabel={regime === 'caixa' ? 'Nenhuma despesa paga neste período' : 'Nenhuma despesa neste período'} accent="hsl(0, 69%, 50%)" onSelect={(n) => drillCategory('despesa', n)} />
          </CardContent>
        </Card>

        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm font-heading">Receitas por Categoria ({period.label})</CardTitle>
            <ChartModeToggle value={revenueChartMode} onChange={setRevenueChartMode} />
          </CardHeader>
          <CardContent>
            <CategoryChart mode={revenueChartMode} data={receitaCategoryData} emptyLabel={regime === 'caixa' ? 'Nenhuma receita recebida neste período' : 'Nenhuma receita neste período'} accent="hsl(122, 52%, 33%)" onSelect={(n) => drillCategory('receita', n)} />
          </CardContent>
        </Card>
      </div>}

      {temNumeros && <UnitResultCard unitRanking={unitRanking} periodLabel={period.label} />}
        </>
      )}
      </div>
    </div>
  );
}
