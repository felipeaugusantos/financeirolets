import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const db = vi.hoisted(() => ({
  fail: null as string | null,
  holdWrites: false,
  release: null as null | (() => void),
  roles: ['gerente_unidade'] as string[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const rows = (table: string): unknown[] => ({
    profiles: [{ id: 'u1', email: 'ana@exemplo.test', full_name: 'Ana' }],
    user_roles: db.roles.map((role) => ({ user_id: 'u1', role })),
    user_units: [],
    units: [{ id: 'a', name: 'Loja A', active: true }],
    store_item_reports: [{ unit_id: 'a', month: '2026-09-01', items: [{ name: 'Cookie', quantity: 1, total: 10 }], options: [] }],
    crm_products: [{ id: 'p', name: 'Outro', price: 10, cookies_per_package: 1 }],
  }[table] ?? []);
  const result = (table: string) => (db.fail === table
    ? { data: null, error: { message: 'sem conexão' } }
    : { data: rows(table), error: null });
  const query = (table: string) => {
    let write: null | (() => void) = null;
    const api: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'gte', 'lte', 'not', 'in', 'range']) api[m] = () => api;
    api.insert = (values: { role: string }[]) => { write = () => { db.roles.push(...values.map((v) => v.role)); }; return api; };
    api.delete = () => { write = () => { db.roles = []; }; return api; };
    api.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => {
      const run = () => { write?.(); return result(table); };
      const p = write && db.holdWrites
        ? new Promise<void>((r) => { db.release = r; }).then(run)
        : Promise.resolve().then(run);
      return p.then(ok, ko);
    };
    return api;
  };
  return {
    supabase: {
      from: query,
      rpc: async () => (db.fail === 'sales_dashboard'
        ? { data: null, error: { message: 'sem conexão' } }
        : { data: {}, error: null }),
    },
  };
});

import UsersSettings from '@/pages/settings/UsersSettings';
import { CashForecastCard } from '@/components/dashboard/CashForecastCard';
import { SalesView } from '@/components/dashboard/SalesView';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
beforeEach(() => { db.fail = null; db.holdWrites = false; db.release = null; db.roles = ['gerente_unidade']; });
afterEach(cleanup);

const editar = async () => {
  render(<UsersSettings onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /^Editar/ }));
  await screen.findByRole('checkbox', { name: 'Loja A' });
};
const marcar = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }));
const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

describe('gravação do usuário', () => {
  it('não deixa fechar o diálogo nem troca a lista por esqueleto enquanto grava', async () => {
    db.holdWrites = true;
    await editar();
    marcar('Financeiro');
    salvar();
    await waitFor(() => expect(db.release).not.toBeNull());
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    db.holdWrites = false;
    db.release!();
    // A recarga depois de gravar acontece com a lista na tela: o nome nunca some.
    expect(screen.getByText('ana@exemplo.test')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('ana@exemplo.test')).toBeInTheDocument();
  });

  it('a lista continua na tela durante a recarga', async () => {
    await editar();
    marcar('Financeiro');
    const vistos: boolean[] = [];
    const observer = new MutationObserver(() => vistos.push(!!screen.queryByText('ana@exemplo.test')));
    observer.observe(document.body, { childList: true, subtree: true });
    salvar();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    observer.disconnect();
    expect(vistos).not.toContain(false);
  });

  it('pede confirmação antes de remover todos os perfis', async () => {
    await editar();
    marcar('Gerente de Unidade');
    salvar();
    const confirmacao = await screen.findByRole('alertdialog');
    expect(confirmacao).toHaveTextContent('Remover todos os perfis de Ana?');
    expect(db.roles).toEqual(['gerente_unidade']);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(db.roles).toEqual(['gerente_unidade']);

    salvar();
    fireEvent.click(await screen.findByRole('button', { name: 'Remover perfis' }));
    await waitFor(() => expect(db.roles).toEqual([]));
  });

  it('quem já não tinha perfil salva sem confirmação', async () => {
    db.roles = [];
    await editar();
    salvar();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

const vendas = () => render(
  <MemoryRouter><SalesView from="2026-09-01" to="2026-09-30" periodLabel="setembro" units={[]} refreshKey={1} /></MemoryRouter>,
);

describe('erro com "Tentar novamente"', () => {
  it('na previsão de caixa', async () => {
    db.fail = 'transactions';
    render(<MemoryRouter><CashForecastCard /></MemoryRouter>);
    const botao = await screen.findByRole('button', { name: 'Tentar novamente' });
    db.fail = null;
    fireEvent.click(botao);
    expect(await screen.findByRole('button', { name: /Vencidos/ })).toBeInTheDocument();
    expect(screen.queryByText(/Não foi possível/)).not.toBeInTheDocument();
  });

  it('em Vendas', async () => {
    db.fail = 'sales_dashboard';
    vendas();
    const botao = await screen.findByRole('button', { name: 'Tentar novamente' });
    db.fail = null;
    fireEvent.click(botao);
    expect(await screen.findByText('Margem bruta estimada')).toBeInTheDocument();
  });
});

describe('custos que não carregam', () => {
  it.each(['crm_products', 'factory_recipes', 'factory_ingredients', 'factory_preparation_items'])(
    'falha em %s não culpa o nome dos produtos', async (table) => {
      db.fail = table;
      vendas();
      expect(await screen.findByText('Os custos dos produtos não carregaram')).toBeInTheDocument();
      expect(screen.queryByText(/mesmo nome/)).not.toBeInTheDocument();
      db.fail = null;
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
      expect(await screen.findByText(/Nenhum item vendido tem o mesmo nome/)).toBeInTheDocument();
    },
  );
});
