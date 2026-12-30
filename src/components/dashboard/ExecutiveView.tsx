import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, Gauge, Hourglass, Percent, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, toLocalISODate } from '@/lib/utils';
import { useDreReport } from '@/hooks/useDreReport';
import { useReconciliationSummary } from '@/hooks/useReconciliationSummary';
import type { UnitRanking } from '@/hooks/useDashboard';
import { breakEvenProgress, dreIndicators } from '@/lib/dreInsights';
import { compactBRL } from '@/lib/dashboardView';
import { reportUrl } from '@/lib/reportViews';
import { averageTermDays, buildTreasury, cashCycle, cashRunwayDays, stockDays, weeklyRunRate } from '@/lib/treasury';
import { loadTreasury, TREASURY_WEEKS, type TreasuryData } from '@/lib/treasuryLoad';
import { UnitResultCard } from './UnitResultCard';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const days = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** Abaixo disso, o cartão de dias de caixa pede atenção. */
const RUNWAY_ATTENTION_DAYS = 30;

type Tone = 'good' | 'bad' | 'warn' | 'neutral';
const toneClass: Record<Tone, string> = { good: 'text-success', bad: 'text-destructive', warn: 'text-warning-text', neutral: 'text-card-foreground' };

export function Kpi({ title, value, tone = 'neutral', hint, icon: Icon, children }: {
  title: string; value: string; tone?: Tone; hint: React.ReactNode; icon: typeof Gauge; children?: React.ReactNode;
}) {
  return (
    <Card className="shadow-card rounded-2xl border-border min-w-0">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
        <CardTitle className="dashboard-kpi-title text-xs font-medium leading-4">{title}</CardTitle>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      </CardHeader>
      <CardContent className="dashboard-number-container space-y-1.5 px-4 pb-4">
        <p data-testid="dashboard-kpi-value" className={cn('dashboard-number', toneClass[tone])}>{value}</p>
        {children}
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

export interface ExecutiveViewProps {
  from: string; to: string; periodLabel: string;
  unitId?: string; frontId?: string;
  regime: 'competencia' | 'caixa';
  /** Muda quando o operador clica em Atualizar: refaz as leituras. */
  refreshKey: number | null;
  saldoInicialConfigurado: boolean;
  semCategoria: number; semUnidade: number;
  unitRanking: UnitRanking[];
}

/** Aba Executivo do Dashboard: indicadores para diretoria e consultoria. Só leitura, sobre os mesmos motores do DRE e da tesouraria. */
export function ExecutiveView({ from, to, periodLabel, unitId, frontId, regime, refreshKey, saldoInicialConfigurado, semCategoria, semUnidade, unitRanking }: ExecutiveViewProps) {
  const { lines, generate } = useDreReport();
  const [dreReady, setDreReady] = useState(false);
  useEffect(() => {
    let alive = true;
    setDreReady(false);
    generate({ dateFrom: from, dateTo: to, regime, unit_id: unitId }, { silent: true }).then(() => { if (alive) setDreReady(true); });
    return () => { alive = false; };
  }, [from, to, regime, unitId, refreshKey, generate]);

  const today = toLocalISODate(new Date());
  const [treasury, setTreasury] = useState<TreasuryData | null>(null);
  const [treasuryError, setTreasuryError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadTreasury(today)
      .then((d) => { if (alive) { setTreasury(d); setTreasuryError(null); } })
      .catch((e) => { if (alive) setTreasuryError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [today, refreshKey]);

  const recon = useReconciliationSummary(from, to, unitId, refreshKey);

  const hasDre = dreReady && lines.length > 0;
  const ind = hasDre ? dreIndicators(lines) : null;
  const v = (code: string) => lines.find((l) => l.code === code)?.value ?? 0;
  const progress = ind ? breakEvenProgress(ind) : null;

  const runRate = treasury ? weeklyRunRate(treasury.settled, today) : null;
  const t = treasury && runRate ? buildTreasury({ openingBalance: treasury.openingBalance, bills: treasury.bills, today, weeks: TREASURY_WEEKS, runRate }) : null;
  const runway = treasury && runRate ? cashRunwayDays(treasury.openingBalance, runRate.saidas) : null;
  const pmr = treasury ? averageTermDays(treasury.settled, 'receita') : null;
  const pmp = treasury ? averageTermDays(treasury.settled, 'despesa') : null;
  const pme = treasury ? stockDays(treasury.stockValue, treasury.consumption30d) : null;
  const cycle = cashCycle(pmr, pme, pmp);

  const steps = ind ? [
    { label: 'Receitas', value: ind.receita, strong: true },
    { label: '(−) Despesas variáveis', value: v('2') },
    { label: '(=) Margem de contribuição', value: ind.margem, strong: true },
    { label: '(−) Despesas fixas', value: v('4') },
    { label: '(=) Resultado operacional', value: ind.operacional, strong: true },
    { label: '(+) Juros, IOF e IRPJ', value: ind.addBack },
    { label: '(=) EBITDA', value: ind.ebitda, strong: true },
  ] : [];

  const kpiSkeleton = (title: string) => (
    <Card key={title} className="shadow-card rounded-2xl border-border"><CardHeader className="pb-2"><CardTitle className="text-xs font-medium text-muted-foreground">{title}</CardTitle></CardHeader><CardContent><Skeleton className="h-8 w-32" /></CardContent></Card>
  );
  const dreScope = `${periodLabel} · ${regime === 'competencia' ? 'competência' : 'caixa'}`;

  return (
    <div className="space-y-6" data-testid="visao-executiva">
      {frontId && (
        <Alert className="border-warning/50 bg-warning/5">
          <AlertTriangle className="h-4 w-4 text-warning" />
          <AlertDescription className="text-xs text-warning-text">Os indicadores do DRE não se dividem por frente de negócio: abaixo, EBITDA, margem e ponto de equilíbrio consideram todas as frentes{unitId ? ' da unidade escolhida' : ''}.</AlertDescription>
        </Alert>
      )}

      <div data-testid="executive-kpis" className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        {!dreReady ? ['EBITDA', 'Ponto de equilíbrio'].map(kpiSkeleton) : !ind ? (
          <Card className="min-[400px]:col-span-2 shadow-card rounded-2xl border-border"><CardContent className="p-4 text-sm text-muted-foreground">Não foi possível calcular o DRE do período. Use Atualizar para tentar de novo.</CardContent></Card>
        ) : (
          <>
            <Kpi title="EBITDA" icon={TrendingUp} value={brl(ind.ebitda)} tone={ind.ebitda > 0 ? 'good' : ind.ebitda < 0 ? 'bad' : 'neutral'}
              hint={<>Margem EBITDA {pct(ind.ebitdaPct)} · resultado operacional antes de juros, IOF e IRPJ</>} />
            <Kpi title="Ponto de equilíbrio" icon={Target} value={ind.breakEven === null ? '—' : brl(ind.breakEven)}
              hint={ind.breakEven === null ? 'Sem margem de contribuição positiva no período'
                : (ind.folga ?? 0) >= 0 ? `Receita ${brl(ind.folga ?? 0)} acima do necessário para cobrir as despesas fixas`
                : `Faltam ${brl(Math.abs(ind.folga ?? 0))} de receita para cobrir as despesas fixas`}>
              {progress !== null && (
                <div className="space-y-1">
                  <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Ponto de equilíbrio atingido" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(progress * 100))}>
                    <div className={cn('h-full rounded-full', progress >= 1 ? 'bg-success' : 'bg-warning')} style={{ width: `${Math.min(100, progress * 100)}%` }} />
                  </div>
                  <p className={cn('text-xs font-semibold tabular-nums', progress >= 1 ? 'text-success' : 'text-warning-text')}>{pct(progress)} atingido</p>
                </div>
              )}
            </Kpi>
          </>
        )}
        {treasuryError ? (
          <Card className="shadow-card rounded-2xl border-border"><CardContent className="p-4 text-sm text-destructive" role="alert">Não foi possível calcular os dias de caixa ({treasuryError}).</CardContent></Card>
        ) : !treasury ? kpiSkeleton('Dias de caixa') : (
          <Kpi title="Dias de caixa" icon={Hourglass} value={runway === null ? '—' : `${runway.toLocaleString('pt-BR')} dias`}
            tone={runway === null ? 'neutral' : runway === 0 ? 'bad' : runway < RUNWAY_ATTENTION_DAYS ? 'warn' : 'good'}
            hint={runway === null ? 'Sem saídas nas últimas 8 semanas para medir o ritmo'
              : <>Saldo de hoje {brl(treasury.openingBalance)} ÷ saída média de {brl((runRate?.saidas ?? 0) / 7)} por dia (8 semanas). Grupo todo; abaixo de {RUNWAY_ATTENTION_DAYS} dias pede atenção.{!saldoInicialConfigurado && ' Saldo inicial das contas não configurado: o saldo pode não ser o do banco.'}</>} />
        )}
        {!dreReady ? kpiSkeleton('Margem de contribuição') : ind && (
          <Kpi title="Margem de contribuição" icon={Percent} value={pct(ind.margemPct)} tone={ind.margem > 0 ? 'good' : ind.margem < 0 ? 'bad' : 'neutral'}
            hint={<>{brl(ind.margem)} · despesas variáveis consomem {pct(ind.receita > 0 ? Math.abs(v('2')) / ind.receita : null)} da receita</>} />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm font-heading">Da receita ao EBITDA ({dreScope})</CardTitle>
            <Link to={reportUrl('dre')} className="inline-flex items-center gap-1 text-xs text-primary-text hover:underline">Abrir o DRE<ArrowRight className="h-3 w-3" /></Link>
          </CardHeader>
          <CardContent>
            {!dreReady ? <Skeleton className="h-56 w-full" /> : !ind ? <p className="text-sm text-muted-foreground">Sem dados do DRE no período.</p> : (
              <div className="space-y-2.5">
                {steps.map((s) => {
                  const share = ind.receita > 0 ? Math.abs(s.value) / ind.receita : 0;
                  return (
                    <div key={s.label}>
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className={cn('truncate', s.strong ? 'font-semibold text-card-foreground' : 'text-muted-foreground')}>{s.label}</span>
                        <span className="shrink-0 tabular-nums"><span className={cn(s.strong && 'font-semibold', s.value < 0 && 'text-destructive')}>{brl(s.value)}</span> <span className="text-muted-foreground">· {pct(ind.receita > 0 ? s.value / ind.receita : null)}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted/50">
                        <div className={cn('h-full rounded-full', s.value < 0 ? 'bg-destructive/60' : s.strong ? 'bg-secondary' : 'bg-secondary/50')} style={{ width: `${Math.min(100, share * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
                <p className="pt-1 text-[11px] text-muted-foreground">Percentuais sobre a receita do período. Mesmos números do DRE & Fluxo Gerencial.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm font-heading">Saldo projetado — próximas {TREASURY_WEEKS} semanas</CardTitle>
            <Link to={reportUrl('tesouraria')} className="inline-flex items-center gap-1 text-xs text-primary-text hover:underline">Abrir a projeção<ArrowRight className="h-3 w-3" /></Link>
          </CardHeader>
          <CardContent>
            {treasuryError ? <p className="text-sm text-destructive" role="alert">Não foi possível calcular a projeção ({treasuryError}).</p> : !t ? <Skeleton className="h-56 w-full" /> : (
              <div className="space-y-2">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={t.weeks.map((w) => ({ label: dm(w.start), saldo: w.saldoFinal }))} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id="exec-saldo" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(var(--secondary))" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="hsl(var(--secondary))" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} width={84} tickFormatter={(x) => compactBRL(Number(x))} />
                      <ReferenceLine y={0} stroke="hsl(var(--destructive))" strokeDasharray="4 4" />
                      <RTooltip formatter={(value: number) => [brl(value), 'Saldo final']} labelFormatter={(l) => `Semana de ${l}`}
                        contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, fontSize: 12 }} />
                      <Area type="monotone" dataKey="saldo" stroke="hsl(var(--secondary))" strokeWidth={2} fill="url(#exec-saldo)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p className={cn('text-xs', t.semanaNegativa !== null ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
                  {t.semanaNegativa !== null
                    ? `O caixa fica negativo na semana ${t.semanaNegativa} (${dm(t.weeks[t.semanaNegativa - 1].start)}). Ponto mais baixo: ${brl(t.menorSaldo)}.`
                    : `Menor saldo projetado: ${brl(t.menorSaldo)} na semana ${t.semanaMenorSaldo}.`}
                </p>
                <p className="text-[11px] text-muted-foreground">Grupo todo, a partir de hoje: contas cadastradas, completadas pela média das últimas 8 semanas. Não segue os filtros de período e unidade.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader><CardTitle className="flex items-center gap-2 text-sm font-heading"><Gauge className="h-4 w-4 text-muted-foreground" />Ciclo financeiro (últimos 90 dias)</CardTitle></CardHeader>
          <CardContent>
            {treasuryError ? <p className="text-sm text-destructive" role="alert">Não foi possível calcular os prazos.</p> : !treasury ? <Skeleton className="h-24 w-full" /> : (
              <>
                <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
                  <div className="dashboard-number-container"><p className="dashboard-kpi-title">Recebimento (PMR)</p><p className="dashboard-number">{days(pmr)}</p></div>
                  <div className="dashboard-number-container"><p className="dashboard-kpi-title">Estoque (PME)</p><p className="dashboard-number">{days(pme)}</p></div>
                  <div className="dashboard-number-container"><p className="dashboard-kpi-title">Pagamento (PMP)</p><p className="dashboard-number">{days(pmp)}</p></div>
                  <div className="dashboard-number-container"><p className="dashboard-kpi-title">Ciclo de caixa</p><p className={cn('dashboard-number', cycle !== null && cycle > 0 ? 'text-destructive' : cycle !== null ? 'text-success' : '')}>{days(cycle)}</p></div>
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground">Recebimento + estoque − pagamento. Acima de zero, a empresa paga antes de receber e financia a operação com o próprio caixa. Grupo todo.</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-card rounded-2xl border-border">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-sm font-heading"><ShieldCheck className="h-4 w-4 text-muted-foreground" />Confiabilidade dos números</CardTitle>
            <Link to={`/conciliacao/conciliar?${new URLSearchParams({ from, to })}`} className="inline-flex items-center gap-1 text-xs text-primary-text hover:underline">Abrir conciliação<ArrowRight className="h-3 w-3" /></Link>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4 [&>div]:min-w-0 [&>div>p:first-child]:min-h-8">
              <div>
                <p className="text-xs text-muted-foreground">Extrato conciliado</p>
                {recon.error ? <p className="text-sm text-destructive" role="alert">Indisponível</p> : !recon.data ? <Skeleton className="h-7 w-16" />
                  : <p className={cn('font-heading text-lg font-bold tabular-nums', recon.data.total === 0 ? '' : recon.data.pendingCount === 0 ? 'text-success' : 'text-warning-text')}>{recon.data.total === 0 ? '—' : `${recon.data.pct}%`}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Linhas pendentes</p>
                {recon.error ? <p className="text-sm text-muted-foreground">—</p> : !recon.data ? <Skeleton className="h-7 w-16" />
                  : <p className={cn('font-heading text-lg font-bold tabular-nums', recon.data.pendingCount > 0 && 'text-warning-text')}>{recon.data.pendingCount}</p>}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sem categoria</p>
                <p className={cn('font-heading text-lg font-bold tabular-nums', semCategoria > 0 && 'text-warning-text')}>{semCategoria}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sem unidade</p>
                <p className={cn('font-heading text-lg font-bold tabular-nums', semUnidade > 0 && 'text-warning-text')}>{semUnidade}</p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {recon.data ? `${recon.data.closedCount} de ${recon.data.rows.length} contas bancárias com saldo conferido no fim do período. ` : ''}
              Lançamentos sem categoria ficam fora do DRE; sem unidade, fora das visões por unidade.
            </p>
          </CardContent>
        </Card>
      </div>

      <UnitResultCard unitRanking={unitRanking} periodLabel={periodLabel} />
    </div>
  );
}
