import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MARGIN_DROP_ALERT_PTS, marginAlerts, type MarginBaseline, type PricingRow } from '@/lib/pricingRules';
import { dbErrorHint } from '@/lib/priceHistory';

const num = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
type Baseline = MarginBaseline & { product_id: string; reviewed_at: string };
export interface AlertRow { id: string; name: string; calc: PricingRow }

/**
 * Avisa quando a margem de um produto piora em relação à última revisão (por exemplo, depois de uma alta de insumo).
 * "Revisado" grava as margens de hoje como nova referência. Só controle de revisão: não altera preços e não lança no financeiro.
 */
export function MarginAlerts({ rows, onSelect }: { rows: AlertRow[]; onSelect: (id: string) => void }) {
  const { toast } = useToast();
  const [baselines, setBaselines] = useState<Map<string, Baseline> | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('pricing_baselines').select('product_id,factory_margin_pct,store_margin_pct,reviewed_at');
    if (error) { toast({ title: 'Não foi possível carregar a referência de margens', description: dbErrorHint(error.message, '17d-referencia-de-margens.sql'), variant: 'destructive' }); return; }
    setBaselines(new Map((data ?? []).map(b => [b.product_id, b as Baseline])));
  }, [toast]);
  useEffect(() => { void load(); }, [load]);

  const alerts = useMemo(() => rows.flatMap(r => { const list = marginAlerts(r.calc, baselines?.get(r.id)); return list.length ? [{ row: r, list }] : []; }), [rows, baselines]);
  const withMargin = rows.filter(r => r.calc.factoryMarginPct !== null || r.calc.storeMarginPct !== null);
  const withoutBaseline = baselines ? withMargin.filter(r => !baselines.has(r.id)).length : 0;
  const lastReview = baselines && baselines.size ? [...baselines.values()].map(b => b.reviewed_at).sort().at(-1) : null;

  const review = async (list: AlertRow[], message: string) => {
    if (!list.length) return;
    setBusy(true);
    const { error } = await supabase.from('pricing_baselines').upsert(list.map(r => ({
      product_id: r.id, factory_margin_pct: r.calc.factoryMarginPct, store_margin_pct: r.calc.storeMarginPct, factory_cost: r.calc.factoryCost, store_cost: r.calc.storeCost,
    })), { onConflict: 'product_id' });
    setBusy(false);
    if (error) { toast({ title: 'Não foi possível salvar a revisão', description: error.message, variant: 'destructive' }); return; }
    toast({ title: message, description: `${list.length} produto(s).` });
    void load();
  };

  if (!baselines) return null;
  if (!baselines.size) {
    if (!withMargin.length) return null;
    return <Card className="rounded-2xl"><CardContent className="flex flex-wrap items-center justify-between gap-2 p-3">
      <p className="text-sm text-muted-foreground">Salve as margens de hoje como referência: depois disso o painel avisa quando alguma piorar (por exemplo, com a alta de um insumo).</p>
      <Button mutation size="sm" disabled={busy} onClick={() => void review(withMargin, 'Referência de margens salva')}>Salvar margens como referência</Button>
    </CardContent></Card>;
  }
  return (
    <Card className={`rounded-2xl ${alerts.length ? 'border-warning' : ''}`}><CardContent className="space-y-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">{alerts.length ? <><AlertTriangle className="h-4 w-4 text-warning" />{alerts.length} produto(s) com margem pior desde a última revisão</> : 'Nenhuma margem piorou desde a última revisão'}
          {lastReview && <span className="text-xs font-normal text-muted-foreground">revisão de {fmt(lastReview)}</span>}</p>
        <Button mutation size="sm" variant="outline" disabled={busy} onClick={() => void review(withMargin, 'Referência de margens atualizada')}>{alerts.length ? 'Marcar tudo como revisado' : 'Atualizar referência'}</Button>
      </div>
      {!!alerts.length && <ul className="divide-y text-sm">{alerts.map(({ row, list }) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
        <div><button type="button" className="font-medium underline-offset-2 hover:underline" onClick={() => onSelect(row.id)}>{row.name}</button>
          <span className="block text-xs text-muted-foreground">{list.map(a => `${a.scope === 'fabrica' ? 'Fábrica' : 'Loja'}: ${num(a.from)}% → ${num(a.to)}% (−${num(a.dropPts)} pt)`).join(' · ')}</span></div>
        <div className="flex items-center gap-2">{list.some(a => a.levelTo !== a.levelFrom) && <Badge variant="outline">mudou de faixa</Badge>}
          <Button mutation size="sm" variant="ghost" disabled={busy} onClick={() => void review([row], 'Produto revisado')}>Revisado</Button></div>
      </li>)}</ul>}
      <p className="text-xs text-muted-foreground">Avisa quando a margem cai {MARGIN_DROP_ALERT_PTS} pontos ou mais, ou muda para uma faixa pior, em relação às margens salvas na revisão.{withoutBaseline ? ` ${withoutBaseline} produto(s) ainda sem referência: entram ao atualizar a referência.` : ''}</p>
    </CardContent></Card>
  );
}
