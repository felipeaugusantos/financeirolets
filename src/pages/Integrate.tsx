import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentUserRoles } from '@/hooks/useUserRoles';
import { useToast } from '@/hooks/use-toast';
import { directSalesByUnitMonth, monthEnd, type DirectSale } from '@/lib/saiposIntegration';

const money = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const monthLabel = (m: string) => m.split('-').reverse().join('/');
type Row = ReturnType<typeof directSalesByUnitMonth>[number];

export default function Integrate() {
  const { user } = useAuth();
  const { roles } = useCurrentUserRoles();
  const { toast } = useToast();
  const canPost = roles.some(r => r === 'admin' || r === 'financeiro');
  const [sales, setSales] = useState<DirectSale[]>([]);
  const [units, setUnits] = useState<{ id: string; name: string }[]>([]);
  const [cats, setCats] = useState<{ id: string; name: string }[]>([]);
  const [posted, setPosted] = useState<{ unit_id: string; month: string; gross: number }[]>([]);
  const [ifood, setIfood] = useState<{ week_start: string; gross: number; net: number; ifood_stores: { name: string } | null }[]>([]);
  const [target, setTarget] = useState<Row | null>(null);
  const [cat, setCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    (async () => {
      const all: DirectSale[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from('store_sales').select('unit_id,sold_at,net,sale_type,status').eq('channel', 'saipos').range(from, from + 999);
        all.push(...((data ?? []) as DirectSale[]));
        if (!data || data.length < 1000) break;
      }
      setSales(all);
    })();
    supabase.from('units').select('id,name').eq('active', true).order('name').then(({ data }) => setUnits(data ?? []));
    supabase.from('categories').select('id,name').eq('active', true).eq('type', 'receita').order('name').then(({ data }) => setCats(data ?? []));
    supabase.from('saipos_sales_postings').select('unit_id,month,gross').then(({ data }) => setPosted(data ?? []));
    supabase.from('ifood_payout_postings').select('week_start,gross,net,ifood_stores(name)').order('week_start', { ascending: false }).limit(12)
      .then(({ data }) => setIfood((data ?? []) as never));
  }, [reload]);

  const rows = useMemo(() => directSalesByUnitMonth(sales), [sales]);
  const unitName = (id: string) => units.find(u => u.id === id)?.name ?? '—';
  const postedOf = (r: Row) => posted.find(p => p.unit_id === r.unit_id && p.month === `${r.month}-01`);

  const integrate = async () => {
    if (!target || !user || !cat) { toast({ title: 'Escolha a categoria de receita', variant: 'destructive' }); return; }
    setBusy(true);
    const end = monthEnd(target.month);
    const { data: tx, error } = await supabase.from('transactions').insert({
      type: 'receita', description: `Vendas balcão/telefone Saipos — ${monthLabel(target.month)} (${unitName(target.unit_id)})`,
      amount: target.net, net_amount: target.net, tax_amount: 0, competence_date: end, due_date: end, status: 'pendente',
      unit_id: target.unit_id, category_id: cat, created_by: user.id,
      notes: `${target.orders} pedidos diretos da Saipos. Baixa pela conciliação bancária / fechamento de caixa.`,
    }).select('id').single();
    if (error || !tx) { setBusy(false); toast({ title: 'Não foi possível integrar', description: error?.message, variant: 'destructive' }); return; }
    const link = await supabase.from('saipos_sales_postings').insert({ unit_id: target.unit_id, month: `${target.month}-01`, transaction_id: tx.id, orders: target.orders, gross: target.net, created_by: user.id });
    setBusy(false);
    if (link.error) { toast({ title: 'Lançado, mas o vínculo falhou', description: link.error.message, variant: 'destructive' }); return; }
    toast({ title: 'Integrado ao financeiro', description: 'Receita pendente criada.' });
    setTarget(null); setReload(x => x + 1);
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold">Integrar ao financeiro</h1>
        <p className="text-sm text-muted-foreground">Confira os valores antes de irem para o DRE. Nada entra sem clicar em Integrar.</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-lg">Repasses iFood</CardTitle>
          <Button asChild variant="outline" size="sm"><Link to="/ifood">Revisar e integrar semanas</Link></Button>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">Cada semana é conferida e integrada na tela iFood (vendas brutas e taxas, pendentes até a conciliação). Últimas integradas:</p>
          {ifood.length === 0 ? <p className="text-sm">Nenhum repasse integrado ainda.</p> : (
            <Table><TableHeader><TableRow><TableHead>Loja</TableHead><TableHead>Semana</TableHead><TableHead className="text-right">Bruto</TableHead><TableHead className="text-right">Líquido</TableHead></TableRow></TableHeader>
              <TableBody>{ifood.map((p, i) => <TableRow key={i}><TableCell>{p.ifood_stores?.name}</TableCell><TableCell>{p.week_start.split('-').reverse().join('/')}</TableCell><TableCell className="text-right">{money(p.gross)}</TableCell><TableCell className="text-right">{money(p.net)}</TableCell></TableRow>)}</TableBody></Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">Vendas Saipos — balcão e telefone</CardTitle></CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">iFood e Neemo ficam de fora (entram pelos repasses). Importe as vendas em Fábrica & Operações → Vendas por canal.</p>
          {rows.length === 0 ? <p className="text-sm">Nenhuma venda direta importada.</p> : (
            <Table><TableHeader><TableRow><TableHead>Loja</TableHead><TableHead>Mês</TableHead><TableHead className="text-right">Pedidos</TableHead><TableHead className="text-right">Valor líquido</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{rows.map(r => { const p = postedOf(r); return (
                <TableRow key={`${r.unit_id}${r.month}`}>
                  <TableCell>{unitName(r.unit_id)}</TableCell><TableCell>{monthLabel(r.month)}</TableCell>
                  <TableCell className="text-right">{r.orders}</TableCell><TableCell className="text-right">{money(r.net)}</TableCell>
                  <TableCell className="text-right">{p
                    ? <Badge variant={Number(p.gross) === r.net ? 'secondary' : 'destructive'}>{Number(p.gross) === r.net ? 'Integrado' : `Integrado ${money(p.gross)}`}</Badge>
                    : <Button mutation size="sm" disabled={!canPost} onClick={() => { setCat(''); setTarget(r); }}>Integrar</Button>}</TableCell>
                </TableRow>); })}</TableBody></Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!target} onOpenChange={o => !o && setTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Integrar vendas ao financeiro</DialogTitle></DialogHeader>
          {target && <div className="space-y-3 text-sm">
            <p><b>{unitName(target.unit_id)}</b> · {monthLabel(target.month)} · {target.orders} pedidos</p>
            <p>Cria uma receita <b>pendente</b> de <b>{money(target.net)}</b> com competência {monthEnd(target.month).split('-').reverse().join('/')}. Ela entra no DRE por competência e é baixada na conciliação.</p>
            <Select value={cat} onValueChange={setCat}><SelectTrigger><SelectValue placeholder="Categoria de receita" /></SelectTrigger>
              <SelectContent>{cats.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setTarget(null)}>Cancelar</Button><Button mutation disabled={busy} onClick={integrate}>Integrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
