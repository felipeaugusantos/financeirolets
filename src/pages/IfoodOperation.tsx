import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw, Store, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';
import { DAYS, DAY_LABEL, applyChecklistWeekend, emptyWeek, readShifts, shiftsFromWeek, weekFromShifts, weekProblems, type Day, type Week } from '@/lib/ifoodMerchant';

type Obj = Record<string, unknown>;
interface Call { method: string; path: string; status: number; at: string }
interface Part { data?: unknown; error?: string }
interface Overview { merchantId: string; credential: string; details: Part; status: Part; interruptions: Part; hours: Part }
interface StoreRow { id: string; name: string; merchant_id: string | null }
interface Confirm { title: string; text: string; action: string; run: () => Promise<void> }

const TZ = 'America/Sao_Paulo';
const when = (iso: unknown) => { const d = new Date(String(iso)); return Number.isNaN(d.getTime()) ? String(iso ?? '—') : d.toLocaleString('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }); };
const clock = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, dateStyle: 'short', timeStyle: 'medium' });
const list = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
/** Valor para o campo de data e hora do navegador, no horário local do computador. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const DETAIL_LABEL: Record<string, string> = {
  name: 'Nome', corporateName: 'Razão social', id: 'ID da loja', status: 'Situação', type: 'Tipo', description: 'Descrição',
  averageTicket: 'Ticket médio', exclusive: 'Exclusiva', createdAt: 'Criada em',
  'address.street': 'Rua', 'address.number': 'Número', 'address.district': 'Bairro', 'address.city': 'Cidade', 'address.state': 'Estado', 'address.postalCode': 'CEP', 'address.country': 'País',
};
/** Todos os campos simples devolvidos pelo iFood, com os de endereço incluídos. */
function detailRows(d: unknown): [string, string][] {
  const out: [string, string][] = [];
  const walk = (o: Obj, prefix: string) => {
    for (const [k, v] of Object.entries(o)) {
      const key = prefix + k;
      if (v == null || v === '') continue;
      if (typeof v === 'object') { if (!Array.isArray(v) && !prefix) walk(v as Obj, `${k}.`); continue; }
      out.push([DETAIL_LABEL[key] ?? key, typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : key === 'createdAt' ? when(v) : String(v)]);
    }
  };
  if (d && typeof d === 'object') walk(d as Obj, '');
  return out;
}

async function callMerchant(body: Obj): Promise<{ data: Obj; calls: Call[] }> {
  const { data, error } = await supabase.functions.invoke('ifood-merchant', { body });
  if (!error && data?.error) throw Object.assign(new Error(String(data.error)), { calls: data.calls ?? [] });
  if (!error) return { data: data ?? {}, calls: data?.calls ?? [] };
  let message = 'O iFood não respondeu como esperado.';
  let calls: Call[] = [];
  try { const j = await (error as { context?: Response }).context?.json(); message = j?.error ?? message; calls = j?.calls ?? []; } catch { /* resposta sem corpo */ }
  throw Object.assign(new Error(message), { calls });
}

export default function IfoodOperation() {
  const { toast } = useToast();
  const readOnly = useReadOnlyProfile();
  const [params, setParams] = useSearchParams();
  const [stores, setStores] = useState<StoreRow[] | null>(null);
  const storeId = params.get('loja') ?? stores?.[0]?.id ?? '';
  const [linked, setLinked] = useState<Part | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [calls, setCalls] = useState<Call[]>([]);
  const [week, setWeek] = useState<Week>(emptyWeek());
  const [pause, setPause] = useState(() => ({ description: '', start: localInput(new Date()), end: localInput(new Date(Date.now() + 3600000)) }));
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const log = (c: Call[]) => setCalls(prev => [...c, ...prev].slice(0, 100));

  useEffect(() => {
    supabase.from('ifood_stores').select('id,name,merchant_id').eq('active', true).order('name').then(({ data }) => setStores(data ?? []));
  }, []);

  const load = useCallback(async () => {
    if (!storeId) return;
    setLoading(true); setLoadError(null);
    const [l, o] = await Promise.allSettled([callMerchant({ action: 'list', storeId }), callMerchant({ action: 'overview', storeId })]);
    for (const r of [l, o]) log(r.status === 'fulfilled' ? r.value.calls : (r.reason?.calls ?? []));
    setLinked(l.status === 'fulfilled' ? { data: l.value.data.data } : { error: l.reason?.message });
    if (o.status === 'fulfilled') {
      const ov = o.value.data as unknown as Overview;
      setOverview(ov);
      setWeek(weekFromShifts(readShifts(ov.hours.data)));
    } else { setOverview(null); setLoadError(o.reason?.message ?? 'Não foi possível consultar o iFood.'); }
    setLoading(false);
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);

  const write = async (body: Obj, done: string) => {
    setBusy(true);
    try {
      const r = await callMerchant({ ...body, storeId });
      log(r.calls);
      toast({ title: done });
      await load();
    } catch (e) {
      log((e as { calls?: Call[] }).calls ?? []);
      toast({ title: 'O iFood não aceitou', description: (e as Error).message, variant: 'destructive' });
    }
    setBusy(false);
  };

  const store = stores?.find(s => s.id === storeId);
  const merchants = list(linked?.data);
  const operations = list(overview?.status.data);
  const pauses = list(overview?.interruptions.data);
  const current = useMemo(() => weekFromShifts(readShifts(overview?.hours.data)), [overview]);
  const problems = weekProblems(week);
  const changed = JSON.stringify(shiftsFromWeek(week)) !== JSON.stringify(shiftsFromWeek(current));
  const setRange = (day: Day, i: number, field: 'start' | 'end', value: string) =>
    setWeek(w => ({ ...w, [day]: w[day].map((r, j) => (j === i ? { ...r, [field]: value } : r)) }));

  const askPause = () => {
    const start = new Date(pause.start), end = new Date(pause.end);
    if (pause.description.trim().length < 3) { toast({ title: 'Descreva o motivo da pausa', variant: 'destructive' }); return; }
    if (!(end > start) || end <= new Date()) { toast({ title: 'Confira o início e o fim da pausa', description: 'O fim precisa ser depois do início e ainda não ter passado.', variant: 'destructive' }); return; }
    setConfirm({
      title: 'Pausar a loja no iFood?', action: 'Pausar loja',
      text: `${store?.name} deixa de receber pedidos no iFood de ${when(start.toISOString())} até ${when(end.toISOString())}.`,
      run: () => write({ action: 'createInterruption', description: pause.description.trim(), start: start.toISOString(), end: end.toISOString() }, 'Pausa criada no iFood'),
    });
  };
  const askHours = () => setConfirm({
    title: 'Gravar estes horários no iFood?', action: 'Gravar horários',
    text: `A grade da semana inteira de ${store?.name} no iFood será substituída pela que está na tela. Dias sem horário ficam fechados.`,
    run: () => write({ action: 'setHours', shifts: shiftsFromWeek(week) }, 'Horários gravados no iFood'),
  });

  if (stores && !stores.length) return <div className="p-6 text-sm text-muted-foreground">Cadastre as lojas em Configurações › Lojas iFood para usar a operação.</div>;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><Store className="h-6 w-6" /> Operação iFood</h1>
        <Select value={storeId} onValueChange={v => setParams(p => { p.set('loja', v); return p; })}>
          <SelectTrigger className="w-64" aria-label="Loja"><SelectValue placeholder="Escolha a loja" /></SelectTrigger>
          <SelectContent>{(stores ?? []).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" onClick={() => void load()} disabled={loading || !storeId} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Consultar iFood
        </Button>
        {overview && <span className="text-xs text-muted-foreground">Credencial {overview.credential}</span>}
      </div>
      <p className="text-sm text-muted-foreground">Tudo aqui é consultado e alterado direto no iFood. Nada entra no financeiro, no DRE ou no Dashboard.</p>
      {loadError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{loadError}</p>}

      <Card>
        <CardHeader><CardTitle className="text-base">Lojas vinculadas ao aplicativo</CardTitle></CardHeader>
        <CardContent>
          {linked?.error ? <p className="text-sm text-destructive">{linked.error}</p> : !linked ? <p className="text-sm text-muted-foreground">Consultando…</p> : !merchants.length ? <p className="text-sm text-muted-foreground">O iFood não devolveu nenhuma loja para este aplicativo.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Loja</TableHead><TableHead>Razão social</TableHead><TableHead>ID da loja</TableHead><TableHead>No sistema</TableHead></TableRow></TableHeader>
              <TableBody>{merchants.map(m => {
                const mine = stores?.find(s => s.merchant_id === m.id);
                return (
                  <TableRow key={String(m.id)}>
                    <TableCell className="font-medium">{String(m.name ?? '—')}</TableCell>
                    <TableCell>{String(m.corporateName ?? '—')}</TableCell>
                    <TableCell className="font-mono text-xs">{String(m.id)}</TableCell>
                    <TableCell>{mine ? <Button variant="link" className="h-auto p-0" onClick={() => setParams(p => { p.set('loja', mine.id); return p; })}>{mine.name}</Button> : <span className="text-muted-foreground">Não cadastrada</span>}</TableCell>
                  </TableRow>
                );
              })}</TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {overview && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Detalhes da loja</CardTitle></CardHeader>
              <CardContent>
                {overview.details.error ? <p className="text-sm text-destructive">{overview.details.error}</p> : (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    {detailRows(overview.details.data).map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="break-words">{v}</dd></div>))}
                  </dl>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Disponibilidade</CardTitle><CardDescription>Como a loja aparece agora para os clientes.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {overview.status.error ? <p className="text-sm text-destructive">{overview.status.error}</p> : !operations.length ? <p className="text-sm text-muted-foreground">O iFood não devolveu a disponibilidade.</p> : operations.map((op, i) => {
                  const msg = (op.message ?? {}) as Obj;
                  return (
                    <div key={i} className="rounded-md border p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={op.available ? 'default' : 'destructive'}>{op.available ? 'Aberta' : 'Fechada'}</Badge>
                        <span className="font-medium">{String(op.operation ?? '')}</span>
                        <span className="text-muted-foreground">{String(op.salesChannel ?? '')}</span>
                        {op.state != null && <Badge variant="outline">{String(op.state)}</Badge>}
                      </div>
                      {msg.title != null && <p className="mt-2">{String(msg.title)}{msg.subtitle ? ` — ${String(msg.subtitle)}` : ''}</p>}
                      <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                        {list(op.validations).map((v, j) => { const m = (v.message ?? {}) as Obj; return <li key={j}>{String(v.state ?? '')} · {String(m.title ?? v.code ?? v.id ?? '')}{m.subtitle ? ` — ${String(m.subtitle)}` : ''}</li>; })}
                      </ul>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Pausas</CardTitle><CardDescription>Uma pausa fecha a loja no iFood durante o período.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {!readOnly && (
                <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
                  <div className="space-y-1"><Label htmlFor="pause-desc">Motivo</Label><Input id="pause-desc" value={pause.description} maxLength={200} placeholder="Ex.: Manutenção do forno" onChange={e => setPause(p => ({ ...p, description: e.target.value }))} /></div>
                  <div className="space-y-1"><Label htmlFor="pause-start">Início</Label><Input id="pause-start" type="datetime-local" value={pause.start} onChange={e => setPause(p => ({ ...p, start: e.target.value }))} /></div>
                  <div className="space-y-1"><Label htmlFor="pause-end">Fim</Label><Input id="pause-end" type="datetime-local" value={pause.end} onChange={e => setPause(p => ({ ...p, end: e.target.value }))} /></div>
                  <Button mutation onClick={askPause} disabled={busy}>Criar pausa</Button>
                </div>
              )}
              {overview.interruptions.error ? <p className="text-sm text-destructive">{overview.interruptions.error}</p> : !pauses.length ? <p className="text-sm text-muted-foreground">Nenhuma pausa ativa no iFood.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Motivo</TableHead><TableHead>Início</TableHead><TableHead>Fim</TableHead><TableHead className="w-12" /></TableRow></TableHeader>
                  <TableBody>{pauses.map(p => (
                    <TableRow key={String(p.id)}>
                      <TableCell>{String(p.description ?? '—')}</TableCell><TableCell>{when(p.start)}</TableCell><TableCell>{when(p.end)}</TableCell>
                      <TableCell>
                        <Button mutation variant="ghost" size="icon" aria-label={`Remover pausa ${String(p.description ?? '')}`} disabled={busy}
                          onClick={() => setConfirm({ title: 'Remover a pausa?', action: 'Remover pausa', text: `${store?.name} volta a receber pedidos no iFood conforme o horário de funcionamento.`, run: () => write({ action: 'deleteInterruption', interruptionId: String(p.id) }, 'Pausa removida no iFood') })}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Horário de funcionamento</CardTitle><CardDescription>Fim menor que o início vale até o dia seguinte. Ao gravar, a semana inteira é substituída no iFood.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {overview.hours.error && <p className="text-sm text-destructive">{overview.hours.error}</p>}
              {DAYS.map(day => (
                <div key={day} className="flex flex-wrap items-center gap-2 border-b pb-2 last:border-0">
                  <span className="w-20 text-sm font-medium">{DAY_LABEL[day]}</span>
                  {!week[day].length && <span className="text-sm text-muted-foreground">Fechada</span>}
                  {week[day].map((r, i) => readOnly ? <Badge key={i} variant="secondary">{r.start} às {r.end}</Badge> : (
                    <span key={i} className="flex items-center gap-1 rounded-md border px-1.5 py-1">
                      <Input type="time" aria-label={`${DAY_LABEL[day]} início ${i + 1}`} className="h-8 w-28" value={r.start} onChange={e => setRange(day, i, 'start', e.target.value)} />
                      <span className="text-xs text-muted-foreground">às</span>
                      <Input type="time" aria-label={`${DAY_LABEL[day]} fim ${i + 1}`} className="h-8 w-28" value={r.end} onChange={e => setRange(day, i, 'end', e.target.value)} />
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Remover horário ${i + 1} de ${DAY_LABEL[day]}`} onClick={() => setWeek(w => ({ ...w, [day]: w[day].filter((_, j) => j !== i) }))}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </span>
                  ))}
                  {!readOnly && <Button variant="ghost" size="sm" className="gap-1" aria-label={`Adicionar horário em ${DAY_LABEL[day]}`} onClick={() => setWeek(w => ({ ...w, [day]: [...w[day], { start: '', end: '' }] }))}><Plus className="h-3.5 w-3.5" /> Horário</Button>}
                </div>
              ))}
              {problems.map(p => <p key={p} className="text-sm text-destructive">{p}</p>)}
              <div className="flex flex-wrap items-center gap-2">
                <Button mutation variant="outline" onClick={() => setWeek(w => applyChecklistWeekend(w))}>Preencher sábado e domingo da homologação</Button>
                <Button mutation onClick={askHours} disabled={busy || !changed || problems.length > 0 || !shiftsFromWeek(week).length}>Gravar horários no iFood</Button>
                {changed && !readOnly && <><Button variant="ghost" onClick={() => setWeek(current)}>Desfazer alterações</Button><span className="text-xs text-muted-foreground">Há alterações ainda não gravadas no iFood.</span></>}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Chamadas feitas ao iFood nesta sessão</CardTitle><CardDescription>Data e hora de Brasília, para conferir com os registros do Portal do Desenvolvedor.</CardDescription></CardHeader>
        <CardContent>
          {!calls.length ? <p className="text-sm text-muted-foreground">Nenhuma chamada ainda.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Data e hora</TableHead><TableHead>Método</TableHead><TableHead>Endereço</TableHead><TableHead>Resposta</TableHead></TableRow></TableHeader>
              <TableBody>{calls.map((c, i) => (
                <TableRow key={`${c.at}-${i}`}>
                  <TableCell className="whitespace-nowrap">{clock(c.at)}</TableCell><TableCell>{c.method}</TableCell>
                  <TableCell className="break-all font-mono text-xs">{c.path}</TableCell>
                  <TableCell><Badge variant={c.status < 300 ? 'default' : 'destructive'}>{c.status}</Badge></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!confirm} onOpenChange={o => { if (!o) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const c = confirm; setConfirm(null); void c?.run(); }}>{confirm?.action}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
