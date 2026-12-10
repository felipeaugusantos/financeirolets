import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { monthLabel } from '@/lib/dreInsights';
import type { DreLineResult } from '@/hooks/useDreReport';

const fmt = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Mesmas linhas do DRE, com uma coluna por mês do período e o total ao final. */
export default function DreMonthlyTable({ lines, months, showCode, compact }: {
  lines: DreLineResult[];
  months: string[];
  showCode: boolean;
  compact: boolean;
}) {
  const valueClass = (v: number, strong: boolean) => cn(
    'text-right tabular-nums whitespace-nowrap',
    v > 0 && 'text-emerald-600',
    v < 0 && 'text-red-500',
    strong && 'font-semibold',
  );
  return (
    <Table wrapperClassName="overflow-visible" className={cn(compact && '[&_td]:py-1.5 [&_th]:py-2')}>
      <TableHeader className="sticky top-0 z-20 bg-card shadow-sm">
        <TableRow>
          {showCode && <TableHead className="w-16 bg-card">#</TableHead>}
          <TableHead className="sticky left-0 z-30 bg-card min-w-[200px]">Linha</TableHead>
          {months.map((m) => (
            <TableHead key={m} className="text-right min-w-[7.5rem] bg-card">{monthLabel(m)}</TableHead>
          ))}
          <TableHead className="text-right min-w-[8rem] bg-card">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((line) => (
          <TableRow
            key={line.id}
            className={cn(
              line.is_subtotal && 'bg-muted/50 font-semibold',
              line.depth === 0 && line.is_subtotal && 'border-t-2 border-border',
            )}
          >
            {showCode && <TableCell className="text-xs text-muted-foreground">{line.code || ''}</TableCell>}
            <TableCell
              style={{ paddingLeft: `${(line.depth * 1.5) + 1}rem` }}
              className={cn('sticky left-0 z-10 min-w-[200px]', line.is_subtotal ? 'font-semibold bg-muted' : 'text-sm bg-card')}
            >
              {line.name}
            </TableCell>
            {months.map((m, i) => {
              const v = line.monthValues?.[i] ?? 0;
              return (
                <TableCell key={m} className={cn(valueClass(v, line.is_subtotal), 'text-sm')}>
                  {v !== 0 ? fmt(v) : <span className="text-muted-foreground">—</span>}
                </TableCell>
              );
            })}
            <TableCell className={cn(valueClass(line.value, true), 'bg-muted/30')}>{fmt(line.value)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
