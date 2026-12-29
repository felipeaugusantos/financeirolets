import type { OfxAllocation } from '@/hooks/useOfxImport';

export interface OfxSplitRow { unit_id: string | null; front_id: string | null; pct: string }

export function resolveOfxSplit(rows: OfxSplitRow[]) {
  const allocations: OfxAllocation[] = rows.map(r => ({
    unit_id: r.unit_id, front_id: r.front_id,
    allocation_type: 'percentual', value: Number(r.pct.replace(',', '.')),
  }));
  const total = allocations.reduce((sum, a) => sum + a.value, 0);
  const valid = allocations.length > 0 && allocations.every(a =>
    (a.unit_id || a.front_id) && Number.isFinite(a.value) && a.value > 0
  ) && Math.abs(total - 100) < 0.01;
  return { allocations, total, valid };
}
