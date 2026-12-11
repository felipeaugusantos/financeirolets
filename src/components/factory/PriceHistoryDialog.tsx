import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dbErrorHint, isMoneyField, pricingFieldLabel, sortHistory, variationPct, type PricingEntity, type PricingHistoryRow } from '@/lib/priceHistory';

const LIMIT = 100;
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const show = (field: string, v: number | null) => (v === null ? '—' : isMoneyField(field) ? money(Number(v)) : Number(v).toLocaleString('pt-BR'));

/** Quem mudou cada preço ou custo, de quanto para quanto. Só leitura: o histórico é gravado pelo banco. */
export function PriceHistoryDialog({ entity, entityId, name }: { entity: PricingEntity; entityId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PricingHistoryRow[] | null>(null);
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    setRows(null); setError(null);
    void (async () => {
      const { data, error: err } = await supabase.from('pricing_history').select('*').eq('entity', entity).eq('entity_id', entityId).order('changed_at', { ascending: false }).limit(LIMIT);
      if (cancel) return;
      if (err) { setError(dbErrorHint(err.message, '17a-historico-de-precos.sql')); return; }
      const list = sortHistory((data ?? []) as PricingHistoryRow[]);
      const ids = [...new Set(list.map(r => r.changed_by).filter((v): v is string => !!v))];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
        (profs ?? []).forEach(p => names.set(p.id, p.full_name || p.email || p.id.slice(0, 8)));
      }
      if (!cancel) { setUsers(names); setRows(list); }
    })();
    return () => { cancel = true; };
  }, [open, entity, entityId]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" aria-label={`Histórico de preços de ${name}`}><History className="mr-1 h-3.5 w-3.5" />Histórico</Button></DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>Histórico de {name}</DialogTitle><DialogDescription>Alterações de preço e custo a partir de agora, com a variação sobre o valor anterior. Alterações feitas antes desse registro não aparecem.</DialogDescription></DialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar o histórico: {error}</p>
          : rows === null ? <p className="text-sm text-muted-foreground">Carregando…</p>
          : !rows.length ? <p className="text-sm text-muted-foreground">Nenhuma alteração registrada ainda.</p>
          : <div className="max-h-[60vh] overflow-auto"><Table>
            <TableHeader><TableRow><TableHead>Quando</TableHead><TableHead>O que mudou</TableHead><TableHead className="text-right">Antes</TableHead><TableHead className="text-right">Depois</TableHead><TableHead className="text-right">Variação</TableHead><TableHead>Quem</TableHead></TableRow></TableHeader>
            <TableBody>{rows.map(r => { const v = variationPct(r.old_value, r.new_value); return <TableRow key={r.id}>
              <TableCell>{new Date(r.changed_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</TableCell>
              <TableCell>{pricingFieldLabel(r.field)}</TableCell>
              <TableCell className="text-right">{show(r.field, r.old_value)}</TableCell>
              <TableCell className="text-right">{show(r.field, r.new_value)}</TableCell>
              <TableCell className={`text-right ${v === null ? '' : v > 0 ? 'text-destructive' : 'text-success'}`}>{v === null ? '—' : `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR')}%`}</TableCell>
              <TableCell>{r.changed_by ? users.get(r.changed_by) ?? r.changed_by.slice(0, 8) : 'Sistema'}</TableCell>
            </TableRow>; })}</TableBody></Table>
            {rows.length >= LIMIT && <p className="mt-2 text-xs text-muted-foreground">Mostrando as {LIMIT} alterações mais recentes.</p>}</div>}
      </DialogContent>
    </Dialog>
  );
}
