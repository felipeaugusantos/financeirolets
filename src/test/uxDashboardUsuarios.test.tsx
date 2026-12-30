import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const db = vi.hoisted(() => ({ fail: null as string | null, pending: null as string | null, authFail: false }));
const dash = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock('@/integrations/supabase/client', () => {
  const tables: Record<string, unknown[]> = {
    profiles: [{ id: 'me', email: 'admin@exemplo.test', full_name: 'Admin' }],
    user_roles: [{ user_id: 'me', role: 'admin' }],
    user_units: [],
    units: [{ id: 'a', name: 'Loja A', active: true }],
  };
  const query = (table: string) => {
    const api = {
      eq: () => api, order: () => api,
      then(ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) {
        if (db.pending === table) return new Promise<never>(() => {}).then(ok, ko);
        return Promise.resolve(db.fail === table
          ? { data: null, error: { message: 'sem conexão' } }
          : { data: tables[table] ?? [], error: null }).then(ok, ko);
      },
    };
    return api;
  };
  return {
    supabase: {
      auth: { getUser: async () => (db.authFail
        ? { data: { user: null }, error: { message: 'sem conexão' } }
        : { data: { user: { id: 'me' } }, error: null }) },
      from: (table: string) => ({ select: () => query(table) }),
    },
  };
});
vi.mock('@/hooks/useDashboard', () => ({ useDashboard: () => ({ ...dash.data, reload: () => {} }) }));
vi.mock('@/components/dashboard/CashForecastCard', () => ({ CashForecastCard: () => null }));
vi.mock('@/components/dashboard/ReconciliationCard', () => ({ ReconciliationCard: () => null }));
// O tooltip do gráfico só aparece com o mouse sobre barras medidas: aqui é chamado direto.
vi.mock('recharts', async (orig) => ({
  ...(await orig<typeof import('recharts')>()),
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: () => null, XAxis: () => null, YAxis: () => null, CartesianGrid: () => null,
}));
vi.mock('@/components/ui/chart', () => ({
  ChartContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ChartTooltip: ({ content }: { content: React.ReactNode }) => <div data-testid="tooltip">{content}</div>,
  ChartTooltipContent: ({ formatter }: { formatter: (v: number, n: string) => React.ReactNode }) => (
    <>{['receitas', 'despesas', 'receitasProv', 'despesasProv'].map((n, i) => <div key={n}>{formatter(i + 1, n)}</div>)}</>
  ),
}));

import Dashboard from '@/pages/Dashboard';
import SettingsPage from '@/pages/SettingsPage';
import UsersSettings from '@/pages/settings/UsersSettings';
import { RoleRoute } from '@/components/RoleRoute';

const bill = (id: string) => ({ id, description: `Conta ${id}`, net_amount: 10, due_date: '2026-09-01', type: 'despesa' });
const base = {
  loading: false, error: null, refreshing: false, updatedAt: 1,
  saldoTotal: 1, saldoInicialConfigurado: true, receitasMes: 1, despesasMes: 1, receitasProvisionadas: 0, despesasProvisionadas: 0,
  contasAtrasadas: 1, overdueBills: [bill('v')], dueTodayBills: [bill('h')],
  monthlyData: [{ label: 'Set/26', receitas: 1, despesas: 1, receitasProv: 0, despesasProv: 0 }],
  categoryData: [], receitaCategoryData: [], semCategoria: 0, semUnidade: 0,
  margemContribuicao: 0, variacaoReceita: null, variacaoDespesa: null, unitRanking: [],
};

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
beforeEach(() => { db.fail = null; db.pending = null; db.authFail = false; dash.data = { ...base }; });
afterEach(cleanup);

const dashboard = () => render(
  <MemoryRouter><Routes>
    <Route path="/" element={<Dashboard />} />
    <Route path="/contas" element={<p>tela de contas</p>} />
  </Routes></MemoryRouter>,
);

describe('cartões acessíveis pelo teclado', () => {
  it.each(['1 conta vencida', '1 conta vencendo hoje'])('"%s" abre as contas com Enter', (title) => {
    dashboard();
    const card = screen.getByRole('link', { name: new RegExp(title) });
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(screen.getByText('tela de contas')).toBeInTheDocument();
  });

  it.each(['Enter', ' '])('o cartão de Usuários abre com a tecla "%s"', async (key) => {
    render(<SettingsPage />);
    const card = await screen.findByRole('button', { name: /Usuários e Permissões/ });
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key });
    expect(await screen.findByText('admin@exemplo.test')).toBeInTheDocument();
  });
});

describe('tooltip de Receitas vs Despesas', () => {
  it('diz a qual série cada valor pertence', () => {
    dashboard();
    const linhas = Array.from(screen.getByTestId('tooltip').children).map((e) => e.textContent!.replace(/\s/g, ' '));
    expect(linhas).toEqual([
      'ReceitasR$ 1,00', 'DespesasR$ 2,00', 'Receitas provisionadasR$ 3,00', 'Despesas provisionadasR$ 4,00',
    ]);
  });
});

describe('falha ao ler o próprio perfil', () => {
  const restrita = () => render(
    <MemoryRouter initialEntries={['/auditoria']}><RoleRoute><p>auditoria aberta</p></RoleRoute></MemoryRouter>,
  );

  it.each([['a leitura dos perfis', 'roles'], ['a leitura do usuário', 'auth']])(
    'quando falha %s, a área restrita mostra o erro em vez de "sem permissão"', async (_, what) => {
      if (what === 'auth') db.authFail = true; else db.fail = 'user_roles';
      restrita();
      const alerta = await screen.findByRole('alert');
      expect(alerta).toHaveTextContent('Não foi possível verificar suas permissões');
      expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
      expect(screen.queryByText(/não tem permissão/)).not.toBeInTheDocument();
      expect(screen.queryByText('auditoria aberta')).not.toBeInTheDocument();
    },
  );

  it('Configurações avisa por que os itens de administrador não aparecem', async () => {
    db.fail = 'user_roles';
    render(<SettingsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível verificar suas permissões');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('unidades no diálogo de usuário', () => {
  const abrir = async () => {
    render(<UsersSettings onBack={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Editar/ }));
    return screen.findByRole('dialog');
  };

  it('enquanto carrega não diz que não há unidades', async () => {
    db.pending = 'units';
    const dialog = await abrir();
    expect(dialog).toHaveTextContent('Carregando unidades');
    expect(dialog).not.toHaveTextContent('Nenhuma unidade cadastrada');
  });

  it('com erro mostra a falha e Tentar novamente recarrega', async () => {
    db.fail = 'units';
    const dialog = await abrir();
    await waitFor(() => expect(dialog).toHaveTextContent('Não foi possível carregar as unidades'));
    expect(dialog).not.toHaveTextContent('Nenhuma unidade cadastrada');
    db.fail = null;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('checkbox', { name: 'Loja A' })).toBeInTheDocument();
  });
});
