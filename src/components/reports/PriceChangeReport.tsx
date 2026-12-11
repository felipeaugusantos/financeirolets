import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { csvNumber, exportToCsv } from '@/lib/exportCsv';
import { SYSTEM_USER, dbErrorHint, filterHistory, historySummary, isMoneyField, pricingEntityLabel, pricingFieldLabel, sortHistory, variationPct, type PricingHistoryRow } from '@/lib/priceHistory';

const PAGE = 1000;
const MAX_ROWS = 10000;
const ALL = 'todos';
const FIELDS = ['package_cost', 'package_size', 'factory_price', 'price', 'transport_pack_cost', 'store_finish_cost', 'store_pack_cost'];
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const show = (field: string, v: number | null) => (v === null ? '—' : isMoneyField(field) ? money(Number(v)) : Number(v).toLocaleString('pt-BR'));
const localDate = (d: Date) => d.toLocaleDateString('en-CA');
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Relatório de alterações de preço e custo: quem mudou, de quanto para quanto e quando. Só leitura; o registro é feito pelo banco. */
export function PriceChangeReport({ onBack }: { onBack: () => void }) {
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 30); return localDate(d); });
  const [to, setTo] = useState(() => localDate(new Date()));
  const [entity, setEntity] = useState(ALL);
  const [field, setField] = useState(ALL);
  const [user, setUser] = useState(ALL);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<PricingHistoryRow[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      const [ing, prod] = await Promise.all([
        supabase.from('factory_ingredients').select('id,name'),
        supabase.from('crm_products').select('id,name'),
      ]);
      if (cancel) return;
      const m = new Map<string, string>();
      [...(ing.data ?? []), ...(prod.data ?? [])].forEach(r => m.set(r.id, r.name));
      setNames(m);
    })();
    return () => { cancel = true; };
  }, []);

  useEffect(() => {
    if (!from || !to) return;
    let cancel = false;
    setRows(null); setError(null);
    void (async () => {
      const start = new Date(`${from}T00:00:00`), end = new Date(`${to}T00:00:00`);
      end.setDate(end.getDate() + 1);
      const all: PricingHistoryRow[] = [];
      for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
        let q = supabase.from('pricing_history').select('*').gte('changed_at', start.toISOString()).lt('changed_at', end.toISOString());
        if (entity !== ALL) q = q.eq('entity', entity);
        const { data, error: err } = await q.order('changed_at', { ascending: false }).order('id').range(offset, offset + PAGE - 1);
        if (cancel) return;
        if (err) { setError(dbErrorHint(err.message, '17a-historico-de-precos.sql')); return; }
        all.push(...((data ?? []) as PricingHistoryRow[]));
        if ((data ?? []).length < PAGE) break;
      }
      const ids = [...new Set(all.map(r => r.changed_by).filter((v): v is string => !!v))];
      const people = new Map<string, string>();
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
        (profs ?? []).forEach(p => people.set(p.id, p.full_name || p.email || p.id.slice(0, 8)));
      }
      if (cancel) return;
      setUsers(people); setTruncated(all.length >= MAX_ROWS); setRows(sortHistory(all));
    })();
    return () => { cancel = true; };
  }, [from, to, entity]);

  const nameOf = (r: PricingHistoryRow) => names.get(r.entity_id) ?? 'Item removido';
  const whoOf = (r: PricingHistoryRow) => (r.changed_by ? users.get(r.changed_by) ?? r.changed_by.slice(0, 8) : 'Sistema');
  const people = useMemo(() => {
    const m = new Map<string, string>();
    (rows ?? []).forEach(r => m.set(r.changed_by ?? SYSTEM_USER, r.changed_by ? users.get(r.changed_by) ?? r.changed_by.slice(0, 8) : 'Sistema'));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }, [rows, users]);
  const visible = useMemo(
    () => filterHistory(rows ?? [], { field: field === ALL ? undefined : field, user: user === ALL ? undefined : user, search }, r => names.get(r.entity_id) ?? ''),
    [rows, field, user, search, names],
  );
  const summary = useMemo(() => historySummary(visible), [visible]);

  const exportCsv = () => exportToCsv(
    `alteracoes-de-preco_${from}_a_${to}.csv`,
    ['Data e hora', 'Tipo', 'Item', 'O que mudou', 'Valor antigo', 'Valor novo', 'Variação %', 'Quem alterou'],
    visible.map(r => [when(r.changed_at), pricingEntityLabel(r.entity), nameOf(r), pricingFieldLabel(r.field),
      r.old_value === null ? '' : csvNumber(r.old_value, 4), r.new_value === null ? '' : csvNumber(r.new_value, 4),
      csvNumber(variationPct(r.old_value, r.new_value), 2), whoOf(r)]),
  );

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 -ml-2"><ArrowLeft className="h-4 w-4" />Relatórios</Button>
      <div>
        <h1 className="font-heading text-2xl font-bold text-card-foreground">Alterações de preço</h1>
        <p className="text-sm text-muted-foreground">Toda mudança de preço ou custo de ingredientes e produtos: quem fez, o valor antigo, o valor novo e quando. O registro é automático e não pode ser editado.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1"><Label htmlFor="pcr-from">De</Label><Input id="pcr-from" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="pcr-to">Até</Label><Input id="pcr-to" type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="pcr-entity">Tipo</Label>
          <Select value={entity} onValueChange={setEntity}><SelectTrigger id="pcr-entity"><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value={ALL}>Todos</SelectItem><SelectItem value="ingrediente">Ingredientes</SelectItem><SelectItem value="produto">Produtos</SelectItem>
          </SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="pcr-field">O que mudou</Label>
          <Select value={field} onValueChange={setField}><SelectTrigger id="pcr-field"><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value={ALL}>Tudo</SelectItem>{FIELDS.map(f => <SelectItem key={f} value={f}>{pricingFieldLabel(f)}</SelectItem>)}
          </SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="pcr-user">Quem alterou</Label>
          <Select value={people.some(([id]) => id === user) ? user : ALL} onValueChange={setUser}><SelectTrigger id="pcr-user"><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value={ALL}>Todos</SelectItem>{people.map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
          </SelectContent></Select></div>
        <div className="space-y-1"><Label htmlFor="pcr-search">Buscar item</Label><Input id="pcr-search" placeholder="Nome do item" value={search} onChange={e => setSearch(e.target.value)} /></div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Alterações', summary.changes], ['Itens alterados', summary.items], ['Aumentos', summary.up], ['Reduções', summary.down]].map(([label, value]) => (
          <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="font-display text-2xl font-semibold">{value}</p></CardContent></Card>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{truncated ? `Mostrando as ${MAX_ROWS.toLocaleString('pt-BR')} alterações mais recentes do período; reduza o período para ver as demais.` : ''}</p>
        <Button type="button" variant="outline" size="sm" disabled={!visible.length} onClick={exportCsv}><Download className="mr-2 h-4 w-4" />Exportar planilha</Button>
      </div>

      {error ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar as alterações: {error}</p>
        : rows === null ? <p className="text-sm text-muted-foreground">Carregando…</p>
        : !visible.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{rows.length ? 'Nenhuma alteração com esses filtros.' : 'Nenhuma alteração de preço registrada nesse período.'}</p>
        : <div className="overflow-x-auto rounded-lg border"><Table>
          <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Item</TableHead><TableHead>O que mudou</TableHead><TableHead className="text-right">Valor antigo</TableHead><TableHead className="text-right">Valor novo</TableHead><TableHead className="text-right">Variação</TableHead><TableHead>Quem alterou</TableHead></TableRow></TableHeader>
          <TableBody>{visible.map(r => { const v = variationPct(r.old_value, r.new_value); return <TableRow key={r.id}>
            <TableCell className="whitespace-nowrap">{when(r.changed_at)}</TableCell>
            <TableCell><span className="font-medium">{nameOf(r)}</span> <Badge variant="outline" className="ml-1 font-normal">{pricingEntityLabel(r.entity)}</Badge></TableCell>
            <TableCell>{pricingFieldLabel(r.field)}</TableCell>
            <TableCell className="whitespace-nowrap text-right">{show(r.field, r.old_value)}</TableCell>
            <TableCell className="whitespace-nowrap text-right font-medium">{show(r.field, r.new_value)}</TableCell>
            <TableCell className={`whitespace-nowrap text-right ${v === null || v === 0 ? '' : v > 0 ? 'text-destructive' : 'text-success'}`}>{v === null ? '—' : `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR')}%`}</TableCell>
            <TableCell>{whoOf(r)}</TableCell>
          </TableRow>; })}</TableBody></Table></div>}
    </div>
  );
}
