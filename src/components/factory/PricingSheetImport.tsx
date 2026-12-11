import { useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SECTION_LABEL, planPricingImport, readPricingSheet, type Choices, type DbIngredient, type DbPreparationItem, type DbProduct, type DbRecipe, type ParsedSheet, type RowStatus, type Section, type SheetBook, type SheetLink } from '@/lib/pricingSheet';

const SECTIONS: Section[] = ['insumos', 'preparos', 'fichas', 'fabrica', 'loja'];
const statusLabel: Record<RowStatus, string> = { novo: 'Novo', alterar: 'Muda', igual: 'Igual', bloqueado: 'Não importado' };
const statusClass: Record<RowStatus, string> = { novo: 'border-transparent bg-success text-success-foreground', alterar: 'border-transparent bg-warning text-warning-foreground', igual: '', bloqueado: 'border-transparent bg-destructive text-destructive-foreground' };
const kindLabel = { insumo: 'Insumo', preparo: 'Massa ou recheio', produto: 'Produto' } as const;

interface Props { ingredients: DbIngredient[]; preparationItems: DbPreparationItem[]; products: DbProduct[]; recipes: DbRecipe[]; onChanged: () => void }

/** Importa a planilha de Precificação da Fábrica: mostra o que muda, o operador confere e tudo é gravado de uma vez. Não lança no financeiro. */
export function PricingSheetImport({ ingredients, preparationItems, products, recipes, onChanged }: Props) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState('');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [links, setLinks] = useState<SheetLink[]>([]);
  const [choices, setChoices] = useState<Choices>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [showEqual, setShowEqual] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    void supabase.from('pricing_sheet_links').select('kind,sheet_key,target_id').then(({ data }) => setLinks(data ?? []));
  }, [open]);
  const reset = () => { setFile(''); setSheet(null); setChoices({}); setExcluded(new Set()); setShowEqual(false); };

  const read = async (f: File | undefined) => {
    if (!f) return;
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.read(await f.arrayBuffer(), { type: 'array', cellFormula: true });
      const parsed = readPricingSheet(book.Sheets as unknown as SheetBook);
      reset(); setFile(f.name); setSheet(parsed);
    } catch (e) {
      toast({ title: 'Não foi possível ler a planilha', description: e instanceof Error ? e.message : 'Envie o arquivo .xlsx da Precificação da Fábrica.', variant: 'destructive' });
    } finally { if (input.current) input.current.value = ''; }
  };

  const plan = useMemo(() => (sheet ? planPricingImport(sheet, { ingredients, preparationItems, products, recipes, links }, choices) : null), [sheet, ingredients, preparationItems, products, recipes, links, choices]);
  const built = useMemo(() => plan?.buildPayload(excluded) ?? null, [plan, excluded]);
  const count = (section: Section, status: RowStatus) => plan?.rows.filter(r => r.section === section && r.status === status).length ?? 0;
  const toggle = (id: string) => setExcluded(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const apply = async () => {
    if (!built?.count) return;
    setSaving(true);
    const { error } = await supabase.rpc('apply_pricing_sheet', { p: built.payload as never });
    setSaving(false);
    if (error) { toast({ title: 'Nada foi gravado', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Planilha importada', description: `${built.count} alteração(ões) aplicada(s). Custos e margens já foram recalculados.` });
    onChanged(); setOpen(false); reset();
  };

  return <>
    <Button mutation variant="outline" className="gap-1" onClick={() => setOpen(true)}><FileSpreadsheet className="h-4 w-4" />Importar planilha</Button>
    <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) reset(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col">
        <DialogHeader><DialogTitle>Importar planilha de precificação</DialogTitle>
          <DialogDescription>Envie a planilha "Precificação Fábrica" (.xlsx). O sistema compara as cinco abas com o cadastro e mostra o que muda. Nada é gravado antes de você confirmar, e nada gera lançamento financeiro.</DialogDescription></DialogHeader>
        <input ref={input} type="file" accept=".xlsx,.xlsm,.xls" className="hidden" aria-label="Arquivo da planilha de precificação" onChange={e => void read(e.target.files?.[0])} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" className="gap-1" onClick={() => input.current?.click()}><Upload className="h-4 w-4" />{sheet ? 'Trocar arquivo' : 'Escolher arquivo'}</Button>
          {file && <span className="text-sm text-muted-foreground">{file}</span>}
        </div>

        {plan && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="overflow-x-auto rounded-2xl border"><table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2 font-medium">Parte</th><th className="p-2 text-right font-medium">Novos</th><th className="p-2 text-right font-medium">Mudam</th><th className="p-2 text-right font-medium">Iguais</th><th className="p-2 text-right font-medium">Não importados</th></tr></thead>
            <tbody>{SECTIONS.map(s => <tr key={s} className="border-b last:border-0"><td className="p-2 font-medium">{SECTION_LABEL[s]}</td><td className="p-2 text-right">{count(s, 'novo')}</td><td className="p-2 text-right">{count(s, 'alterar')}</td><td className="p-2 text-right">{count(s, 'igual')}</td><td className={`p-2 text-right ${count(s, 'bloqueado') ? 'font-semibold text-destructive' : ''}`}>{count(s, 'bloqueado')}</td></tr>)}</tbody>
          </table></div>

          {plan.pending.length > 0 && <div className="space-y-2">
            <div><h3 className="font-heading font-semibold">Nomes não reconhecidos</h3><p className="text-sm text-muted-foreground">Diga a que cadastro cada nome da planilha corresponde. A escolha fica guardada para as próximas importações.</p></div>
            {plan.pending.map(p => <div key={p.key} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1"><Badge variant="outline" className="mr-2">{kindLabel[p.kind]}</Badge>{p.label}</span>
              <Select value={p.choice} onValueChange={v => setChoices(prev => ({ ...prev, [p.key]: v }))}><SelectTrigger className="w-72" aria-label={`Ligação de ${p.label}`}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="new">Criar novo cadastro</SelectItem><SelectItem value="skip">Não importar</SelectItem>{p.options.map(o => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select>
            </div>)}
          </div>}

          {SECTIONS.map(s => {
            const rows = plan.rows.filter(r => r.section === s && (showEqual || r.status !== 'igual'));
            if (!rows.length) return null;
            return <div key={s} className="space-y-1">
              <h3 className="font-heading font-semibold">{SECTION_LABEL[s]}</h3>
              <ul className="divide-y rounded-2xl border">{rows.map(r => { const selectable = r.status === 'novo' || r.status === 'alterar'; return <li key={r.id} className="flex items-start gap-2 p-2 text-sm">
                <Checkbox className="mt-0.5" disabled={!selectable} checked={selectable && !excluded.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Importar ${SECTION_LABEL[s]}: ${r.label}`} />
                <div className="min-w-0 flex-1"><p className="font-medium">{r.label}</p>
                  {r.changes.map(c => <p key={c} className="text-muted-foreground">{c}</p>)}
                  {r.problem && <p className="text-destructive">{r.problem}</p>}</div>
                <Badge variant="outline" className={`shrink-0 whitespace-nowrap ${statusClass[r.status]}`}>{statusLabel[r.status]}</Badge>
              </li>; })}</ul>
            </div>;
          })}
          {!plan.rows.some(r => r.status !== 'igual') && <p className="text-sm text-muted-foreground">A planilha está igual ao cadastro: não há nada para atualizar.</p>}
          <Button variant="ghost" size="sm" onClick={() => setShowEqual(v => !v)}>{showEqual ? 'Esconder o que está igual' : 'Mostrar também o que está igual'}</Button>
          {plan.notes.length > 0 && <div className="rounded-2xl border p-3 text-sm text-muted-foreground"><p className="font-medium text-foreground">Avisos da leitura</p>{plan.notes.map(n => <p key={n}>{n}</p>)}</div>}
          <p className="text-xs text-muted-foreground">Custos de massas, recheios e produtos não são importados: o sistema recalcula a partir dos preços dos insumos. A medida (g, ml, un) de insumos já cadastrados é mantida. O que existe no sistema e não está na planilha fica como está.</p>
        </div>}

        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Voltar</Button>
          <Button mutation disabled={!built?.count || saving} onClick={() => void apply()}>{built?.count ? `Aplicar ${built.count} alteração(ões)` : 'Nada para aplicar'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
