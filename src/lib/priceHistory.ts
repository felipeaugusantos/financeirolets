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
