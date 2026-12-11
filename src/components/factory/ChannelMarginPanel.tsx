import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SALES_CHANNELS, channelFeesPct, channelMargin, parsePercentInput, priceForChannelMargin, type ChannelRates, type SalesChannelKey } from '@/lib/pricingRules';
import type { MarginLevel } from '@/lib/factoryRules';
import { dbErrorHint } from '@/lib/priceHistory';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const plain = (v: number) => String(v).replace('.', ',');
const levelClass: Record<MarginLevel, string> = { boa: 'border-transparent bg-success text-success-foreground', atencao: 'border-transparent bg-warning text-warning-foreground', baixa: 'border-transparent bg-destructive text-destructive-foreground' };
const FIELDS: { key: keyof ChannelRates; label: string }[] = [
  { key: 'commission_pct', label: 'Comissão do canal (%)' },
  { key: 'payment_fee_pct', label: 'Taxa de pagamento (%)' },
  { key: 'tax_pct', label: 'Imposto sobre a venda (%)' },
];
const EMPTY: ChannelRates = { commission_pct: 0, payment_fee_pct: 0, tax_pct: 0 };

export interface ChannelProduct { id: string; name: string; storeCost: number | null; price: number }

/** Margem real por canal: preço de balcão − taxas do canal − custo na vitrine. Informativo: não lança no financeiro. */
export function ChannelMarginPanel({ products }: { products: ChannelProduct[] }) {
  const readOnly = useReadOnlyProfile();
  const { toast } = useToast();
  const [rates, setRates] = useState<Record<SalesChannelKey, ChannelRates>>({ balcao: EMPTY, ifood: EMPTY, eventos: EMPTY });
  const [loaded, setLoaded] = useState(false);
  const [targetText, setTargetText] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('channel_fee_rates').select('*');
    if (error) { toast({ title: 'Não foi possível carregar as taxas dos canais', description: dbErrorHint(error.message, '17b-taxas-por-canal.sql'), variant: 'destructive' }); return; }
    setRates(prev => { const next = { ...prev }; (data ?? []).forEach(r => { next[r.channel as SalesChannelKey] = { commission_pct: Number(r.commission_pct), payment_fee_pct: Number(r.payment_fee_pct), tax_pct: Number(r.tax_pct) }; }); return next; });
    setLoaded(true);
  }, [toast]);
  useEffect(() => { void load(); }, [load]);

  const saveRate = async (channel: SalesChannelKey, field: keyof ChannelRates, input: HTMLInputElement) => {
    const value = parsePercentInput(input.value);
    const current = rates[channel][field];
    if (value === null) { input.value = plain(current); toast({ title: 'Percentual inválido', description: 'Digite um número de 0 a 100, por exemplo 12,5. O valor anterior foi mantido.', variant: 'destructive' }); return; }
    if (value === current) return;
    if (channelFeesPct({ ...rates[channel], [field]: value }) >= 100) { input.value = plain(current); toast({ title: 'Taxas somam 100% ou mais', description: 'A soma de comissão, taxa de pagamento e imposto precisa ficar abaixo de 100%.', variant: 'destructive' }); return; }
    const { error } = await supabase.from('channel_fee_rates').update({ [field]: value }).eq('channel', channel);
    if (error) { input.value = plain(current); toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }); return; }
    void load();
  };

  const target = Number(targetText.replace(',', '.'));
  const allZero = SALES_CHANNELS.every(c => channelFeesPct(rates[c.key]) === 0);

  return (
    <section className="space-y-3" aria-label="Margem por canal">
      <div><h2 className="font-heading text-lg font-semibold">Margem real por canal</h2>
        <p className="text-sm text-muted-foreground">Desconta do preço de balcão as taxas de cada canal antes de comparar com o custo na vitrine. As taxas são as contratadas pela empresa; nada vem preenchido por suposição. Informativo: não lança no financeiro.</p></div>

      <div className="grid gap-3 md:grid-cols-3">
        {SALES_CHANNELS.map(c => <div key={c.key} className="rounded-2xl border p-3">
          <p className="mb-2 font-medium">{c.label} <span className="text-xs font-normal text-muted-foreground">total {num(channelFeesPct(rates[c.key]))}%</span></p>
          <div className="space-y-2">{FIELDS.map(f => <div key={f.key}><Label htmlFor={`${c.key}-${f.key}`} className="text-xs">{f.label}</Label>
            <Input id={`${c.key}-${f.key}`} readOnly={readOnly} key={`${c.key}${f.key}${rates[c.key][f.key]}`} className="h-8 w-28 text-right" inputMode="decimal" defaultValue={plain(rates[c.key][f.key])} onBlur={readOnly ? undefined : (e => void saveRate(c.key, f.key, e.target))} /></div>)}</div>
        </div>)}
      </div>
      {loaded && allZero && <p className="text-sm text-muted-foreground">Nenhuma taxa cadastrada ainda: as margens abaixo ainda não descontam nada. Preencha as taxas de cada canal.</p>}

      <div><Label htmlFor="canal-margem">Margem desejada depois das taxas (%)</Label><Input id="canal-margem" className="w-44" inputMode="decimal" placeholder="ex.: 60" value={targetText} onChange={e => setTargetText(e.target.value)} /></div>

      <div className="overflow-x-auto rounded-2xl border">
        <Table className="min-w-[48rem]">
          <TableHeader>
            <TableRow><TableHead rowSpan={2}>Produto</TableHead><TableHead rowSpan={2} className="text-right">Custo na vitrine</TableHead><TableHead rowSpan={2} className="text-right">Preço de balcão</TableHead>
              {SALES_CHANNELS.map(c => <TableHead key={c.key} colSpan={2} className="border-l text-center">{c.label}</TableHead>)}</TableRow>
            <TableRow>{SALES_CHANNELS.map(c => <><TableHead key={`${c.key}l`} className="border-l text-right">Lucro</TableHead><TableHead key={`${c.key}m`} className="text-right">Margem</TableHead></>)}</TableRow>
          </TableHeader>
          <TableBody>{products.map(p => <TableRow key={p.id}>
            <TableCell className="font-medium">{p.name}</TableCell>
            <TableCell className="text-right">{p.storeCost === null ? '—' : money(p.storeCost)}</TableCell>
            <TableCell className="text-right">{p.price > 0 ? money(p.price) : '—'}</TableCell>
            {SALES_CHANNELS.map(c => { const m = channelMargin(p.storeCost, p.price, rates[c.key]); const suggestion = targetText ? priceForChannelMargin(p.storeCost, rates[c.key], target) : null;
              return <><TableCell key={`${c.key}l`} className="border-l text-right">{m ? money(m.profit) : '—'}</TableCell>
                <TableCell key={`${c.key}m`} className="text-right">{m ? <Badge className={levelClass[m.level]}>{num(m.marginPct)}%</Badge> : '—'}
                  {suggestion !== null && suggestion !== p.price && <span className="block text-xs text-muted-foreground">preço p/ {num(target)}%: {money(suggestion)}</span>}</TableCell></>; })}
          </TableRow>)}</TableBody>
        </Table>
        {!products.length && <p className="p-4 text-sm text-muted-foreground">Nenhum produto com custo calculado.</p>}
      </div>
      <p className="text-xs text-muted-foreground">Lucro = preço de balcão − taxas do canal − custo na vitrine. Margem = lucro ÷ preço de balcão (verde a partir de 60%, amarelo a partir de 40%). O produto tem um só preço de balcão, então o mesmo preço vale para os três canais; o preço sugerido mostra quanto cobrar para atingir a margem desejada em cada um.</p>
    </section>
  );
}
