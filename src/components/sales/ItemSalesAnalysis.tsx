import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { abcCurve, flavorRanking, itemsSummary, matchProduct, parseItemsSold, type ItemsReport, type AbcClass } from '@/lib/itemSalesRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const abcColor: Record<AbcClass, string> = { A: 'bg-primary text-primary-foreground', B: 'bg-secondary text-secondary-foreground', C: 'bg-muted text-muted-foreground' };
type Product = { id: string; name: string; code: string | null; price: number };

export function ItemSalesAnalysis() {
  const { toast } = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<(ItemsReport & { file: string }) | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<'all' | AbcClass>('all');
  const [search, setSearch] = useState('');
  useEffect(() => { supabase.from('crm_products').select('id,name,code,price').eq('active', true).then(({ data }) => setProducts((data ?? []) as Product[])); }, []);

  const read = async (f?: File) => {
    if (!f) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const r = parseItemsSold(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
    if (ref.current) ref.current.value = '';
    if (!r.items.length) { toast({ title: 'Não encontrei itens na planilha', description: 'Use o relatório "Itens vendidos" da Saipos.', variant: 'destructive' }); return; }
    setReport({ ...r, file: f.name });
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
      <p className="text-sm text-muted-foreground">{report ? `${report.file} · ${report.from ?? '?'} a ${report.to ?? '?'}` : 'Relatório "Itens vendidos" da Saipos (.xlsx). A análise é só para consulta: nada é gravado e o DRE não muda.'}</p>
    </CardContent></Card>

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
          <TableBody>{rows.map(i => { const p = matchProduct(i.name, products); return <TableRow key={i.name}>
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
