import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Save } from 'lucide-react';
import { Legend, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { abcCurve, flavorRanking, itemsSummary, matchProduct, parseItemsSold, reportMonth, itemsTimeline, type ItemsReport, type SoldItem, type SoldOption, type AbcClass } from '@/lib/itemSalesRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const abcColor: Record<AbcClass, string> = { A: 'bg-primary text-primary-foreground', B: 'bg-secondary text-secondary-foreground', C: 'bg-muted text-muted-foreground' };
type Product = { id: string; name: string; code: string | null; price: number };
type Saved = { id: string; unit_id: string; month: string; period_from: string | null; period_to: string | null; source_file: string | null; revenue: number; units: number; items: SoldItem[]; options: SoldOption[] };
const monthLabel = (m: string) => { const [y, mo] = m.split('-'); return `${mo}/${y}`; };

export function ItemSalesAnalysis({ units }: { units: { id: string; name: string }[] }) {
  const { toast } = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<(ItemsReport & { file: string }) | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<'all' | AbcClass>('all');
  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState('');
  const [month, setMonth] = useState('');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [histUnit, setHistUnit] = useState('all');
  const loadSaved = async () => {
    const { data } = await supabase.from('store_item_reports').select('id,unit_id,month,period_from,period_to,source_file,revenue,units,items,options').order('month');
    setSaved((data ?? []) as unknown as Saved[]);
  };
  useEffect(() => { void loadSaved(); }, []);
  const save = async () => {
    if (!report || !unit || !month) return;
    const exists = saved.some(r => r.unit_id === unit && r.month.startsWith(month));
    if (exists && !window.confirm('Já existe relatório salvo para essa loja e mês. Substituir?')) return;
    const s = itemsSummary(report.items);
    const { error } = await supabase.from('store_item_reports').upsert({ unit_id: unit, month: `${month}-01`, period_from: report.from, period_to: report.to, source_file: report.file, revenue: s.revenue, units: s.units, items: report.items as never, options: report.options as never }, { onConflict: 'unit_id,month' });
    if (error) { toast({ title: 'Não foi possível salvar', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Relatório salvo', description: `${units.find(u => u.id === unit)?.name} · ${monthLabel(month)}` }); void loadSaved();
  };
  const openSaved = (r: Saved) => { setReport({ from: r.period_from, to: r.period_to, items: r.items, options: r.options, file: r.source_file ?? 'Relatório salvo' }); setUnit(r.unit_id); setMonth(r.month.slice(0, 7)); };
  const unitName = (id: string) => units.find(u => u.id === id)?.name ?? '—';
  const histRows = saved.filter(r => histUnit === 'all' || r.unit_id === histUnit);
  const timeline = useMemo(() => itemsTimeline(histRows), [saved, histUnit]);
  const monthly = useMemo(() => timeline.months.map(m => { const o: Record<string, string | number> = { month: monthLabel(m) }; for (const r of saved.filter(x => x.month.startsWith(m))) o[unitName(r.unit_id)] = Number(r.revenue); return o; }), [saved, timeline, units]);
  const chartUnits = [...new Set(saved.map(r => unitName(r.unit_id)))];
  const colors = ['hsl(var(--primary))', 'hsl(var(--secondary))', 'hsl(var(--accent))', '#D89B2B'];
  useEffect(() => { supabase.from('crm_products').select('id,name,code,price').eq('active', true).then(({ data }) => setProducts((data ?? []) as Product[])); }, []);

  const read = async (f?: File) => {
    if (!f) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const r = parseItemsSold(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
    if (ref.current) ref.current.value = '';
    if (!r.items.length) { toast({ title: 'Não encontrei itens na planilha', description: 'Use o relatório "Itens vendidos" da Saipos.', variant: 'destructive' }); return; }
    setReport({ ...r, file: f.name }); setMonth(reportMonth(r.from) ?? '');
  };

  const abc = useMemo(() => abcCurve(report?.items ?? []), [report]);
  const sum = useMemo(() => itemsSummary(report?.items ?? []), [report]);
  const flavors = useMemo(() => flavorRanking(report?.options ?? []).slice(0, 15), [report]);
  const classes = useMemo(() => (['A', 'B', 'C'] as AbcClass[]).map(c => { const r = abc.filter(i => i.abc === c); return { c, n: r.length, total: r.reduce((s, i) => s + i.total, 0) }; }), [abc]);
  const rows = abc.filter(i => (filter === 'all' || i.abc === filter) && i.name.toLowerCase().includes(search.toLowerCase()));
  const unmatched = abc.filter(i => !matchProduct(i.name, products)).length;
  const top = abc.slice(0, 10).map(i => ({ name: i.name.replace(/^Diversos - /, '').slice(0, 28), total: Math.round(i.total) }));

  return <div className="space-y-4">
    <Card><CardContent className="flex flex-wrap items-center gap-3 pt-6">
      <input ref={ref} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => void read(e.target.files?.[0])} />
      <Button onClick={() => ref.current?.click()}><FileUp className="mr-1 h-4 w-4" />Abrir relatório de itens vendidos</Button>
      {report && <>
        <Select value={unit} onValueChange={setUnit}><SelectTrigger className="w-48" aria-label="Loja do relatório"><SelectValue placeholder="Loja do relatório" /></SelectTrigger><SelectContent>{units.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select>
        <Input type="month" aria-label="Mês do relatório" value={month} onChange={e => setMonth(e.target.value)} className="w-40" />
        <Button mutation variant="secondary" disabled={!unit || !month} onClick={() => void save()}><Save className="mr-1 h-4 w-4" />Salvar relatório</Button>
      </>}
      <p className="text-sm text-muted-foreground">{report ? `${report.file} · ${report.from ?? '?'} a ${report.to ?? '?'}` : 'Relatório "Itens vendidos" da Saipos (.xlsx). Salve por loja e mês para comparar ao longo do tempo. O DRE não muda.'}</p>
    </CardContent></Card>

    {saved.length > 0 && <Card><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
      <CardTitle className="text-base">Histórico por mês e loja</CardTitle>
      <Select value={histUnit} onValueChange={setHistUnit}><SelectTrigger className="w-48" aria-label="Loja do histórico"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as lojas</SelectItem>{units.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select>
    </CardHeader><CardContent className="space-y-4">
      <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}>
        <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis tickFormatter={v => `R$${(v / 1000).toFixed(0)}k`} /><Tooltip formatter={(v: number) => money(v)} /><Legend />
        {chartUnits.filter(n => histUnit === 'all' || n === unitName(histUnit)).map((n, i) => <Bar key={n} dataKey={n} stackId="a" fill={colors[i % colors.length]} />)}
      </BarChart></ResponsiveContainer></div>
      <div className="flex flex-wrap gap-2">{histRows.map(r => <Button key={r.id} size="sm" variant="outline" onClick={() => openSaved(r)}>{unitName(r.unit_id)} · {monthLabel(r.month.slice(0, 7))} · {money(Number(r.revenue))}</Button>)}</div>
      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Item (quantidade por mês)</TableHead>{timeline.months.map(m => <TableHead key={m} className="text-right">{monthLabel(m)}</TableHead>)}<TableHead className="text-right">Variação</TableHead></TableRow></TableHeader>
        <TableBody>{timeline.rows.slice(0, 30).map(r => <TableRow key={r.name}><TableCell>{r.name}</TableCell>
          {timeline.months.map(m => <TableCell key={m} className="text-right">{r.byMonth[m]?.quantity?.toLocaleString('pt-BR') ?? '—'}</TableCell>)}
          <TableCell className={`text-right font-medium ${r.change == null ? 'text-muted-foreground' : r.change >= 0 ? 'text-green-600' : 'text-destructive'}`}>{r.change == null ? '—' : `${r.change >= 0 ? '+' : ''}${pct(r.change)}`}</TableCell></TableRow>)}</TableBody></Table></div>
    </CardContent></Card>}

    {report && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Faturamento dos itens', money(sum.revenue)], ['Unidades vendidas', sum.units.toLocaleString('pt-BR')], ['Preço médio por item', money(sum.avgPrice)], ['Itens diferentes', String(sum.skus)]].map(([l, v]) =>
          <Card key={l}><CardContent className="pt-6"><p className="text-xs text-muted-foreground">{l}</p><p className="text-xl font-bold">{v}</p></CardContent></Card>)}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {classes.map(k => <Card key={k.c}><CardContent className="pt-6">
          <div className="flex items-center gap-2"><Badge className={abcColor[k.c]}>Curva {k.c}</Badge><span className="text-sm text-muted-foreground">{k.n} itens</span></div>
          <p className="mt-2 text-lg font-semibold">{money(k.total)}</p>
          <p className="text-xs text-muted-foreground">{pct(sum.revenue ? k.total / sum.revenue * 100 : 0)} do faturamento</p>
        </CardContent></Card>)}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle className="text-base">Top 10 por faturamento</CardTitle></CardHeader><CardContent className="h-80">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={top} layout="vertical" margin={{ left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" tickFormatter={v => `R$${(v / 1000).toFixed(0)}k`} /><YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v: number) => money(v)} /><Bar dataKey="total" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
          </BarChart></ResponsiveContainer>
        </CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Sabores mais escolhidos nos combos</CardTitle></CardHeader><CardContent className="h-80 overflow-auto">
          {flavors.length ? <Table><TableBody>{flavors.map((f, i) => <TableRow key={f.name}><TableCell className="w-8 text-muted-foreground">{i + 1}</TableCell><TableCell>{f.name}</TableCell><TableCell className="text-right font-medium">{f.quantity.toLocaleString('pt-BR')} un.</TableCell></TableRow>)}</TableBody></Table>
            : <p className="text-sm text-muted-foreground">O relatório não traz as opções dos combos.</p>}
        </CardContent></Card>
      </div>

      <Card><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">Itens vendidos {unmatched > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{unmatched} sem produto igual no cadastro</span>}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Buscar item" value={search} onChange={e => setSearch(e.target.value)} className="w-44" />
          {(['all', 'A', 'B', 'C'] as const).map(c => <Button key={c} size="sm" variant={filter === c ? 'default' : 'outline'} onClick={() => setFilter(c)}>{c === 'all' ? 'Todos' : `Curva ${c}`}</Button>)}
        </div>
      </CardHeader><CardContent className="overflow-x-auto">
        <Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Curva</TableHead><TableHead className="text-right">Qtd.</TableHead><TableHead className="text-right">Faturamento</TableHead><TableHead className="text-right">% do total</TableHead><TableHead className="text-right">% acumulado</TableHead><TableHead className="text-right">Preço médio</TableHead><TableHead className="text-right">Preço no cadastro</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map((i, idx) => { const p = matchProduct(i.name, products); return <TableRow key={`${i.name}-${idx}`}>
            <TableCell>{i.name}{p?.code && <span className="ml-2 text-xs text-muted-foreground">SKU {p.code}</span>}</TableCell>
            <TableCell><Badge className={abcColor[i.abc]}>{i.abc}</Badge></TableCell>
            <TableCell className="text-right">{i.quantity.toLocaleString('pt-BR')}</TableCell>
            <TableCell className="text-right font-medium">{money(i.total)}</TableCell>
            <TableCell className="text-right">{pct(i.share)}</TableCell>
            <TableCell className="text-right">{pct(i.cumulative)}</TableCell>
            <TableCell className="text-right">{money(i.avgPrice)}</TableCell>
            <TableCell className="text-right text-muted-foreground">{p ? money(Number(p.price)) : '—'}</TableCell>
          </TableRow>; })}</TableBody></Table>
      </CardContent></Card>
    </>}
  </div>;
}
