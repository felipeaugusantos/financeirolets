import { ArrowDown, ArrowUp, ArrowUpDown, Ban, CheckCircle2, MoreHorizontal, Paperclip, Pencil, Repeat, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useIsMobile } from '@/hooks/use-mobile';
import { billSituation, daysOverdue, type BillSortKey, type BillView } from '@/lib/billRules';
import type { AttachmentRef } from '@/lib/attachments';
import type { BillRow } from '@/hooks/useBills';

const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatDate(d: string | null) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

interface Props {
  bills: BillRow[];
  tab: 'pagar' | 'receber';
  view: BillView;
  today: string;
  readOnly: boolean;
  sort: { key: BillSortKey; desc: boolean };
  onSort: (key: BillSortKey) => void;
  selected: Set<string>;
  onToggle: (id: string) => void;
  attachments: Map<string, AttachmentRef[]>;
  reconciled: Set<string>;
  onPay: (bill: BillRow) => void;
  onEdit: (bill: BillRow) => void;
  onCancel: (bill: BillRow) => void;
  onReopen: (bill: BillRow) => void;
  onOpenAttachment: (ref: AttachmentRef) => void;
}

function StatusBadge({ bill, today }: { bill: BillRow; today: string }) {
  const s = billSituation(bill, today);
  if (s === 'paga') return <Badge className="text-[10px] whitespace-nowrap bg-success text-success-foreground">{bill.status === 'pago' ? 'Pago' : 'Recebido'}</Badge>;
  if (s === 'cancelada') return <Badge variant="outline" className="text-[10px] whitespace-nowrap text-muted-foreground">Cancelada</Badge>;
  if (s === 'vencida') {
    const days = daysOverdue(bill, today);
    return <Badge variant="destructive" className="text-[10px] whitespace-nowrap">Vencida há {days} dia{days > 1 ? 's' : ''}</Badge>;
  }
  if (s === 'hoje') return <Badge variant="outline" className="text-[10px] whitespace-nowrap border-warning text-warning">Vence Hoje</Badge>;
  if (s === 'sem_vencimento') return <Badge variant="secondary" className="text-[10px] whitespace-nowrap">Sem vencimento</Badge>;
  return <Badge variant="secondary" className="text-[10px] whitespace-nowrap">{bill.status === 'agendado' ? 'Agendado' : 'Pendente'}</Badge>;
}

function ExtraBadges({ bill, reconciled }: { bill: BillRow; reconciled: boolean }) {
  return (
    <>
      {bill.installment_total && bill.installment_total > 1 && (
        <Badge variant="outline" className="text-[10px] whitespace-nowrap">{bill.installment_number}/{bill.installment_total}</Badge>
      )}
      {(bill.is_recurring || bill.recurrence_parent_id) && (
        <Badge variant="outline" className="text-[10px] gap-1 whitespace-nowrap border-accent text-accent">
          <Repeat className="h-3 w-3" /> Recorrente
        </Badge>
      )}
      {reconciled && <Badge variant="outline" className="text-[10px] whitespace-nowrap">Conciliada</Badge>}
    </>
  );
}

export default function BillsTable(props: Props) {
  const { bills, tab, view, today, readOnly, sort, onSort, selected, onToggle, attachments, reconciled } = props;
  const isMobile = useIsMobile();
  const selectable = view === 'pendentes' && !readOnly;
  const amountColor = view === 'canceladas' ? 'text-muted-foreground line-through' : tab === 'pagar' ? 'text-destructive' : 'text-success';

  const renderFiles = (bill: BillRow) => {
    const list = attachments.get(bill.id);
    if (!list?.length) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-7 px-1.5 gap-1 text-xs text-muted-foreground" aria-label={`Anexos de ${bill.description}`}>
            <Paperclip className="h-3.5 w-3.5" /> {list.length}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="text-xs">Anexos</DropdownMenuLabel>
          {list.map((a) => (
            <DropdownMenuItem key={a.id} onClick={() => props.onOpenAttachment(a)}>
              <span className="max-w-[220px] truncate">{a.file_name}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const renderActions = (bill: BillRow) => {
    if (readOnly) return null;
    const locked = reconciled.has(bill.id);
    return (
      <div className="flex items-center justify-end gap-1">
        {view === 'pendentes' && (
          <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => props.onPay(bill)}>
            <CheckCircle2 className="h-3 w-3" /> {tab === 'pagar' ? 'Pagar' : 'Receber'}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Mais ações de ${bill.description}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {view !== 'canceladas' && (
              <DropdownMenuItem onClick={() => props.onEdit(bill)}>
                <Pencil className="h-3 w-3 mr-2" /> Editar
              </DropdownMenuItem>
            )}
            {view === 'pendentes' && (
              <DropdownMenuItem className="text-destructive" onClick={() => props.onCancel(bill)}>
                <Ban className="h-3 w-3 mr-2" /> Cancelar conta
              </DropdownMenuItem>
            )}
            {view !== 'pendentes' && (
              <DropdownMenuItem disabled={locked} onClick={() => props.onReopen(bill)}>
                <RotateCcw className="h-3 w-3 mr-2" /> {locked ? 'Reabrir (desfaça a conciliação antes)' : 'Reabrir conta'}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  if (isMobile) {
    return (
      <div className="space-y-2">
        {bills.map((bill) => {
          const overdue = billSituation(bill, today) === 'vencida';
          const isSelected = selected.has(bill.id);
          return (
            <Card key={bill.id} className={`shadow-card rounded-xl border-border ${overdue ? 'border-l-4 border-l-destructive' : ''} ${isSelected ? 'ring-2 ring-primary' : ''}`}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  {selectable && (
                    <Checkbox checked={isSelected} onCheckedChange={() => onToggle(bill.id)} className="mt-1 shrink-0" aria-label={`Selecionar ${bill.description}`} />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-card-foreground break-words">{bill.description}</p>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <StatusBadge bill={bill} today={today} />
                      <ExtraBadges bill={bill} reconciled={reconciled.has(bill.id)} />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {[bill.partner?.name, bill.unit?.name, bill.category?.name].filter(Boolean).join(' • ') || 'Sem parceiro'}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Venc: {formatDate(bill.due_date)}
                      {view === 'pagas' && ` • ${tab === 'pagar' ? 'Pago' : 'Recebido'} em ${formatDate(bill.payment_date)}`}
                      {bill.account?.name && ` • ${bill.account.name}`}
                    </p>
                  </div>
                  <span className={`text-base font-bold font-heading shrink-0 ${amountColor}`}>{fmt(Number(bill.net_amount))}</span>
                </div>
                <div className="flex items-center justify-end gap-1 mt-2">
                  {renderFiles(bill)}
                  {renderActions(bill)}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  }

  const sortHead = (label: string, column: BillSortKey, className?: string) => {
    const active = sort.key === column;
    const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
    return (
      <TableHead key={column} className={className} aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className={`inline-flex items-center gap-1 hover:text-foreground ${active ? 'text-foreground font-semibold' : ''}`} onClick={() => onSort(column)}>
          {label} <Icon className="h-3 w-3" />
        </button>
      </TableHead>
    );
  };

  return (
    <Card className="shadow-card rounded-2xl border-border overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {selectable && <TableHead className="w-10" />}
              {sortHead('Vencimento', 'vencimento')}
              {view === 'pagas' && sortHead(tab === 'pagar' ? 'Pago em' : 'Recebido em', 'pagamento')}
              {sortHead('Descrição', 'descricao')}
              {sortHead(tab === 'pagar' ? 'Fornecedor' : 'Cliente', 'parceiro')}
              <TableHead>Categoria / Unidade</TableHead>
              <TableHead>Situação</TableHead>
              {sortHead('Valor', 'valor', 'text-right')}
              <TableHead className="text-right w-[1%]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {bills.map((bill) => {
              const overdue = billSituation(bill, today) === 'vencida';
              const isSelected = selected.has(bill.id);
              return (
                <TableRow key={bill.id} data-state={isSelected ? 'selected' : undefined} className={overdue ? 'bg-destructive/5' : ''}>
                  {selectable && (
                    <TableCell>
                      <Checkbox checked={isSelected} onCheckedChange={() => onToggle(bill.id)} aria-label={`Selecionar ${bill.description}`} />
                    </TableCell>
                  )}
                  <TableCell className={`whitespace-nowrap text-sm ${overdue ? 'text-destructive font-medium' : ''}`}>{formatDate(bill.due_date)}</TableCell>
                  {view === 'pagas' && <TableCell className="whitespace-nowrap text-sm">{formatDate(bill.payment_date)}</TableCell>}
                  <TableCell className="max-w-[280px]">
                    <p className="text-sm font-medium text-card-foreground break-words">{bill.description}</p>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5 empty:hidden">
                      <ExtraBadges bill={bill} reconciled={reconciled.has(bill.id)} />
                    </div>
                  </TableCell>
                  <TableCell className="text-sm max-w-[180px] break-words">{bill.partner?.name ?? '—'}</TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[180px]">
                    <p className="break-words">{bill.category?.name ?? 'Sem categoria'}</p>
                    <p className="break-words">{bill.unit?.name ?? 'Sem unidade'}{bill.account?.name ? ` • ${bill.account.name}` : ''}</p>
                  </TableCell>
                  <TableCell><StatusBadge bill={bill} today={today} /></TableCell>
                  <TableCell className={`text-right whitespace-nowrap font-semibold font-heading ${amountColor}`}>{fmt(Number(bill.net_amount))}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {renderFiles(bill)}
                      {renderActions(bill)}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
