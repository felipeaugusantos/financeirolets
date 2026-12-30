import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import UsersSettings from '@/pages/settings/UsersSettings';

type Row = Record<string, string>;

// Banco em memória com a mesma regra da RLS: só quem é admin no momento do comando
// escreve em user_roles / user_units (inclusão recusada com erro; exclusão não apaga nada).
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, string>[]>,
  failInsert: null as string | null,
  failSelect: null as string | null,
}));

vi.mock('@/integrations/supabase/client', () => {
  const isAdmin = () => db.tables.user_roles.some((r) => r.user_id === 'me' && r.role === 'admin');
  const builder = (table: string, run: (match: (r: Row) => boolean) => unknown) => {
    const filters: ((r: Row) => boolean)[] = [];
    const api = {
      eq(col: string, v: string) { filters.push((r) => r[col] === v); return api; },
      in(col: string, v: string[]) { filters.push((r) => v.includes(r[col])); return api; },
      order() { return api; },
      then(ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) {
        return Promise.resolve(run((r) => filters.every((f) => f(r)))).then(ok, ko);
      },
    };
    return api;
  };
  return {
    supabase: {
      from: (table: string) => ({
        select: () => builder(table, (match) => (db.failSelect === table
          ? { data: null, error: { message: 'sem conexão' } }
          : { data: db.tables[table].filter(match), error: null })),
        delete: () => builder(table, (match) => {
          if (isAdmin()) db.tables[table] = db.tables[table].filter((r) => !match(r));
          return { error: null };
        }),
        insert: (rows: Row[]) => builder(table, () => {
          if (db.failInsert === table) return { error: { message: 'falha de rede' } };
          if (!isAdmin()) return { error: { message: 'violates row-level security policy' } };
          db.tables[table].push(...rows);
          return { error: null };
        }),
      }),
    },
  };
});

const roles = () => db.tables.user_roles.map((r) => r.role).sort();
const units = () => db.tables.user_units.map((r) => r.unit_id).sort();

async function openMyself() {
  render(<UsersSettings onBack={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /^Editar/ }));
  await screen.findByRole('checkbox', { name: 'Loja B' });
}
const toggle = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }));
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

beforeAll(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(() => {
  db.failInsert = null;
  db.failSelect = null;
  db.tables = {
    profiles: [{ id: 'me', email: 'admin@exemplo.test', full_name: 'Admin' }],
    user_roles: [{ user_id: 'me', role: 'admin' }],
    user_units: [{ user_id: 'me', unit_id: 'a' }],
    units: [{ id: 'a', name: 'Loja A', active: 'true' }, { id: 'b', name: 'Loja B', active: 'true' }],
  };
});
afterEach(cleanup);

describe('Usuários: salvar perfis e unidades', () => {
  it('admin que salva o próprio usuário sem mudar nada continua com o perfil e a unidade', async () => {
    await openMyself();
    save();
    await closed();
    expect(roles()).toEqual(['admin']);
    expect(units()).toEqual(['a']);
  });

  it('admin que troca o próprio perfil de admin fica com o novo perfil e as novas unidades', async () => {
    await openMyself();
    toggle('Administrador');
    toggle('Financeiro');
    toggle('Loja A');
    toggle('Loja B');
    save();
    await closed();
    expect(roles()).toEqual(['financeiro']);
    expect(units()).toEqual(['b']);
  });

  it.each([
    ['user_roles', 'Financeiro'],
    ['user_units', 'Loja B'],
  ])('falha ao incluir em %s não apaga nada e mantém o diálogo aberto', async (table, box) => {
    db.failInsert = table;
    await openMyself();
    // troca o que já existe por outro: o antigo só pode sair se o novo entrar
    toggle(table === 'user_roles' ? 'Administrador' : 'Loja A');
    toggle(box);
    save();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    expect(roles()).toEqual(['admin']);
    expect(units()).toEqual(['a']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: box })).toBeChecked();
  });
});

describe('Usuários: falha ao listar', () => {
  it.each(['profiles', 'user_roles', 'user_units'])(
    'erro em %s mostra o motivo e Tentar novamente, sem dizer que não há usuários',
    async (table) => {
      db.failSelect = table;
      render(<UsersSettings onBack={() => {}} />);
      const alerta = await screen.findByRole('alert');
      expect(alerta).toHaveTextContent('Não foi possível carregar os usuários');
      expect(alerta).toHaveTextContent('sem conexão');
      expect(screen.queryByText('Nenhum usuário encontrado.')).not.toBeInTheDocument();

      db.failSelect = null;
      fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
      expect(await screen.findByText('admin@exemplo.test')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('sem erro e sem cadastro continua dizendo que não há usuários', async () => {
    db.tables.profiles = [];
    render(<UsersSettings onBack={() => {}} />);
    expect(await screen.findByText('Nenhum usuário encontrado.')).toBeInTheDocument();
  });
});
