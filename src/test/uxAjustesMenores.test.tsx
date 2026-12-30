import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const dash = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock('@/integrations/supabase/client', () => {
  const api: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order']) api[m] = () => api;
  api.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
  return { supabase: { from: () => api } };
});
vi.mock('@/hooks/useDashboard', () => ({ useDashboard: () => ({ ...dash.data, reload: () => {} }) }));
vi.mock('@/components/dashboard/CashForecastCard', () => ({ CashForecastCard: () => null }));
vi.mock('@/components/dashboard/ReconciliationCard', () => ({ ReconciliationCard: () => null }));
vi.mock('@/components/ui/sidebar', () => ({ useSidebar: () => ({ openMobile: false, setOpenMobile: () => {} }) }));
vi.mock('@/contexts/WriteVisibilityContext', async (orig) => ({
  ...(await orig<typeof import('@/contexts/WriteVisibilityContext')>()),
  useReadOnlyProfile: () => false,
}));

import Dashboard from '@/pages/Dashboard';
import { BottomTabs } from '@/components/BottomTabs';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '@/components/ui/alert-dialog';

const bill = (i: number) => ({ id: `h${i}`, description: `Conta ${i}`, net_amount: 10, due_date: '2026-12-30', type: 'despesa' });
const base = {
  loading: false, error: null, refreshing: false, updatedAt: 1,
  saldoTotal: 1, saldoInicialConfigurado: true, receitasMes: 0, despesasMes: 0, receitasProvisionadas: 0, despesasProvisionadas: 0,
  contasAtrasadas: 0, overdueBills: [], dueTodayBills: [],
  monthlyData: [], categoryData: [], receitaCategoryData: [], semCategoria: 0, semUnidade: 0,
  margemContribuicao: 0, variacaoReceita: null, variacaoDespesa: null, unitRanking: [],
};

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
beforeEach(() => { dash.data = { ...base }; });
afterEach(cleanup);

const dashboard = (url = '/') => render(<MemoryRouter initialEntries={[url]}><Dashboard /></MemoryRouter>);

describe('22: textos vazios seguem o regime', () => {
  it('competência não fala em pago ou recebido', () => {
    dashboard();
    for (const t of ['Nenhuma transação no período', 'Nenhuma despesa neste período', 'Nenhuma receita neste período']) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });
  it('caixa continua falando em pago e recebido', () => {
    dashboard('/?regime=caixa');
    for (const t of ['Nenhuma transação paga no período', 'Nenhuma despesa paga neste período', 'Nenhuma receita recebida neste período']) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });
});

describe('23: Resultado por Unidade sem dados', () => {
  it('o cartão continua, explicando que não há resultado', () => {
    dashboard();
    expect(screen.getByText(/^Resultado por Unidade/)).toBeInTheDocument();
    expect(screen.getByText('Nenhum resultado por unidade neste período.')).toBeInTheDocument();
  });
  it('sem uma carga bem-sucedida não afirma nada', () => {
    dash.data = { ...base, updatedAt: null, error: 'sem conexão' };
    dashboard();
    expect(screen.queryByText(/Resultado por Unidade/)).not.toBeInTheDocument();
  });
});

describe('24: contas de hoje além das cinco', () => {
  it('informa quantas ficaram de fora', () => {
    dash.data = { ...base, dueTodayBills: [1, 2, 3, 4, 5, 6, 7].map(bill) };
    dashboard();
    expect(screen.getByText('+ 2 outras')).toBeInTheDocument();
  });
});

describe('25: tipo de gráfico de cada cartão', () => {
  it('mudar um não muda o outro', () => {
    dashboard();
    const marcado = (i: number) => screen.getAllByRole('radio', { name: 'Treemap' })[i].getAttribute('aria-checked');
    fireEvent.click(screen.getAllByRole('radio', { name: 'Treemap' })[0]);
    expect([marcado(0), marcado(1)]).toEqual(['true', 'false']);
  });
});

describe('26: celular', () => {
  it('a barra inferior marca a página atual', () => {
    render(<MemoryRouter initialEntries={['/contas']}><BottomTabs /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current');
  });

  it.each([
    ['dialog', <Dialog open key="d"><DialogContent aria-describedby={undefined}><DialogTitle>t</DialogTitle></DialogContent></Dialog>],
    ['alertdialog', <AlertDialog open key="a"><AlertDialogContent aria-describedby={undefined}><AlertDialogTitle>t</AlertDialogTitle></AlertDialogContent></AlertDialog>],
  ])('o %s tem margem lateral e cantos arredondados', (role, element) => {
    render(element);
    const classes = screen.getByRole(role).className.split(' ');
    expect(classes).toContain('w-[calc(100%-2rem)]');
    expect(classes).toContain('rounded-lg');
  });
});
