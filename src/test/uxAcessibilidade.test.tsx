import { cloneElement, type ReactElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const db = vi.hoisted(() => ({ roles: ['admin'] as string[], pending: false }));
const dash = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock('@/integrations/supabase/client', () => {
  const rows = (table: string): unknown[] => ({
    profiles: [{ id: 'u1', email: 'ana@exemplo.test', full_name: 'Ana' }],
    user_roles: db.roles.map((role) => ({ user_id: 'u1', role })),
    units: [{ id: 'a', name: 'Loja A', active: true }],
    categories: [{ id: 'c1', name: 'Insumos', type: 'despesa' }],
  }[table] ?? []);
  const query = (table: string) => {
    const api: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'gte', 'lte', 'not', 'in', 'range']) api[m] = () => api;
    api.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => (db.pending
      ? new Promise<never>(() => {})
      : Promise.resolve({ data: rows(table), error: null })).then(ok, ko);
    return api;
  };
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
      from: query,
      rpc: async () => (db.pending ? new Promise<never>(() => {}) : {
        data: { totals: { gross: 30, orders: 2 }, by_day: [{ day: '2026-09-01', gross: 30, orders: 2 }] }, error: null,
      }),
    },
  };
});
vi.mock('@/hooks/useDashboard', () => ({ useDashboard: () => ({ ...dash.data, reload: () => {} }) }));
vi.mock('@/components/dashboard/CashForecastCard', () => ({ CashForecastCard: () => null }));
vi.mock('@/components/dashboard/ReconciliationCard', () => ({ ReconciliationCard: () => null }));
// Sem largura no jsdom o Recharts não desenha: o treemap é montado aqui com o mesmo `content`.
vi.mock('recharts', async (orig) => ({
  ...(await orig<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: () => null, AreaChart: () => null,
  Treemap: ({ data, content }: { data: object[]; content: ReactElement }) => (
    <svg>{data.map((d, i) => cloneElement(content, { ...d, key: i, depth: 1, x: 0, y: 0, width: 100, height: 50 }))}</svg>
  ),
}));

import Dashboard from '@/pages/Dashboard';
import UsersSettings from '@/pages/settings/UsersSettings';
import { SalesView } from '@/components/dashboard/SalesView';
import { RoleRoute } from '@/components/RoleRoute';

const base = {
  loading: false, error: null, refreshing: false, updatedAt: 1,
  saldoTotal: 1, saldoInicialConfigurado: true, receitasMes: 1, despesasMes: 1, receitasProvisionadas: 0, despesasProvisionadas: 0,
  contasAtrasadas: 0, overdueBills: [], dueTodayBills: [],
  monthlyData: [{ label: 'Set/26', receitas: 5, despesas: 3, receitasProv: 0, despesasProv: 0 }],
  categoryData: [{ name: 'Insumos', value: 80 }, { name: 'Sem vínculo', value: 20 }], receitaCategoryData: [], semCategoria: 0, semUnidade: 0,
  margemContribuicao: 0, variacaoReceita: null, variacaoDespesa: null, unitRanking: [],
};

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
beforeEach(() => { db.roles = ['admin']; db.pending = false; dash.data = { ...base }; });
afterEach(cleanup);

const Where = () => <p data-testid="url">{useLocation().pathname + useLocation().search}</p>;
const dashboard = (url = '/') => render(
  <MemoryRouter initialEntries={[url]}><Routes>
    <Route path="/" element={<><Dashboard /><Where /></>} />
    <Route path="*" element={<Where />} />
  </Routes></MemoryRouter>,
);
const texto = (e: Element) => e.textContent!.replace(/\s/g, ' ');

describe('9: acesso negado', () => {
  it('tem título, é anunciado e oferece a volta', async () => {
    db.roles = ['gerente_unidade'];
    render(<MemoryRouter initialEntries={['/auditoria']}><RoleRoute><p>aberta</p></RoleRoute></MemoryRouter>);
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByRole('heading', { name: 'Acesso negado' })).toBeInTheDocument();
    expect(within(alerta).getByRole('link', { name: 'Voltar para o Dashboard' })).toHaveAttribute('href', '/');
  });
});

describe('14: nomes para leitor de tela', () => {
  it('voltar, editar, grupos de caixas e fechar', async () => {
    render(<UsersSettings onBack={() => {}} />);
    expect(screen.getByRole('button', { name: 'Voltar para Configurações' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Ana' }));
    expect(await screen.findByRole('group', { name: 'Perfis' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Unidades vinculadas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });
});

describe('15: abas do Dashboard', () => {
  it('têm painel e navegam por setas, Home e End', () => {
    dashboard();
    const selecionada = () => screen.getByRole('tab', { selected: true });
    const painel = screen.getByRole('tabpanel');
    expect(painel).toHaveAttribute('aria-labelledby', selecionada().id);
    expect(selecionada()).toHaveAttribute('aria-controls', painel.id);
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    for (const [key, nome] of [['ArrowRight', 'Executivo'], ['End', 'Vendas'], ['ArrowRight', 'Operacional'], ['ArrowLeft', 'Vendas'], ['Home', 'Operacional']]) {
      fireEvent.keyDown(selecionada(), { key });
      expect(selecionada()).toHaveTextContent(nome);
      expect(selecionada()).toHaveFocus();
    }
  });
});

describe('16: carregamentos anunciados', () => {
  it('Dashboard', () => {
    dash.data = { ...base, loading: true };
    dashboard();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });
  it('Usuários', () => {
    db.pending = true;
    render(<UsersSettings onBack={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando usuários');
  });
  it('Vendas', () => {
    db.pending = true;
    render(<MemoryRouter><SalesView from="2026-09-01" to="2026-09-30" periodLabel="setembro" units={[]} refreshKey={1} /></MemoryRouter>);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando vendas');
  });
  it('verificação de permissões', () => {
    db.pending = true;
    render(<MemoryRouter><RoleRoute><p>x</p></RoleRoute></MemoryRouter>);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  });
});

describe('17: gráficos têm tabela equivalente', () => {
  it('Receitas vs Despesas', () => {
    dashboard();
    const tabela = screen.getByRole('table', { name: 'Receitas vs Despesas por mês' });
    expect(within(tabela).getAllByRole('row').map(texto)).toEqual(['MêsReceitasDespesas', 'Set/26R$ 5,00R$ 3,00']);
  });
  it('Faturamento por dia', async () => {
    render(<MemoryRouter><SalesView from="2026-09-01" to="2026-09-30" periodLabel="setembro" units={[]} refreshKey={1} /></MemoryRouter>);
    const tabela = await screen.findByRole('table', { name: 'Faturamento por dia' });
    expect(within(tabela).getAllByRole('row').map(texto)).toEqual(['DiaFaturamentoPedidos', '01/09R$ 30,002']);
  });
});

describe('18: barra empilhada e treemap abrem os lançamentos', () => {
  const modo = (nome: string) => fireEvent.click(screen.getAllByRole('radio', { name: nome })[0]);

  it('barra empilhada: a legenda é um link com o valor', async () => {
    dashboard('/?regime=caixa');
    modo('Barra empilhada');
    const link = await screen.findByRole('link', { name: /Insumos/ });
    expect(texto(link)).toContain('R$ 80,00');
    expect(screen.queryByRole('link', { name: /Sem vínculo/ })).not.toBeInTheDocument();
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(screen.getByTestId('url').textContent).toContain('category_id=c1');
  });

  it('treemap: cada bloco com categoria é um link focável', async () => {
    dashboard('/?regime=caixa');
    modo('Treemap');
    const bloco = await screen.findByRole('link', { name: /Insumos: R\$\s80,00/ });
    expect(bloco).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('link', { name: /Sem vínculo/ })).not.toBeInTheDocument();
    fireEvent.keyDown(bloco, { key: 'Enter' });
    expect(screen.getByTestId('url').textContent).toContain('category_id=c1');
  });
});

describe('21: área de toque', () => {
  it('atualizar e tipos de gráfico têm área de clique ampliada', () => {
    dashboard();
    expect(screen.getByRole('button', { name: 'Atualizar números' }).className).toContain('after:-inset-y-3.5');
    expect(screen.getAllByRole('radio', { name: 'Treemap' })[0].className).toContain('after:-inset-y-2');
  });
});
