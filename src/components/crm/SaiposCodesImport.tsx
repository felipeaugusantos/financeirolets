import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { buildCodePayload, defaultSelection, linkableProducts, parseSaiposCodes, planSaiposCodes, type CodeProduct, type CodeStatus, type SaiposSheet } from '@/lib/saiposCodes';

const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const statusLabel: Record<CodeStatus, string> = { igual: 'Já ligado', vincular: 'Recebe o código', trocar: 'Troca o código', novo: 'Produto novo', bloqueado: 'Não importado' };
const statusClass: Record<CodeStatus, string> = { igual: '', vincular: 'border-transparent bg-success text-success-foreground', trocar: 'border-transparent bg-warning text-warning-foreground', novo: 'border-transparent bg-primary text-primary-foreground', bloqueado: 'border-transparent bg-destructive text-destructive-foreground' };
const ORDER: CodeStatus[] = ['vincular', 'trocar', 'novo', 'bloqueado', 'igual'];

interface Props { products: CodeProduct[]; onChanged: () => void | Promise<void> }

/** Importa a planilha "Códigos de integração" da Saipos: liga cada item do cardápio a um produto pelo código. Não mexe em preços de produtos existentes, estoque ou financeiro. */
export function SaiposCodesImport({ products, onChanged }: Props) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState('');
  const [sheet, setSheet] = useState<SaiposSheet | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showEqual, setShowEqual] = useState(false);
  const [saving, setSaving] = useState(false);
  const reset = () => { setFile(''); setSheet(null); setLinks({}); setTouched({}); setShowEqual(false); };

  const read = async (f: File | undefined) => {
    if (!f) return;
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      let parsed: SaiposSheet | null = null, failure: unknown = null;
      for (const name of book.SheetNames) {
        try { parsed = parseSaiposCodes(XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: false, defval: '' }) as unknown[][]); break; } catch (e) { failure = e; }
      }
      if (!parsed) throw failure ?? new Error('Planilha vazia.');
      if (!parsed.items.length) throw new Error('A planilha não tem nenhum item ativo do cardápio.');
      reset(); setFile(f.name); setSheet(parsed);
    } catch (e) {
      toast({ title: 'Não foi possível ler a planilha', description: e instanceof Error ? e.message : 'Envie o arquivo .xlsx exportado da Saipos.', variant: 'destructive' });
    } finally { if (input.current) input.current.value = ''; }
  };

  const rows = useMemo(() => (sheet ? planSaiposCodes(sheet.items, products, links) : []), [sheet, products, links]);
  const selected = useMemo(() => {
    const base = defaultSelection(rows);
    for (const r of rows) {
      if (r.status === 'igual' || r.status === 'bloqueado') { base.delete(r.id); continue; }
      if (r.id in touched) { if (touched[r.id]) base.add(r.id); else base.delete(r.id); }
    }
    return base;
  }, [rows, touched]);
  const payload = useMemo(() => buildCodePayload(rows, selected), [rows, selected]);
  const total = payload.updates.length + payload.creates.length;
  const count = (s: CodeStatus) => rows.filter(r => r.status === s).length;
  const visible = useMemo(() => [...rows].filter(r => showEqual || r.status !== 'igual').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.item.name.localeCompare(b.item.name, 'pt-BR')), [rows, showEqual]);
  const setAll = (status: CodeStatus, on: boolean) => setTouched(prev => ({ ...prev, ...Object.fromEntries(rows.filter(r => r.status === status).map(r => [r.id, on])) }));

  const apply = async () => {
    if (!total) return;
    setSaving(true);
    const { error } = await supabase.rpc('apply_saipos_codes', { p: payload as never });
    setSaving(false);
    if (error) { toast({ title: 'Nada foi gravado', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Códigos importados', description: `${payload.updates.length} produto(s) receberam código e ${payload.creates.length} produto(s) foram criados.` });
    await onChanged(); setOpen(false); reset();
  };

  return <>
    <Button mutation variant="outline" className="gap-1" onClick={() => setOpen(true)}><FileSpreadsheet className="h-4 w-4" />Importar códigos da Saipos</Button>
    <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) reset(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col">
        <DialogHeader><DialogTitle>Importar códigos da Saipos</DialogTitle>
          <DialogDescription>Envie a planilha "Códigos de integração" exportada da Saipos (.xlsx). O sistema liga cada item do cardápio a um produto pelo código. Nada é gravado antes de você confirmar; preços de produtos já cadastrados, estoque e financeiro não mudam.</DialogDescription></DialogHeader>
        <input ref={input} type="file" accept=".xlsx,.xlsm,.xls" className="hidden" aria-label="Arquivo da planilha de códigos da Saipos" onChange={e => void read(e.target.files?.[0])} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" className="gap-1" onClick={() => input.current?.click()}><Upload className="h-4 w-4" />{sheet ? 'Trocar arquivo' : 'Escolher arquivo'}</Button>
          {file && <span className="text-sm text-muted-foreground">{file}</span>}
        </div>

        {sheet && <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {ORDER.map(s => <div key={s} className="rounded-2xl border p-2"><p className="text-xs text-muted-foreground">{statusLabel[s]}</p><p className="font-heading text-lg font-semibold tabular-nums">{count(s)}</p></div>)}
          </div>
          <p className="text-xs text-muted-foreground">{sheet.items.length} itens do cardápio lidos. {sheet.complements} complementos (opções de combos) e {sheet.inactive} itens inativos ficaram de fora. Em "Produto novo", escolha um produto existente quando o nome na Saipos for diferente do cadastro.</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button size="sm" variant="ghost" onClick={() => setAll('novo', false)}>Desmarcar produtos novos</Button>
            <Button size="sm" variant="ghost" onClick={() => setAll('novo', true)}>Marcar produtos novos</Button>
            <label className="ml-auto flex items-center gap-2"><Checkbox checked={showEqual} onCheckedChange={v => setShowEqual(v === true)} />Mostrar os já ligados</label>
          </div>
          <div className="overflow-x-auto rounded-2xl border"><table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="w-8 p-2" /><th className="p-2 font-medium">Item na Saipos</th><th className="p-2 font-medium">Código</th><th className="p-2 font-medium">Situação</th><th className="p-2 font-medium">Produto no sistema</th></tr></thead>
            <tbody>
              {visible.map(r => {
                const fixed = r.status === 'igual' || (r.status === 'bloqueado' && !links[r.item.code]);
                const canLink = r.status === 'novo' || !!links[r.item.code];
                return <tr key={r.id} className="border-b align-top last:border-0">
                  <td className="p-2">{r.status !== 'igual' && r.status !== 'bloqueado' && <Checkbox aria-label={`Importar ${r.item.name}`} checked={selected.has(r.id)} onCheckedChange={v => setTouched(p => ({ ...p, [r.id]: v === true }))} />}</td>
                  <td className="p-2"><p className="font-medium">{r.item.name}</p><p className="text-xs text-muted-foreground">{r.item.category}{r.item.price ? ` · ${money(r.item.price)}` : ''}</p></td>
                  <td className="p-2 font-mono">{r.item.code}</td>
                  <td className="p-2"><Badge variant="outline" className={`whitespace-nowrap ${statusClass[r.status]}`}>{statusLabel[r.status]}</Badge>{r.note && <p className="mt-1 text-xs text-muted-foreground">{r.note}</p>}</td>
                  <td className="p-2">
                    {canLink ? <select aria-label={`Produto para ${r.item.name}`} className="h-9 w-full min-w-[12rem] rounded-md border bg-background px-2 text-sm" value={links[r.item.code] ?? ''} onChange={e => setLinks(p => { const n = { ...p }; if (e.target.value) n[r.item.code] = e.target.value; else delete n[r.item.code]; return n; })}>
                      <option value="">Criar produto novo</option>
                      {linkableProducts(rows, products, r).map(p => <option key={p.id} value={p.id}>{p.name}{p.code ? ` (${p.code})` : ''}</option>)}
                    </select> : fixed && !r.product ? '—' : <><p>{r.product?.name}</p>{r.status === 'trocar' && <p className="text-xs text-muted-foreground">código atual {r.product?.code} → {r.item.code}</p>}</>}
                  </td>
                </tr>;
              })}
              {!visible.length && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground">Todos os itens da planilha já estão ligados a um produto.</td></tr>}
            </tbody>
          </table></div>
        </div>}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button mutation disabled={!total || saving} onClick={() => void apply()}>{saving ? 'Gravando…' : total ? `Aplicar ${total} alteração(ões)` : 'Nada a aplicar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
