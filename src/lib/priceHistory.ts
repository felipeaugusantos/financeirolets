// Histórico de preços e custos da precificação (tabela pricing_history, gravada por gatilho). Só leitura e apresentação.
export type PricingEntity = 'ingrediente' | 'produto';
export interface PricingHistoryRow { id: string; entity: PricingEntity; entity_id: string; field: string; old_value: number | null; new_value: number | null; changed_by: string | null; changed_at: string }

const FIELD_LABELS: Record<string, string> = {
  package_cost: 'Preço da embalagem', package_size: 'Tamanho da embalagem',
  price: 'Preço de balcão', factory_price: 'Preço para a loja', transport_pack_cost: 'Embalagem de transporte',
  store_finish_cost: 'Finalização na loja', store_pack_cost: 'Embalagem individual',
};
export const pricingFieldLabel = (field: string) => FIELD_LABELS[field] ?? field;
/** Campos em reais; o resto (tamanho da embalagem) é quantidade na medida do ingrediente. */
export const isMoneyField = (field: string) => field !== 'package_size';

/** Variação percentual de um valor para o outro; null quando não há base (valor anterior vazio ou zero). */
export function variationPct(oldValue: number | null, newValue: number | null): number | null {
  if (oldValue === null || newValue === null || !(Number(oldValue) > 0)) return null;
  return Math.round(((Number(newValue) - Number(oldValue)) / Number(oldValue)) * 10000) / 100;
}

/** Mais recentes primeiro; empate de horário mantém a ordem recebida. */
export const sortHistory = (rows: PricingHistoryRow[]) =>
  [...rows].sort((a, b) => b.changed_at.localeCompare(a.changed_at));

/** Quando a tabela ainda não existe no banco (migração não aplicada), explica o que fazer em vez de só repetir o erro técnico. */
export function dbErrorHint(message: string, script: string): string {
  return /schema cache|does not exist|could not find the table/i.test(message)
    ? `A tabela ainda não existe no banco. Rode o script ${script} (scripts/producao/17-precificacao) no SQL Editor do Supabase e recarregue a página.`
    : message;
}

export const pricingEntityLabel = (entity: PricingEntity) => (entity === 'ingrediente' ? 'Ingrediente' : 'Produto');

export interface HistoryFilter { field?: string; user?: string; search?: string }
/** Chave usada no filtro "Quem" para alterações sem pessoa identificada (rotinas do sistema). */
export const SYSTEM_USER = 'sistema';

/** Filtra o relatório por campo alterado, por quem alterou e por parte do nome do item (sem diferenciar maiúsculas ou acentos). */
export function filterHistory(rows: PricingHistoryRow[], filter: HistoryFilter, nameOf: (row: PricingHistoryRow) => string): PricingHistoryRow[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = norm(filter.search ?? '');
  return rows.filter(r =>
    (!filter.field || r.field === filter.field)
    && (!filter.user || (r.changed_by ?? SYSTEM_USER) === filter.user)
    && (!q || norm(nameOf(r)).includes(q)));
}

/** Totais do relatório: alterações, itens distintos e quantas subiram ou caíram (valor anterior vazio não conta como alta nem queda). */
export function historySummary(rows: PricingHistoryRow[]) {
  let up = 0, down = 0;
  for (const r of rows) {
    if (r.old_value === null || r.new_value === null) continue;
    if (Number(r.new_value) > Number(r.old_value)) up++;
    else if (Number(r.new_value) < Number(r.old_value)) down++;
  }
  return { changes: rows.length, items: new Set(rows.map(r => `${r.entity}:${r.entity_id}`)).size, up, down };
}
