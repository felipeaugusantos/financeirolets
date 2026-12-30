import { readFileSync } from 'node:fs';
import { cloneElement, type ReactElement } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
vi.mock('@/integrations/supabase/client', () => {
  const api: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order']) api[m] = () => api;
  api.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
  return { supabase: { from: () => api } };
});
vi.mock('@/hooks/useDashboard', () => ({
  useDashboard: () => ({
    loading: false, error: null, refreshing: false, updatedAt: 1, reload: () => {},
    saldoTotal: 1, saldoInicialConfigurado: true, receitasMes: 0, despesasMes: 0, receitasProvisionadas: 0, despesasProvisionadas: 0,
    contasAtrasadas: 0, overdueBills: [], dueTodayBills: [], monthlyData: [], receitaCategoryData: [], semCategoria: 0, semUnidade: 0,
    categoryData: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name, i) => ({ name, value: 100 - i })),
    margemContribuicao: 0, variacaoReceita: null, variacaoDespesa: null, unitRanking: [],
  }),
}));
vi.mock('@/components/dashboard/CashForecastCard', () => ({ CashForecastCard: () => null }));
vi.mock('@/components/dashboard/ReconciliationCard', () => ({ ReconciliationCard: () => null }));
vi.mock('recharts', async (orig) => ({
  ...(await orig<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Treemap: ({ data, content }: { data: object[]; content: ReactElement }) => (
    <svg>{data.map((d, i) => cloneElement(content, { ...d, key: i, depth: 1, x: 0, y: 0, width: 100, height: 50 }))}</svg>
  ),
}));

import Dashboard from '@/pages/Dashboard';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
afterEach(cleanup);

type Rgb = number[];
const hsl = (h: number, s: number, l: number): Rgb => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
};
const color = (c: string): Rgb => {
  if (c.startsWith('#')) {
    const hex = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1);
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  }
  const [h, s, l] = c.match(/\d+/g)!.map(Number);
  return hsl(h, s, l);
};
const luminance = (c: Rgb) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const css = readFileSync('src/index.css', 'utf8');
const theme = (selector: string) => {
  const block = css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
  return (token: string) => {
    const found = block.match(new RegExp(`--${token}:\\s*(\\d+) (\\d+)% (\\d+)%`));
    if (!found) throw new Error(`--${token} não definido em ${selector}`);
    return hsl(Number(found[1]), Number(found[2]), Number(found[3]));
  };
};

describe('8: texto amarelo e links', () => {
  it.each([':root', '.pink'])('passam de 4,5:1 em %s, inclusive sobre os fundos de aviso', (selector) => {
    const t = theme(selector);
    const tint = (base: Rgb, a: number) => t('warning').map((v, i) => v * a + base[i] * (1 - a));
    const fundos = [t('card'), t('background'), tint(t('background'), 0.1), tint(t('card'), 0.05)];
    for (const token of ['warning-text', 'primary-text']) {
      for (const fundo of fundos) expect(contrast(t(token), fundo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('o Dashboard usa as cores de texto, sem transparência nos percentuais', () => {
    for (const file of ['pages/Dashboard', 'components/dashboard/ExecutiveView', 'components/dashboard/SalesView', 'components/dashboard/ReconciliationCard']) {
      const source = readFileSync(`src/${file}.tsx`, 'utf8');
      // Ícones podem continuar na cor da marca; texto não.
      const semIcones = source.replace(/<[A-Z]\w+ className="h-[\d.]+ w-[\d.]+[^"]*"/g, '');
      expect(semIcones, file).not.toMatch(/text-(warning|primary)(?![-\w])/);
      expect(source, file).not.toMatch(/<span className="opacity-60"/);
    }
  });
});

describe('8: texto do treemap', () => {
  it('cada bloco passa de 4,5:1', () => {
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    fireEvent.click(screen.getAllByRole('radio', { name: 'Treemap' })[0]);
    const blocos = names.map((n) => screen.getByLabelText(new RegExp(`^${n}: `)));
    for (const bloco of blocos) {
      const fundo = color(bloco.querySelector('rect')!.getAttribute('fill')!);
      for (const texto of bloco.querySelectorAll('text')) {
        expect(texto).not.toHaveAttribute('opacity');
        // Sem isto o texto herda o contorno claro do treemap e o rótulo escuro fica vazado.
        expect(texto).toHaveAttribute('stroke', 'none');
        expect(contrast(color(texto.getAttribute('fill')!), fundo)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
