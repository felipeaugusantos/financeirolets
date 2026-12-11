/**
 * Áreas operacionais que substituíram a antiga tela única "Fábrica & Operações".
 * Cada aba pertence a uma só área; a primeira aba de cada área abre no endereço base.
 */
export type AreaTab = { key: string; label: string };
export type OperationArea = { key: string; base: string; title: string; description: string; tabs: AreaTab[] };

export const operationAreas: OperationArea[] = [
  {
    key: 'producao', base: '/producao', title: 'Produção',
    description: 'O que produzir no dia, fornadas, massas e recheios, fichas técnicas, precificação e produtos.',
    tabs: [
      { key: 'producao', label: 'Sugestão de produção' },
      { key: 'fornadas', label: 'Fornadas' },
      { key: 'bases', label: 'Massas e recheios' },
      { key: 'fichas', label: 'Fichas técnicas' },
      { key: 'precificacao', label: 'Precificação & margens' },
      { key: 'alteracoes-preco', label: 'Alterações de preço' },
      { key: 'produtos', label: 'Produtos' },
    ],
  },
  {
    key: 'suprimentos', base: '/suprimentos', title: 'Suprimentos & Estoque',
    description: 'Estoque de ingredientes, CMV e contagem, pedidos de compra e cadastro de ingredientes.',
    tabs: [
      { key: 'estoque', label: 'Estoque' },
      { key: 'compras', label: 'Compras & críticos' },
      { key: 'ingredientes', label: 'Ingredientes' },
    ],
  },
  {
    key: 'logistica', base: '/logistica', title: 'Expedição & Logística',
    description: 'Envio para as lojas, estoque de prontos, pedidos de clientes e entregadores.',
    tabs: [
      { key: 'transferencias', label: 'Transferências' },
      { key: 'prontos', label: 'Estoque de prontos' },
      { key: 'pedidos', label: 'Distribuição & pedidos' },
      { key: 'entregas', label: 'Entregadores' },
    ],
  },
  {
    key: 'vendas', base: '/vendas-lojas', title: 'Vendas das lojas',
    description: 'Vendas por canal, itens vendidos nas lojas e funil de distribuição. Somente consulta e importação.',
    tabs: [
      { key: 'canais', label: 'Vendas por canal' },
      { key: 'itens', label: 'Análise de itens' },
      { key: 'funil', label: 'Funil de distribuição' },
    ],
  },
];

export const tabUrl = (area: OperationArea, tab: string) => (tab === area.tabs[0].key ? area.base : `${area.base}/${tab}`);

export function areaForPath(pathname: string): OperationArea | undefined {
  const base = `/${pathname.split('/')[1] ?? ''}`.toLowerCase();
  return operationAreas.find(a => a.base === base);
}

/** Endereço atual de uma aba, esteja ela em qual área estiver. */
export function urlForTab(tab: string | undefined): string | undefined {
  const area = operationAreas.find(a => a.tabs.some(t => t.key === tab));
  return area && tab ? tabUrl(area, tab) : undefined;
}

/**
 * Converte endereços antigos para os atuais, mantendo os filtros: /fabrica e /fabrica/:aba,
 * e também /:area/:aba quando a aba mudou de área (ex.: /logistica/funil). Os demais ficam como estão.
 */
export function migrateLegacyUrl(url: string): string {
  const [path, query] = url.split('?');
  const m = /^\/([^/]+)(?:\/([^/]+))?\/?$/.exec(path);
  if (!m) return url;
  const base = `/${m[1].toLowerCase()}`;
  const tab = m[2]?.toLowerCase();
  let target: string | undefined;
  if (base === '/fabrica') target = urlForTab(tab) ?? operationAreas[0].base;
  else {
    const area = operationAreas.find(a => a.base === base);
    if (area && tab && !area.tabs.some(t => t.key === tab)) target = urlForTab(tab);
  }
  if (!target) return url;
  return query ? `${target}?${query}` : target;
}
