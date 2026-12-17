import { useEffect, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { parseItemsSold } from '@/lib/itemSalesRules';
import { channelTotals, parseSaiposSheet, type SaiposSale } from '@/lib/channelRules';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
type Row = { channel: string; gross: number; net: number; status: string | null; unit_id: string | null };

export function StoreSales({ units }: { units: { id: string; name: string }[] }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const ref = useRef<HTMLInputElement>(null);
  const [unit, setUnit] = useState('');
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [preview, setPreview] = useState<{ file: string; sales: SaiposSale[] } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const load = async () => {
    const from = `${month}-01`; const [y, m] = month.split('-').map(Number); const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const [s, i] = await Promise.all([
      supabase.from('store_sales').select('channel,gross,net,status,unit_id').gte('sold_at', from).lte('sold_at', to).limit(5000),
      supabase.from('ifood_orders').select('order_amount,status,ordered_at,ifood_stores(unit_id),ifood_order_financials(net_value)').gte('ordered_at', from).lte('ordered_at', `${to}T23:59:59`).limit(5000),
    ]);
    const ifood = ((i.data ?? []) as unknown as { order_amount: number; status: string | null; ifood_stores: { unit_id: string | null } | null; ifood_order_financials: { net_value: number }[] | null }[])
      .map(o => ({ channel: 'ifood', gross: Number(o.order_amount), net: Number(o.ifood_order_financials?.[0]?.net_value ?? o.order_amount), status: o.status, unit_id: o.ifood_stores?.unit_id ?? null }));
    setRows([...((s.data ?? []) as Row[]), ...ifood]);
  };
  useEffect(() => { void load(); }, [month]);
  const read = async (f?: File) => {
    if (!f) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    let sales: SaiposSale[] = []; let itemsReport = false;
    for (const n of wb.SheetNames) {
      const sheet = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: '' });
      sales = parseSaiposSheet(sheet); if (sales.length) break;
      if (parseItemsSold(sheet).items.length) itemsReport = true;
    }
    if (ref.current) ref.current.value = '';
    // O relatório "Itens vendidos" lista produtos, não pedidos: ele entra na aba Análise de itens.
    if (!sales.length && itemsReport) {
      toast({ title: 'Este é o relatório "Itens vendidos"', description: 'Ele lista produtos, não pedidos. Importe este arquivo na aba Análise de itens.', duration: 15000, action: <ToastAction altText="Abrir Análise de itens" onClick={() => navigate('/vendas-lojas/itens')}>Abrir aba</ToastAction> });
      return;
    }
    if (!sales.length) { toast({ title: 'Não encontrei vendas na planilha', description: 'Use o relatório de vendas da Saipos com colunas de pedido e total.', variant: 'destructive' }); return; }
    setPreview({ file: f.name, sales });
  };
  const save = async () => {
    if (!preview || !unit) return;
    const payload = preview.sales.map(s => ({ channel: 'saipos', unit_id: unit, external_id: s.externalId, sold_at: s.soldAt, gross: s.gross, discount: s.discount, delivery_fee: s.deliveryFee, net: s.net, payment_method: s.payment, sale_type: s.saleType, status: s.status, source_file: preview.file }));
    const { error } = await supabase.from('store_sales').upsert(payload, { onConflict: 'channel,unit_id,external_id', ignoreDuplicates: true });
    if (error) { toast({ title: 'Falha ao importar', description: error.message, variant: 'destructive' }); return; }
    toast({ title: `${payload.length} vendas lidas`, description: 'Pedidos já importados foram ignorados.' });
    setPreview(null); void load();
  };
  const unitName = (id: string | null) => units.find(u => u.id === id)?.name ?? 'Sem unidade';
  const byUnit = new Map<string | null, Row[]>();
  for (const r of rows) byUnit.set(r.unit_id, [...(byUnit.get(r.unit_id) ?? []), r]);
  const all = channelTotals(rows);
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2 items-end">
      <div><label className="text-xs">Mês</label><Input type="month" value={month} onChange={e => setMonth(e.target.value)} className="w-40" /></div>
      <div><label className="text-xs">Loja da planilha Saipos</label><Select value={unit} onValueChange={setUnit}><SelectTrigger className="w-48"><SelectValue placeholder="Escolha a loja" /></SelectTrigger><SelectContent>{units.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent></Select></div>
      <input ref={ref} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={e => void read(e.target.files?.[0])} />
      <Button mutation disabled={!unit} onClick={() => ref.current?.click()}><FileUp className="h-4 w-4 mr-1" />Importar vendas Saipos</Button>
    </div>
    {preview && <Card><CardContent className="pt-4 flex flex-wrap items-center gap-3 text-sm">
      <span>{preview.sales.length} vendas em <b>{preview.file}</b> · total {money(preview.sales.reduce((a, s) => a + s.gross, 0))} para {unitName(unit)}</span>
      <Button mutation size="sm" onClick={() => void save()}>Confirmar importação</Button><Button size="sm" variant="ghost" onClick={() => setPreview(null)}>Cancelar</Button>
    </CardContent></Card>}
    <div className="grid gap-3 md:grid-cols-3">
      {(['saipos', 'ifood'] as const).map(c => <Card key={c}><CardHeader className="pb-1"><CardTitle className="text-sm">{c === 'saipos' ? 'Saipos (balcão/delivery próprio)' : 'iFood'}</CardTitle></CardHeader>
        <CardContent className="text-sm"><div className="text-xl font-semibold">{money(all[c]?.gross ?? 0)}</div><div className="text-muted-foreground">{all[c]?.count ?? 0} pedidos · líquido {money(all[c]?.net ?? 0)}</div></CardContent></Card>)}
      <Card><CardHeader className="pb-1"><CardTitle className="text-sm">Total lojas</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{money((all.saipos?.gross ?? 0) + (all.ifood?.gross ?? 0))}</CardContent></Card>
    </div>
    <Card><CardContent className="pt-4 overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left text-muted-foreground"><th>Loja</th><th className="text-right">Saipos</th><th className="text-right">iFood</th><th className="text-right">Total bruto</th></tr></thead>
      <tbody>{[...byUnit.entries()].map(([id, list]) => { const t = channelTotals(list); return <tr key={id ?? 'none'} className="border-t"><td className="py-1">{unitName(id)}</td><td className="text-right">{money(t.saipos?.gross ?? 0)}</td><td className="text-right">{money(t.ifood?.gross ?? 0)}</td><td className="text-right font-medium">{money((t.saipos?.gross ?? 0) + (t.ifood?.gross ?? 0))}</td></tr>; })}</tbody></table>
      <p className="text-xs text-muted-foreground mt-2">Vendas por canal são informativas: não criam lançamentos nem alteram DRE ou Dashboard. Pedidos cancelados ficam fora.</p></CardContent></Card>
  </div>;
}
