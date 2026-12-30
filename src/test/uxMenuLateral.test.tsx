import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const db = vi.hoisted(() => ({ fail: false, roles: ['admin'] as string[] }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'me' } }, error: null }) },
    from: () => ({
      select: () => ({
        eq: async () => (db.fail
          ? { data: null, error: { message: 'sem conexão' } }
          : { data: db.roles.map((role) => ({ role })), error: null }),
      }),
    }),
  },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', email: 'a@exemplo.test' }, signOut: () => {} }) }));
vi.mock('@/contexts/WriteVisibilityContext', () => ({ useReadOnlyProfile: () => true }));
vi.mock('@/components/HelpdeskDialog', () => ({ HelpdeskDialog: () => null }));
vi.mock('@/hooks/useMenuFavorites', () => ({ useMenuFavorites: () => ({ favorites: [], toggle: () => {}, isFavorite: () => false }) }));

import { AppSidebar } from '@/components/AppSidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never;
});
beforeEach(() => { db.fail = false; db.roles = ['admin']; });
afterEach(cleanup);

const menu = (open = true) => render(
  <MemoryRouter><SidebarProvider defaultOpen={open}><AppSidebar /></SidebarProvider></MemoryRouter>,
);
const AVISO = 'Não foi possível verificar suas permissões';

describe('menu lateral quando a leitura do perfil falha', () => {
  it('explica que itens podem faltar e oferece tentar de novo', async () => {
    db.fail = true;
    menu();
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(AVISO);
    expect(alerta).toHaveTextContent('Alguns itens e botões podem não aparecer');
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });

  it('com o menu recolhido, o aviso vira um botão com nome', async () => {
    db.fail = true;
    menu(false);
    expect(await screen.findByRole('button', { name: `${AVISO}. Tentar novamente` })).toBeInTheDocument();
  });

  it('sem falha não mostra aviso', async () => {
    menu();
    await waitFor(() => expect(screen.getByText('Auditoria')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
