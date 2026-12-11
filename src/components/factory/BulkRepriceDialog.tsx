import { useMemo, useState } from 'react';
import { Percent } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { MarginLevel } from '@/lib/factoryRules';
import { parsePercentInput, repricePlan, type RepriceScope, type RetailEnding } from '@/lib/pricingRules';
import type { PricingProduct } from '@/components/factory/PricingPanel';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const levelClass: Record<MarginLevel, string> = { boa: 'border-transparent bg-success text-success-foreground', atencao: 'border-transparent bg-warning text-warning-foreground', baixa: 'border-transparent bg-destructive text-destructive-foreground' };
const SCOPES: { value: RepriceScope; label: string }[] = [{ value: 'ambos', label: 'Fábrica e balcão, em cadeia' }, { value: 'fabrica', label: 'Só preço para a loja (fábrica)' }, { value: 'loja', label: 'Só preço de balcão' }];
const ENDINGS: { value: RetailEnding; label: string }[] = [{ value: 'final90', label: 'Terminar em ,90' }, { value: 'meio', label: 'Terminar em ,00 ou ,50' }, { value: 'exato', label: 'Centavos exatos' }];

interface Row { product: PricingProduct; recipeUnitCost: number | null; category: string }
interface Props { rows: Row[]; categories: [string, string][]; defaultMargin: string; defaultCmv: string; defaultCategory: string; onChanged: () => void }

/** Reajuste em lote: calcula os preços pelos alvos de margem e CMV, mostra antes → depois e grava só os produtos marcados, todos de uma vez. Não lança no financeiro. */
export function BulkRepriceDialog({ rows, categories, defaultMargin, defaultCmv, defaultCategory, onChanged }: Props) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<RepriceScope>('ambos');
  const [marginText, setMarginText] = useState('');
  const [cmvText, setCmvText] = useState('');
  const [ending, setEnding] = useState<RetailEnding>('final90');
  const [category, setCategory] = useState('');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const start = () => { setMarginText(defaultMargin); setCmvText(defaultCmv); setCategory(defaultCategory); setExcluded(new Set()); setOpen(true); };

  const useFactory = scope !== 'loja', useStore = scope !== 'fabrica';
  const margin = marginText.trim() ? parsePercentInput(marginText) : null;
  const cmv = cmvText.trim() ? parsePercentInput(cmvText) : null;
  const marginOk = !useFactory || (margin !== null && margin > 0 && margin < 100);
  const cmvOk = !useStore || (cmv !== null && cmv > 0);
  const ready = marginOk && cmvOk;

  const plans = useMemo(() => (!ready ? [] : rows.filter(r => !category || r.category === category).map(r => ({
    ...r,
    plan: repricePlan({ packageCost: r.recipeUnitCost, transport_pack_cost: r.product.transport_pack_cost, factory_price: r.product.factory_price, store_finish_cost: r.product.store_finish_cost, store_pack_cost: r.product.store_pack_cost, price: r.product.price },
      { scope, marginPct: margin ?? 0, cmvPct: cmv ?? 0, ending }),
  }))), [ready, rows, category, scope, margin, cmv, ending]);
  const changing = plans.filter(p => p.plan.factory || p.plan.price);
  const noCost = plans.filter(p => p.plan.noCost).length;
  const onTarget = plans.length - changing.length - noCost;
  const picked = changing.filter(p => !excluded.has(p.product.id));
  const toggle = (id: string) => setExcluded(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAll = () => setExcluded(picked.length === changing.length ? new Set(changing.map(p => p.product.id)) : new Set());

  const apply = async () => {
    if (!picked.length) return;
    setSaving(true);
    const items = picked.map(({ product: p, plan }) => ({
      id: p.id, name: p.name,
      ...(plan.factory ? { factory_price: plan.factory.to, factory_price_from: p.factory_price === null ? null : Number(p.factory_price) } : {}),
      ...(plan.price ? { price: plan.price.to, price_from: p.price === null ? null : Number(p.price) } : {}),
    }));
    const { error } = await supabase.rpc('apply_bulk_prices', { p: items as never });
    setSaving(false);
    if (error) { toast({ title: 'Nada foi gravado', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Preços reajustados', description: `${picked.length} produto(s) atualizado(s). Margens e CMV já foram recalculados.` });
    onChanged(); setOpen(false);
  };

  const change = (c: { from: number | null; to: number } | null, current: number | null) => (c
    ? <><span className="text-muted-foreground">{c.from ? money(c.from) : 'sem preço'} → </span><span className="font-semibold">{money(c.to)}</span>{!!c.from && <span className="block text-xs text-muted-foreground">{c.to >= c.from ? '+' : ''}{num(((c.to - c.from) / c.from) * 100)}%</span>}</>
    : <span className="text-muted-foreground">{current ? `${money(current)} (mantido)` : '—'}</span>);
  const badge = (pct: number | null, level: MarginLevel | null) => (pct === null || !level ? <span className="text-muted-foreground">—</span> : <Badge className={levelClass[level]}>{num(pct)}%</Badge>);

  return <>
    <Button mutation variant="outline" className="gap-1" onClick={start}><Percent className="h-4 w-4" />Reajuste em lote</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col">
        <DialogHeader><DialogTitle>Reajuste de preços em lote</DialogTitle>
          <DialogDescription>Informe a margem e o CMV desejados e confira o antes e depois de cada produto. Só os produtos marcados são gravados, todos de uma vez, e nada gera lançamento financeiro.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div><Label>O que reajustar</Label>
            <Select value={scope} onValueChange={v => setScope(v as RepriceScope)}><SelectTrigger className="w-60" aria-label="O que reajustar"><SelectValue /></SelectTrigger>
              <SelectContent>{SCOPES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
          {useFactory && <div><Label htmlFor="lote-margem">Margem da fábrica (%)</Label><Input id="lote-margem" className="w-40" inputMode="decimal" placeholder="ex.: 35" value={marginText} onChange={e => setMarginText(e.target.value)} /></div>}
          {useStore && <div><Label htmlFor="lote-cmv">CMV da loja (%)</Label><Input id="lote-cmv" className="w-36" inputMode="decimal" placeholder="ex.: 25" value={cmvText} onChange={e => setCmvText(e.target.value)} /></div>}
          {useStore && <div><Label>Arredondar preço de balcão</Label>
            <Select value={ending} onValueChange={v => setEnding(v as RetailEnding)}><SelectTrigger className="w-52" aria-label="Arredondar preço de balcão"><SelectValue /></SelectTrigger>
              <SelectContent>{ENDINGS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>}
          <div><Label>Categoria</Label>
            <Select value={category || 'todas'} onValueChange={v => setCategory(v === 'todas' ? '' : v)}><SelectTrigger className="w-48" aria-label="Categoria do reajuste"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="todas">Todas</SelectItem>{categories.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
        </div>
        {useStore && <p className="text-xs text-muted-foreground">O arredondamento vale só para o preço de balcão e é sempre para cima, para o CMV não passar do desejado. O preço para a loja fica em centavos exatos.</p>}

        {!ready ? <p className="text-sm text-muted-foreground">{useFactory && !marginOk ? 'Informe a margem desejada da fábrica, entre 0 e 100%.' : 'Informe o CMV desejado da loja, entre 0 e 100%.'}</p> : <>
          <p className="text-sm" role="status">{changing.length} produto(s) com preço a reajustar · {onTarget} já no alvo{noCost ? ` · ${noCost} sem ficha técnica pronta, fora do reajuste` : ''}</p>
          {!!changing.length && <div className="min-h-0 flex-1 overflow-auto rounded-2xl border">
            <Table className="min-w-[52rem]">
              <TableHeader><TableRow>
                <TableHead className="w-8"><Checkbox checked={picked.length === changing.length} onCheckedChange={toggleAll} aria-label="Marcar ou desmarcar todos" /></TableHead>
                <TableHead>Produto</TableHead>
                {useFactory && <><TableHead className="border-l text-right">Custo na fábrica</TableHead><TableHead className="text-right">Preço para a loja</TableHead><TableHead className="text-right">Margem nova</TableHead></>}
                {useStore && <><TableHead className="border-l text-right">Custo na vitrine</TableHead><TableHead className="text-right">Preço de balcão</TableHead><TableHead className="text-right">CMV novo</TableHead></>}
              </TableRow></TableHeader>
              <TableBody>{changing.map(({ product: p, plan }) => <TableRow key={p.id} className={excluded.has(p.id) ? 'opacity-50' : undefined}>
                <TableCell><Checkbox checked={!excluded.has(p.id)} onCheckedChange={() => toggle(p.id)} aria-label={`Reajustar ${p.name}`} /></TableCell>
                <TableCell className="font-medium">{p.name}</TableCell>
                {useFactory && <><TableCell className="border-l text-right">{plan.after.factoryCost === null ? '—' : money(plan.after.factoryCost)}</TableCell>
                  <TableCell className="text-right">{change(plan.factory, plan.before.factoryPrice)}</TableCell>
                  <TableCell className="text-right">{badge(plan.after.factoryMarginPct, plan.after.factoryLevel)}</TableCell></>}
                {useStore && <><TableCell className="border-l text-right">{plan.after.storeCost === null ? '—' : money(plan.after.storeCost)}</TableCell>
                  <TableCell className="text-right">{change(plan.price, plan.before.price)}</TableCell>
                  <TableCell className="text-right">{badge(plan.after.cmvPct, plan.after.storeLevel)}</TableCell></>}
              </TableRow>)}</TableBody>
            </Table>
          </div>}
        </>}
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Voltar</Button>
          <Button mutation disabled={!ready || !picked.length || saving} onClick={() => void apply()}>{ready && picked.length ? `Aplicar ${picked.length} reajuste(s)` : 'Nada para aplicar'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
