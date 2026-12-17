import { useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { buildConciliation, conciliationBlock, conciliationPayload, isConciliationSheet, matchConciliationStore, parseConciliation, type ConcStore, type Conciliation } from '@/lib/ifoodConciliation';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const day = (iso: string) => iso.split('-').reverse().join('/');
const monthLabel = (m: string) => m.split('-').reverse().join('/');

interface Item { file: string; conc: Conciliation | null; store: ConcStore | null; block: string | null; checked: boolean }
interface Props { stores: ConcStore[]; onDone: (storeId: string, month: string) => void }

/** Importa o Relatório de Conciliação do iFood (um arquivo por loja e mês). A loja vem do código da loja no próprio arquivo. Não cria lançamentos financeiros. */
export function IfoodConciliationImport({ stores, onDone }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    setBusy(true);
    try {
      const XLSX = await import('xlsx');
      const out: Item[] = [];
      for (const f of files) {
        let conc: Conciliation | null = null;
        try {
          const book = XLSX.read(await f.arrayBuffer(), { type: 'array' });
          for (const name of book.SheetNames) {
            const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: true, defval: '' });
            if (isConciliationSheet(rows)) { conc = buildConciliation(parseConciliation(rows)); break; }
          }
        } catch { conc = null; }
        const store = conc ? matchConciliationStore(stores, conc.merchantIds[0]) : null;
        const block = !conc ? 'Não é o Relatório de Conciliação do iFood (Portal do Parceiro › Financeiro › Conciliação).'
          : conciliationBlock(conc) ?? (store ? null : `Loja não cadastrada. Informe o código ${conc.merchantIds[0]} em Configurações › Lojas iFood.`);
        out.push({ file: f.name, conc, store, block, checked: !block });
      }
      setItems(out.sort((a, b) => `${a.store?.name ?? ''}${a.conc?.competencias[0] ?? ''}`.localeCompare(`${b.store?.name ?? ''}${b.conc?.competencias[0] ?? ''}`)));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const chosen = (items ?? []).filter((i) => i.checked && !i.block && i.conc && i.store);

  const save = async () => {
    setBusy(true);
    let done = 0;
    try {
      for (const i of chosen) {
        const { error } = await supabase.rpc('apply_ifood_conciliation', { p: conciliationPayload(i.store!.id, i.conc!) as never });
        if (error) throw new Error(`${i.file}: ${error.message}`);
        done++;
      }
      toast({ title: `${done} relatório(s) importado(s)`, description: 'Pedidos e repasses atualizados. Nada foi lançado no financeiro.' });
      const last = chosen.at(-1)!;
      setItems(null);
      onDone(last.store!.id, last.conc!.competencias[0]);
    } catch (e) {
      toast({ title: 'Importação interrompida', description: `${(e as Error).message}${done ? ` · ${done} arquivo(s) anterior(es) já foram gravados.` : ' · Nada foi gravado.'}`, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const row = (label: string, value: number, hint?: string) => (
    <div className="flex items-baseline justify-between gap-3"><span className="text-muted-foreground">{label}{hint && <span className="block text-xs">{hint}</span>}</span><span className="shrink-0 tabular-nums">{money(value)}</span></div>
  );

  return (
    <>
      <Button mutation variant="outline" disabled={busy} onClick={() => input.current?.click()}><FileSpreadsheet className="mr-2 h-4 w-4" />Importar conciliação do iFood</Button>
      <input ref={input} type="file" accept=".xlsx,.xls,.csv" multiple className="hidden" aria-label="Relatórios de conciliação do iFood" onChange={(e) => void read(e.target.files)} />
      <Dialog open={!!items} onOpenChange={(o) => !o && !busy && setItems(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Conferir relatórios de conciliação</DialogTitle>
            <DialogDescription>Cada arquivo vale por uma loja e um mês. A loja é reconhecida pelo código que vem no próprio relatório. Reimportar o mesmo mês atualiza, sem duplicar.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {(items ?? []).map((i, idx) => {
              const t = i.conc?.totals;
              return (
                <section key={`${i.file}-${idx}`} className="space-y-2 rounded-xl border border-border p-3 text-sm" aria-label={i.file}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Checkbox checked={i.checked} disabled={!!i.block || busy} aria-label={`Importar ${i.file}`}
                      onCheckedChange={(v) => setItems((cur) => (cur ?? []).map((x, k) => (k === idx ? { ...x, checked: v === true } : x)))} />
                    <span className="font-medium">{i.store?.name ?? 'Loja não reconhecida'}</span>
                    {i.conc?.competencias[0] && <Badge variant="secondary">{monthLabel(i.conc.competencias[0])}</Badge>}
                    <span className="min-w-0 truncate text-xs text-muted-foreground">{i.file}</span>
                  </div>
                  {i.block && <p className="text-destructive">{i.block} Este arquivo não será importado.</p>}
                  {t && !i.block && (
                    <>
                      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        {row(`Vendas a preço cheio (${t.orders} pedidos)`, t.gross, t.cancelled ? `${t.cancelled} cancelado(s) fora da conta` : undefined)}
                        {row('Promoções pagas pela loja', -t.merchantPromo)}
                        {row('Pago direto na loja', -t.paidAtStore, 'dinheiro ou maquininha; não passa pelo iFood')}
                        {row('Comissão do iFood', -t.commission)}
                        {row('Taxas de pagamento', -t.paymentFee)}
                        {row('Entrega feita pelo iFood', -t.delivery)}
                        {row('Anúncios', t.ads)}
                        {row('Mensalidade', t.monthly)}
                        {row('Outros ajustes', t.otherCharges, 'cancelamentos, ressarcimentos e avulsos')}
                        <div className="flex items-baseline justify-between gap-3 font-semibold"><span>Repasse do iFood</span><span className="tabular-nums">{money(t.net)}</span></div>
                      </div>
                      <p className="text-xs text-muted-foreground">Repasses: {i.conc!.payouts.map((p) => `${day(p.date)} ${money(p.net)}`).join(' · ')}</p>
                    </>
                  )}
                </section>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">Alimenta os indicadores e os repasses semanais desta tela. Nada vai para o financeiro até alguém clicar em Lançar em cada semana.</p>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setItems(null)}>Cancelar</Button>
            <Button mutation disabled={busy || !chosen.length} onClick={() => void save()}>{busy ? 'Importando...' : `Importar ${chosen.length} relatório(s)`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
