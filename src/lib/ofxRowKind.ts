import type { EnrichedEntry } from '@/hooks/useOfxImport';

export type RowKind = 'transferencia' | 'exata' | 'regra' | 'pendente' | null;

/** Classifica a linha do extrato para a cor: transferência própria > sugestão exata > regra > pendente. */
export function rowKind(v: EnrichedEntry): RowKind {
  const note = (v.entry as { match_note?: string | null }).match_note ?? '';
  if (/transfer[êe]ncia interna/i.test(note)) return 'transferencia';
  if (v.entry.status !== 'pendente') return null;
  if (v.suggestions.some(s => s.basis === 'exato' && s.confidence === 'alta')) return 'exata';
  if (v.ruleLabel) return 'regra';
  return 'pendente';
}
