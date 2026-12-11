export const reportViews = [
  { key: 'dre', title: 'DRE & Fluxo Gerencial' },
  { key: 'dre-gerencial', title: 'DRE Contábil (CPC 26)' },
  { key: 'dre-comparativo', title: 'DRE Comparativo' },
  { key: 'cashflow', title: 'Fluxo de Caixa' },
  { key: 'cashflow-unidade', title: 'Fluxo de Caixa por Unidade' },
  { key: 'tesouraria', title: 'Projeção de Caixa — 13 semanas' },
  { key: 'reconciliacao', title: 'Reconciliação' },
  { key: 'alteracoes-preco', title: 'Alterações de preço' },
] as const;

export const reportUrl = (key: string) => `/relatorios?r=${key}`;
