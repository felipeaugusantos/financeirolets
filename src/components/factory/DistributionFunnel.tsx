import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { FUNNEL_STAGES, funnelSummary } from '@/lib/channelRules';
import { deliveryDeadline } from '@/lib/crmRules';

type O = { id: string; status: string; total_amount: number; quantity_boxes: number; delivery_date: string | null; order_date: string; active: boolean; crm_companies: { name: string } | null };
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function DistributionFunnel() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<O[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const load = async () => {
    const { data } = await supabase.from('crm_orders').select('id,status,total_amount,quantity_boxes,delivery_date,order_date,active,crm_companies(name)').eq('active', true).neq('status', 'cancelado').order('delivery_date', { ascending: true }).limit(500);
    setOrders((data ?? []) as unknown as O[]);
  };
  useEffect(() => { void load(); }, []);
  const sum = funnelSummary(orders);
  const move = async (o: O, next: string) => {
    const { error } = await supabase.from('crm_orders').update({ status: next }).eq('id', o.id);
    if (error) toast({ title: 'Não foi possível mover', description: error.message, variant: 'destructive' }); else void load();
  };
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Acompanhe cada pedido corporativo da demanda até a entrega. O faturamento continua no botão Faturar dos pedidos.</p>
    <div className="grid gap-3 md:grid-cols-4">
      {FUNNEL_STAGES.map(s => <Card key={s.key}>
        <CardHeader className="pb-2"><CardTitle className="text-sm flex justify-between">{s.label}<Badge variant="secondary">{sum[s.key].count}</Badge></CardTitle>
          <p className="text-xs text-muted-foreground">{money(sum[s.key].amount)} · {sum[s.key].boxes} cx</p></CardHeader>
        <CardContent className="space-y-2 max-h-[60vh] overflow-auto">
          {orders.filter(o => o.status === s.key).map(o => { const d = deliveryDeadline(o.delivery_date, o.status, today); return <div key={o.id} className="rounded-md border p-2 text-sm space-y-1">
            <div className="font-medium">{o.crm_companies?.name ?? 'Cliente'}</div>
            <div className="text-xs text-muted-foreground">{o.quantity_boxes} cx · {money(Number(o.total_amount))}</div>
            {o.delivery_date && <div className="text-xs">Entrega {o.delivery_date.split('-').reverse().join('/')} {d.kind === 'late' && <Badge variant="destructive">atrasado</Badge>}{d.kind === 'today' && <Badge>hoje</Badge>}</div>}
            {s.next && <Button mutation size="sm" variant="secondary" className="w-full" onClick={() => void move(o, s.next!)}>{s.next === 'em_producao' ? 'Enviar à produção' : 'Saiu para entrega'}</Button>}
          </div>; })}
        </CardContent></Card>)}
    </div>
  </div>;
}
