import { useMemo, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useSupabaseCrud } from '@/hooks/useSupabaseCrud';
import { CrudTable, type ColumnConfig } from '@/components/settings/CrudTable';
import { CrudDialog, type FieldConfig, type FormValues } from '@/components/settings/CrudDialog';
import { Card, CardContent } from '@/components/ui/card';
import type { Tables } from '@/integrations/supabase/types';
import { runTotal, costPerDelivery } from '@/lib/deliveryRules';

type Courier = Tables<'delivery_couriers'>;
type Run = Tables<'delivery_runs'>;
const money = (n: number) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: unknown) => (v === '' || v == null ? 0 : Number(v));
const clean = (raw: FormValues) => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v === '' ? null : v]));

export function DeliveryCouriers({ units }: { units: { id: string; name: string }[] }) {
  const couriers = useSupabaseCrud<Courier>('delivery_couriers', 'name');
  const runs = useSupabaseCrud<Run>('delivery_runs', 'run_date');
  const { toast } = useToast();
  const [courierEd, setCourierEd] = useState<FormValues | null>(null);
  const [runEd, setRunEd] = useState<FormValues | null>(null);
  const month = new Date().toISOString().slice(0, 7);
  const unitName = (id: string | null) => units.find(u => u.id === id)?.name ?? '—';
  const unitOpts = units.map(u => ({ value: u.id, label: u.name }));
  const active = couriers.data.filter(c => c.active);

  const courierFields: FieldConfig[] = [
    { name: 'name', label: 'Nome', required: true },
    { name: 'phone', label: 'Telefone' },
    { name: 'pix_key', label: 'Chave PIX' },
    { name: 'unit_id', label: 'Unidade (loja)', type: 'select', options: unitOpts },
    { name: 'fixed_daily', label: 'Fixo por dia (R$)', type: 'number' },
    { name: 'per_delivery', label: 'Valor por entrega (R$)', type: 'number' },
    { name: 'notes', label: 'Observações', type: 'textarea' },
  ];
  const runFields: FieldConfig[] = [
    { name: 'courier_id', label: 'Entregador', type: 'select', required: true, options: active.map(c => ({ value: c.id, label: c.name })) },
    { name: 'run_date', label: 'Data', type: 'date', required: true },
    { name: 'unit_id', label: 'Unidade (loja)', type: 'select', options: unitOpts },
    { name: 'deliveries', label: 'Nº de entregas', type: 'number', required: true },
    { name: 'fixed_amount', label: 'Fixo do dia (R$)', type: 'number' },
    { name: 'per_delivery_amount', label: 'Valor por entrega (R$)', type: 'number' },
    { name: 'extras', label: 'Extras / descontos (R$)', type: 'number' },
    { name: 'order_refs', label: 'Pedidos vinculados (nºs iFood/Saipos/romaneio, separados por vírgula)', type: 'textarea' },
    { name: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'aberto', label: 'Em aberto' }, { value: 'pago', label: 'Pago' }] },
    { name: 'notes', label: 'Observações', type: 'textarea' },
  ];

  const monthRuns = runs.data.filter(r => r.run_date.startsWith(month));
  const totals = useMemo(() => {
    const total = monthRuns.reduce((s, r) => s + runTotal(r), 0);
    const deliveries = monthRuns.reduce((s, r) => s + r.deliveries, 0);
    const open = monthRuns.filter(r => r.status === 'aberto').reduce((s, r) => s + runTotal(r), 0);
    return { total, deliveries, open, avg: deliveries ? total / deliveries : 0 };
  }, [monthRuns]);

  const saveCourier = async (raw: FormValues) => {
    const fixed = num(raw.fixed_daily), per = num(raw.per_delivery);
    if (!String(raw.name ?? '').trim() || fixed < 0 || per < 0) { toast({ title: 'Confira nome e valores', variant: 'destructive' }); return false; }
    const row = { ...clean(raw), fixed_daily: fixed, per_delivery: per };
    const id = courierEd?.id;
    return typeof id === 'string' ? couriers.update(id, row) : couriers.create(row);
  };
  const saveRun = async (raw: FormValues) => {
    const deliveries = Number(raw.deliveries);
    if (!raw.courier_id || !Number.isInteger(deliveries) || deliveries < 0) { toast({ title: 'Confira entregador e nº de entregas', variant: 'destructive' }); return false; }
    const row = { ...clean(raw), deliveries, fixed_amount: num(raw.fixed_amount), per_delivery_amount: num(raw.per_delivery_amount), extras: num(raw.extras) };
    const id = runEd?.id;
    return typeof id === 'string' ? runs.update(id, row) : runs.create(row);
  };
  const newRun = () => {
    const c = active[0];
    setRunEd({ run_date: new Date().toISOString().slice(0, 10), status: 'aberto', deliveries: 0, courier_id: c?.id ?? '', unit_id: c?.unit_id ?? '', fixed_amount: c?.fixed_daily ?? 0, per_delivery_amount: c?.per_delivery ?? 0, extras: 0 });
  };

  const courierCols: ColumnConfig<Courier>[] = [
    { key: 'name', label: 'Entregador' },
    { key: 'unit_id', label: 'Unidade', render: (v: string | null) => unitName(v) },
    { key: 'fixed_daily', label: 'Fixo/dia', render: (v: number) => money(v) },
    { key: 'per_delivery', label: 'Por entrega', render: (v: number) => money(v) },
    { key: 'phone', label: 'Telefone' },
  ];
  const runCols: ColumnConfig<Run>[] = [
    { key: 'run_date', label: 'Data', render: (v: string) => v.split('-').reverse().join('/') },
    { key: 'courier_id', label: 'Entregador', render: (v: string) => couriers.data.find(c => c.id === v)?.name ?? '—' },
    { key: 'unit_id', label: 'Unidade', render: (v: string | null) => unitName(v) },
    { key: 'deliveries', label: 'Entregas' },
    { key: 'fixed_amount', label: 'Total', render: (_: number, r) => money(runTotal(r)) },
    { key: 'per_delivery_amount', label: 'Custo/entrega', render: (_: number, r) => { const c = costPerDelivery(r); return c == null ? '—' : money(c); } },
    { key: 'order_refs', label: 'Pedidos' },
    { key: 'status', label: 'Status', render: (v: string) => (v === 'pago' ? 'Pago' : 'Em aberto') },
  ];

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {[['Custo no mês', money(totals.total)], ['Entregas no mês', String(totals.deliveries)], ['Custo médio/entrega', money(totals.avg)], ['Em aberto', money(totals.open)]].map(([l, v]) =>
        <Card key={l}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-semibold">{v}</p></CardContent></Card>)}
    </div>
    <p className="text-xs text-muted-foreground">Controle operacional: os acertos não criam contas a pagar nem alteram DRE ou Dashboard.</p>
    <CrudTable title="Acertos de entregas" columns={runCols} data={runs.data.slice().reverse()} loading={runs.loading} hasActive={false}
      onAdd={() => { if (!active.length) { toast({ title: 'Cadastre um entregador primeiro' }); return; } newRun(); }} onEdit={r => setRunEd({ ...r })} onDelete={() => toast({ title: "Acertos não são excluídos; marque como pago ou ajuste os valores." })} />
    <CrudTable title="Entregadores" columns={courierCols} data={active} loading={couriers.loading} hasActive={false}
      onAdd={() => setCourierEd({ fixed_daily: 0, per_delivery: 0 })} onEdit={c => setCourierEd({ ...c })}
      onDelete={id => { if (window.confirm('Arquivar este entregador? Os acertos ficam preservados.')) void couriers.update(id, { active: false }); }} />
    {courierEd && <CrudDialog open onClose={() => setCourierEd(null)} title={courierEd.id ? 'Editar entregador' : 'Novo entregador'} fields={courierFields} initialData={courierEd} onSave={saveCourier} />}
    {runEd && <CrudDialog open onClose={() => setRunEd(null)} title={runEd.id ? 'Editar acerto' : 'Novo acerto de entregas'} fields={runFields} initialData={runEd} onSave={saveRun} />}
  </div>;
}
