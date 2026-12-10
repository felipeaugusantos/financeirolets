export const reportViews = [
  { key: 'dre', title: 'DRE & Fluxo Gerencial' },
  { key: 'dre-gerencial', title: 'DRE Contábil (CPC 26)' },
  { key: 'dre-comparativo', title: 'DRE Comparativo' },
  { key: 'cashflow', title: 'Fluxo de Caixa' },
  { key: 'cashflow-unidade', title: 'Fluxo de Caixa por Unidade' },
  { key: 'reconciliacao', title: 'Reconciliação' },
] as const;

export const reportUrl = (key: string) => `/relatorios?r=${key}`;
