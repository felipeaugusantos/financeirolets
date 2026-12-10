import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Download, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { callRpc } from '@/lib/rpc';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn, toLocalISODate } from '@/lib/utils';
import { exportToCsv, csvNumber, csvDate } from '@/lib/exportCsv';
import { movementValue, type CmvMove } from '@/lib/cmvRules';
import { addDays, averageTermDays, buildTreasury, cashCycle, stockDays, weeklyRunRate, type SettledRow, type TreasuryBill } from '@/lib/treasury';

const WEEKS = 13;
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const days = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`);

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function loadTreasury(today: string) {
  const [balance, bills, settled, moves] = await Promise.all([
    callRpc<{ movimentacaoCalculada: number | string; saldoInicialTotal: number | string }>('dash_balance', { p_unit: null, p_front: null, p_today: today }),
    fetchAll<TreasuryBill>((a, b) => supabase.from('transactions').select('type, net_amount, due_date')
      .in('status', ['pendente', 'agendado']).eq('affects_cashflow', true).not('due_date', 'is', null)
      .lte('due_date', addDays(today, WEEKS * 7 - 1)).order('id').range(a, b)),
    // Transferências entre contas próprias não são entrada nem saída do grupo.
    fetchAll<SettledRow>((a, b) => supabase.from('transactions').select('type, net_amount, competence_date, payment_date')
      .in('status', ['pago', 'recebido']).eq('affects_cashflow', true).is('internal_transfer_group_id', null)
      .gte('payment_date', addDays(today, -90)).lt('payment_date', today).order('id').range(a, b)),
    fetchAll<CmvMove>((a, b) => supabase.from('factory_stock_movements').select('ingredient_id, movement_date, kind, quantity, unit_cost, batch_id')
      .order('id').range(a, b)),
  ]);
  if (balance.error || !balance.data) throw new Error(balance.error?.message ?? 'Saldo indisponível.');
  const none = new Map<string, number>();
  const from30 = addDays(today, -30);
  return {
    openingBalance: Number(balance.data.movimentacaoCalculada) + Number(balance.data.saldoInicialTotal),
    bills, settled,
    stockValue: moves.reduce((s, m) => s + movementValue(m, none), 0),
    consumption30d: moves.filter(m => m.kind === 'saida' && m.movement_date >= from30).reduce((s, m) => s - movementValue(m, none), 0),
  };
}

/** Projeção de caixa das próximas 13 semanas e prazos médios. Só leitura. */
export default function TreasuryReport({ onBack }: { onBack: () => void }) {
  const [params, setParams] = useSearchParams();
  const useAverage = params.get('media') !== '0';
  const includeOverdue = params.get('vencidos') === '1';
  const toggle = (key: string, on: boolean, defaultOn: boolean) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (on === defaultOn) next.delete(key); else next.set(key, on ? '1' : '0');
    return next;
  }, { replace: true });

  const today = toLocalISODate(new Date());
  const [data, setData] = useState<Awaited<ReturnType<typeof loadTreasury>> | null>(null);
  const [error, setError] = useState<Error | null>(null);
  // Projeto sem cache de consultas compartilhado: mesma forma de busca dos demais relatórios.
  useEffect(() => {
    let alive = true;
    loadTreasury(today).then(d => { if (alive) setData(d); }).catch(e => { if (alive) setError(e instanceof Error ? e : new Error(String(e))); });
    return () => { alive = false; };
  }, [today]);

  if (!data && !error) {
    return <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Calculando a projeção…</div>;
  }
  if (error || !data) {
    return <div className="space-y-3">
      <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 -ml-2"><ArrowLeft className="h-4 w-4" />Relatórios</Button>
      <Alert variant="destructive"><AlertDescription>Não foi possível calcular a projeção ({error?.message}).</AlertDescription></Alert>
    </div>;
  }

  const runRate = weeklyRunRate(data.settled, today);
  const t = buildTreasury({ openingBalance: data.openingBalance, bills: data.bills, today, weeks: WEEKS, runRate: useAverage ? runRate : null, includeOverdue });
  const pmr = averageTermDays(data.settled, 'receita');
  const pmp = averageTermDays(data.settled, 'despesa');
  const pme = stockDays(data.stockValue, data.consumption30d);
  const cycle = cashCycle(pmr, pme, pmp);
  const lowest = t.weeks[t.semanaMenorSaldo - 1];

  const exportCsv = () => exportToCsv(`projecao-caixa-13-semanas-${today}.csv`,
    ['Semana', 'Início', 'Fim', 'Entradas cadastradas', 'Entradas estimadas', 'Saídas cadastradas', 'Saídas estimadas', 'Resultado', 'Saldo final'],
    t.weeks.map(w => [w.index, csvDate(w.start), csvDate(w.end), csvNumber(w.entradas), csvNumber(w.entradasEstimadas), csvNumber(w.saidas), csvNumber(w.saidasEstimadas), csvNumber(w.resultado), csvNumber(w.saldoFinal)]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 -ml-2"><ArrowLeft className="h-4 w-4" />Relatórios</Button>
          <h1 className="font-heading text-2xl font-bold text-card-foreground">Projeção de Caixa — 13 semanas</h1>
          <p className="text-sm text-muted-foreground">Saldo de hoje mais o que está para entrar e sair, semana a semana. Visão do grupo todo.</p>
        </div>
        <Button variant="outline" size="sm" onClick={exportCsv} className="gap-1.5"><Download className="h-4 w-4" />CSV</Button>
      </div>

      {t.semanaNegativa !== null ? (
        <Alert variant="destructive"><AlertTriangle className="h-4 w-4" />
          <AlertDescription>O caixa fica negativo na semana {t.semanaNegativa} ({dm(t.weeks[t.semanaNegativa - 1].start)} a {dm(t.weeks[t.semanaNegativa - 1].end)}). O ponto mais baixo é {brl(t.menorSaldo)} na semana {t.semanaMenorSaldo}.</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Saldo hoje</p><p className="font-heading text-lg font-bold tabular-nums">{brl(t.saldoInicial)}</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Menor saldo projetado</p><p className={cn('font-heading text-lg font-bold tabular-nums', t.menorSaldo < 0 ? 'text-destructive' : '')}>{brl(t.menorSaldo)}</p><p className="text-[11px] text-muted-foreground">semana {lowest.index} · {dm(lowest.start)} a {dm(lowest.end)}</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Vencidos a receber</p><p className="font-heading text-lg font-bold tabular-nums text-success">{brl(t.vencidosEntradas)}</p></CardContent></Card>
        <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Vencidos a pagar</p><p className="font-heading text-lg font-bold tabular-nums text-destructive">{brl(t.vencidosSaidas)}</p></CardContent></Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="pb-2"><CardTitle className="text-base font-heading">Ciclo financeiro (últimos 90 dias)</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div><p className="text-xs text-muted-foreground">Prazo médio de recebimento</p><p className="font-semibold tabular-nums">{days(pmr)}</p></div>
            <div><p className="text-xs text-muted-foreground">Prazo médio de estoque</p><p className="font-semibold tabular-nums">{days(pme)}</p></div>
            <div><p className="text-xs text-muted-foreground">Prazo médio de pagamento</p><p className="font-semibold tabular-nums">{days(pmp)}</p></div>
            <div><p className="text-xs text-muted-foreground">Ciclo financeiro</p><p className={cn('font-semibold tabular-nums', cycle !== null && cycle > 0 ? 'text-destructive' : cycle !== null ? 'text-success' : '')}>{days(cycle)}</p></div>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Recebimento + estoque − pagamento, contando da competência até a baixa e ponderado pelo valor. Acima de zero, a empresa paga antes de receber e financia a operação com o próprio caixa.
            {pme === null ? ' Sem baixas de estoque nos últimos 30 dias, o prazo de estoque fica de fora da conta.' : ''}
          </p>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-heading">Semana a semana</CardTitle>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
            <div className="flex items-center gap-2"><Switch id="media" checked={useAverage} onCheckedChange={v => toggle('media', v, true)} /><Label htmlFor="media" className="cursor-pointer text-sm">Completar com a média das últimas 8 semanas</Label></div>
            <div className="flex items-center gap-2"><Switch id="vencidos" checked={includeOverdue} onCheckedChange={v => toggle('vencidos', v, false)} /><Label htmlFor="vencidos" className="cursor-pointer text-sm">Contar os vencidos na semana 1</Label></div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Semana</TableHead><TableHead className="text-right">Entradas</TableHead><TableHead className="text-right">Saídas</TableHead>
                <TableHead className="text-right">Resultado</TableHead><TableHead className="text-right">Saldo final</TableHead>
              </TableRow></TableHeader>
              <TableBody>{t.weeks.map(w => (
                <TableRow key={w.index} className={w.saldoFinal < 0 ? 'bg-destructive/5' : undefined}>
                  <TableCell className="whitespace-nowrap"><span className="font-medium">{w.index}</span> <span className="text-xs text-muted-foreground">{dm(w.start)} a {dm(w.end)}</span></TableCell>
                  <TableCell className="text-right tabular-nums">{brl(w.entradas + w.entradasEstimadas)}{w.entradasEstimadas > 0 && <span className="block text-[10px] text-muted-foreground">{brl(w.entradasEstimadas)} estimado</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">{brl(w.saidas + w.saidasEstimadas)}{w.saidasEstimadas > 0 && <span className="block text-[10px] text-muted-foreground">{brl(w.saidasEstimadas)} estimado</span>}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', w.resultado < 0 ? 'text-destructive' : 'text-success')}>{brl(w.resultado)}</TableCell>
                  <TableCell className={cn('text-right font-semibold tabular-nums', w.saldoFinal < 0 ? 'text-destructive' : '')}>{brl(w.saldoFinal)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Cada semana parte das contas a pagar e a receber cadastradas.{useAverage ? ` Onde elas ficam abaixo da média do que entrou (${brl(runRate.entradas)}) e saiu (${brl(runRate.saidas)}) por semana, a diferença entra como estimativa — nunca soma os dois.` : ''} Nada é lançado por esta tela.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
