import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({ data: {} as Record<string, unknown>, reload: vi.fn() }));
vi.mock('@/hooks/useDashboard', () => ({ useDashboard: () => ({ ...h.data, reload: h.reload }) }));
vi.mock('@/hooks/useSupabaseCrud', () => ({ useSupabaseCrud: () => ({ data: [] }) }));
// jsdom não mede tamanho: o gráfico não é o foco destes testes.
vi.mock('recharts', async (orig) => {
  const real = await orig<typeof import('recharts')>();
  return { ...real, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

// A aba Executivo tem leituras próprias (DRE, tesouraria, conciliação): aqui só importa quando ela aparece.
vi.mock('@/components/dashboard/ExecutiveView', () => ({
  ExecutiveView: (p: { from: string; unitId?: string }) => <div data-testid="visao-executiva">executivo {p.from} {p.unitId ?? 'todas'}</div>,
}));

import Dashboard from '@/pages/Dashboard';

const base = {
  loading: false, error: null, refreshing: false, updatedAt: new Date('2026-09-15T14:35:00').getTime(),
  saldoTotal: 5600, saldoInicialConfigurado: true, movimentacaoCalculada: 600, saldoInicialTotal: 5000,
  receitasMes: 1000, despesasMes: 400, receitasProvisionadas: 0, despesasProvisionadas: 0,
  contasAtrasadas: 2, vencendoHoje: 0, overdueBills: [], dueTodayBills: [],
  monthlyData: [{ label: 'Set/26', receitas: 1000, despesas: 400, receitasProv: 0, despesasProv: 0 }],
  categoryData: [], receitaCategoryData: [], semCategoria: 0, semCategoriaReceita: 0, semCategoriaDespesa: 0, semUnidade: 0,
  margemContribuicao: 600, variacaoReceita: 12.5, variacaoDespesa: 12.5, unitRanking: [],
};

let root: Root | null = null;
const text = () => document.body.textContent ?? '';
const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div>; };

async function mount(url: string) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
  });
}
const card = (title: RegExp) =>
  Array.from(document.querySelectorAll('[class*="rounded-2xl"]')).find(el => title.test(el.textContent ?? '') && el.querySelector('.font-heading')) as HTMLElement;

beforeAll(() => {
  const original = console.error;
  console.error = (...args: unknown[]) => {
    if (String(args[0]).includes('not wrapped in act')) return;
    original(...args);
  };
});
beforeEach(() => { root?.unmount(); root = null; document.body.innerHTML = ''; h.data = { ...base }; h.reload.mockClear(); });

describe('Dashboard (tela)', () => {
  it('"Margem" virou "Resultado", com a margem em % da receita', async () => {
    await mount('/');
    expect(text()).toContain('Resultado');
    expect(text()).not.toContain('Margem');
    expect(text()).toContain('60.0% da receita');
  });

  it('variação com cor: receita acima é boa, despesa acima é ruim', async () => {
    await mount('/');
    const rec = card(/Receitas do mês/)!.querySelector('span[class*="text-"]')!;
    const desp = card(/Despesas do mês/)!.querySelector('span[class*="text-"]')!;
    expect(rec.className).toContain('text-success');
    expect(desp.className).toContain('text-destructive');
  });

  it('cartão de receitas abre os lançamentos do mesmo período, tipo e regime', async () => {
    await mount('/?regime=caixa');
    await act(async () => { (card(/Receitas do mês/)!).click(); });
    const where = document.querySelector('[data-testid="where"]')!.textContent!;
    expect(where).toMatch(/^\/lancamentos\?/);
    expect(where).toContain('type=receita');
    expect(where).toContain('regime=caixa');
    expect(where).toMatch(/dateFrom=\d{4}-\d{2}-01/);
  });

  it('com filtro de unidade na URL o cartão não vira link (a lista não divide rateios)', async () => {
    await mount('/?unidade=11111111-2222-3333-4444-555555555555');
    expect(card(/Receitas do mês/)!.getAttribute('role')).toBeNull();
  });

  it('mostra quando foi atualizado e o botão Atualizar recarrega', async () => {
    await mount('/');
    expect(text()).toContain('atualizado às 14:35');
    const btn = Array.from(document.querySelectorAll('button')).find(b => /Atualizar/.test(b.textContent ?? ''))!;
    await act(async () => { btn.click(); });
    expect(h.reload).toHaveBeenCalledTimes(1);
  });

  it('padrão é competência e o cartão não vira link', async () => {
    await mount('/');
    expect(card(/Receitas do mês/)!.getAttribute('role')).toBeNull();
  });

  it('período na URL é aplicado ao título dos gráficos', async () => {
    await mount('/?periodo=last_3_months');
    expect(text()).toContain('Últimos 3 meses');
  });

  it('abre na aba Operacional; a aba Executivo troca o conteúdo e mantém os filtros', async () => {
    const unit = '11111111-2222-3333-4444-555555555555';
    await mount(`/?unidade=${unit}`);
    expect(document.querySelector('[data-testid="visao-executiva"]')).toBeNull();
    expect(text()).toContain('Receitas do mês');
    const tab = Array.from(document.querySelectorAll('[role="tab"]')).find(b => b.textContent === 'Executivo') as HTMLElement;
    await act(async () => { tab.click(); });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('[data-testid="visao-executiva"]')!.textContent).toContain(unit);
    expect(text()).not.toContain('Receitas do mês');
  });

  it('link com ?visao=executivo abre direto na aba Executivo e Limpar filtros não sai dela', async () => {
    await mount('/?visao=executivo&periodo=last_3_months');
    expect(document.querySelector('[data-testid="visao-executiva"]')).not.toBeNull();
    const clear = Array.from(document.querySelectorAll('button')).find(b => /Limpar filtros/.test(b.textContent ?? ''))!;
    await act(async () => { clear.click(); });
    expect(document.querySelector('[data-testid="visao-executiva"]')).not.toBeNull();
  });
});

describe('Dashboard sem números carregados', () => {
  // O que o useDashboard entrega quando a primeira carga não chega: zeros e updatedAt nulo.
  const semDados = {
    ...base, updatedAt: null, saldoTotal: 0, saldoInicialConfigurado: false, receitasMes: 0, despesasMes: 0,
    margemContribuicao: 0, contasAtrasadas: 0, monthlyData: [], variacaoReceita: null, variacaoDespesa: null,
  };
  const numeros = () => {
    expect(text()).not.toContain('0,00');
    expect(text()).not.toContain('Nenhuma pendência urgente');
    expect(text()).not.toContain('Contas em Atraso');
    expect(text()).not.toContain('Nenhuma despesa paga');
  };

  it('quando a carga falha mostra o erro e Tentar novamente, sem valores zerados', async () => {
    h.data = { ...semDados, error: 'sem conexão' };
    await mount('/');
    numeros();
    const alerta = document.querySelector('[role="alert"]')!;
    expect(alerta.textContent).toContain('sem conexão');
    expect(alerta.textContent).not.toContain('Os valores abaixo');
    const retry = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Tentar novamente')!;
    await act(async () => { retry.click(); });
    expect(h.reload).toHaveBeenCalledTimes(1);
  });

  it('durante a nova tentativa continua sem valores zerados', async () => {
    h.data = { ...semDados, refreshing: true };
    await mount('/');
    numeros();
  });

  it('a aba Executivo, que usa esses números, também não é mostrada', async () => {
    h.data = { ...semDados, error: 'sem conexão' };
    await mount('/?visao=executivo');
    expect(document.querySelector('[data-testid="visao-executiva"]')).toBeNull();
  });

  it('se só uma atualização falha, mantém os números anteriores com o aviso', async () => {
    h.data = { ...base, error: 'sem conexão' };
    await mount('/');
    expect(text()).toContain('5.600,00');
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('Os valores abaixo podem estar');
  });
});
