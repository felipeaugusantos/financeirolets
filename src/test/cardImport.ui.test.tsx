import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import * as XLSX from 'xlsx';

// Sem @testing-library/dom (peer não instalado): helpers mínimos sobre o React + jsdom.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

const bodyText = () => document.body.textContent ?? '';
const has = (re: RegExp | string) => (typeof re === 'string' ? bodyText().includes(re) : re.test(bodyText()));

async function waitFor(check: () => void, timeoutMs = 3000) {
  const start = Date.now();
  for (;;) {
    try { check(); return; } catch (e) {
      if (Date.now() - start > timeoutMs) throw e;
      await act(async () => { await new Promise(r => setTimeout(r, 15)); });
    }
  }
}

async function mount(ui: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(ui); });
  return host;
}

async function chooseFile(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
}

async function clickButton(name: RegExp | string) {
  const btn = Array.from(document.querySelectorAll('button')).find(b =>
    typeof name === 'string' ? b.textContent?.trim() === name : name.test(b.textContent ?? ''));
  if (!btn) throw new Error(`botão não encontrado: ${String(name)}`);
  await act(async () => { btn.click(); });
}

// --- Supabase falso: devolve cadastros fixos e registra o que o app tenta gravar ---------------------
const upserts: { rows: Record<string, unknown>[]; options: unknown }[] = [];
const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];
const rpcMock = vi.hoisted(() => vi.fn());
/** Regras de conciliação e histórico de cartão que cada teste pode simular. */
const fake = vi.hoisted(() => ({ rules: [] as unknown[], history: [] as unknown[] }));

vi.mock('@/integrations/supabase/client', () => {
  const lists: Record<string, unknown[]> = {
    accounts: [{ id: 'acc1', name: 'Bradesco Café' }],
    units: [{ id: 'u-fab', name: 'Fábrica' }, { id: 'u-bou', name: "Let's Boulevard" }],
    business_fronts: [],
    categories: [
      { id: 'c-mp', name: 'Matéria-Prima', type: 'despesa' },
      { id: 'c-rec', name: 'Matéria-Prima', type: 'receita' },
    ],
  };
  const chain = (data: unknown[]) => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'not', 'order', 'limit', 'range']) q[m] = () => q;
    q.then = (resolve: (v: unknown) => void) => resolve({ data, error: null });
    return q;
  };
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'card_statement_entries') {
          return {
            ...chain(fake.history),
            upsert: (rows: Record<string, unknown>[], options: unknown) => {
              upserts.push({ rows, options });
              return { select: () => Promise.resolve({ data: rows.map((r, i) => ({ id: `n${i}`, row_hash: r.row_hash })), error: null }) };
            },
          };
        }
        if (table === 'ofx_import_rules') return chain(fake.rules);
        return chain(lists[table] ?? []);
      },
      rpc: rpcMock,
    },
  };
});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));

import CardReconciliation from '@/pages/CardReconciliation';
import { Toaster } from '@/components/ui/toaster';

const Page = () => <><CardReconciliation /><Toaster /></>;

/** Planilha no layout do cliente: títulos, 2 cartões lado a lado, categoria/unidade sem cabeçalho, linha repetida. */
function workbookFile(): File {
  const aoa = [
    ['CARTÃO VISA INFINITY - VENC. 09/09', '', '', '', '', '', 'CARTÃO MASTERCARD BLACK - VENC. 09/09', '', '', '', ''],
    ['TITULAR', '', '', '', '', '', 'TITULAR', '', '', '', ''],
    ['DATA', 'LANÇAMENTO', 'VALOR', '', '', '', 'DATA', 'LANÇAMENTO', 'VALOR', '', ''],
    ['04/03/2026', 'Loja Santo A', 60.84, 'Materia Prima', 'Fabrica', '', '04/03/2026', 'Loja Santo A', 60.84, 'Materia Prima', 'Boulevard'],
    ['05/03/2026', 'Pedágio', 9.12, 'Materia Prima', 'Fabrica', '', '05/03/2026', 'Estorno loja', -20, '', ''],
    ['05/03/2026', 'Pedágio', 9.12, 'Materia Prima', 'Fabrica', '', '', '', '', '', ''],
    ['', 'TOTAL', 79.08, '', '', '', '', '', '', '', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Planilha1');
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const file = new File([bytes], 'fatura.xlsx');
  // o jsdom não implementa Blob.arrayBuffer
  Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.resolve(bytes) });
  return file;
}

// O Radix atualiza estado fora do act em animações; é ruído, não falha.
beforeAll(() => {
  const original = console.error;
  console.error = (...args: unknown[]) => {
    if (String(args[0]).includes('not wrapped in act')) return;
    original(...args);
  };
});

beforeEach(() => {
  upserts.length = 0;
  fake.rules = [];
  fake.history = [];
  rpcCalls.length = 0;
  rpcMock.mockReset();
  rpcMock.mockImplementation((fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    return Promise.resolve({ data: 'tx', error: null });
  });
  root?.unmount();
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = '';
});

describe('importação da planilha de cartão (tela)', () => {
  it('mostra o pré-lançamento, só grava ao lançar, mantém linhas repetidas, preenche unidade/categoria e lança só as prontas', async () => {
    const container = await mount(<Page />);
    await waitFor(() => expect(has('Importar planilha')).toBe(true));

    await chooseFile(container, workbookFile());

    // conferência antes de gravar
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(true));
    expect(upserts).toHaveLength(0);
    expect(has(/CARTÃO VISA INFINITY/)).toBe(true);
    expect(has(/CARTÃO MASTERCARD BLACK/)).toBe(true);
    expect(has(/A soma confere com o total da planilha/)).toBe(true);

    // a linha sem unidade/categoria aparece como incompleta; as outras 4 estão prontas
    await waitFor(() => expect(has('Falta unidade/categoria')).toBe(true));
    expect(rpcCalls).toHaveLength(0);

    await waitFor(() => expect(has('Verificando linhas')).toBe(false));
    await clickButton(/Lançar 4 valor/);
    await waitFor(() => expect(upserts).toHaveLength(1));

    const rows = upserts[0].rows;
    expect(rows).toHaveLength(5);
    expect(upserts[0].options).toMatchObject({ onConflict: 'row_hash', ignoreDuplicates: true });
    // compras viram despesa (negativo); estorno vira receita (positivo)
    expect(rows.map(r => r.amount)).toEqual([-60.84, -9.12, -9.12, -60.84, 20]);
    // as duas compras idênticas do mesmo dia ficam (hashes diferentes)
    expect(new Set(rows.map(r => r.row_hash)).size).toBe(5);
    // cartão por bloco; categoria/unidade preenchidas só quando o nome bate (despesa → categoria de despesa)
    expect(rows[0]).toMatchObject({ card_last4: 'VISA INFINITY', unit_id: 'u-fab', category_id: 'c-mp', account_id: 'acc1', status: 'pendente' });
    expect(rows[3]).toMatchObject({ card_last4: 'MASTERCARD BLACK', unit_id: 'u-bou', category_id: 'c-mp' });
    expect(rows[4]).toMatchObject({ unit_id: null, category_id: null });
    // só as 4 linhas completas viram lançamento (RPC atômica); a 5ª fica pendente
    await waitFor(() => expect(rpcCalls).toHaveLength(4));
    expect(rpcCalls.map(c => c.fn)).toEqual(Array(4).fill('create_transaction_from_card_entry'));
    expect(rpcCalls.map(c => c.args.p_entry_id)).toEqual(['n0', 'n1', 'n2', 'n3']);
    await waitFor(() => expect(has('4 lançamento(s) criado(s)')).toBe(true));
    // a conferência fecha depois de gravar
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(false));
  });

  it('"Salvar como pendentes" grava tudo sem criar lançamento', async () => {
    const container = await mount(<Page />);
    await waitFor(() => expect(has('Importar planilha')).toBe(true));
    await chooseFile(container, workbookFile());
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(true));
    await waitFor(() => expect(has('Verificando linhas')).toBe(false));
    await clickButton('Salvar como pendentes');
    await waitFor(() => expect(upserts).toHaveLength(1));
    expect(upserts[0].rows).toHaveLength(5);
    await waitFor(() => expect(has('5 linha(s) salva(s) como pendentes')).toBe(true));
    expect(rpcCalls).toHaveLength(0);
  });

  it('sem categoria na planilha, preenche pelas regras de conciliação e pelo histórico de compras', async () => {
    // "Estorno loja" (receita) não tem categoria/unidade na planilha: a regra resolve.
    fake.rules = [{
      id: 'r1', pattern: 'estorno', match_type: 'contains', applies_to: 'ambos', category_id: 'c-rec',
      unit_id: 'u-bou', front_id: null, partner_id: null, priority: 10, active: true,
    }];
    const container = await mount(<Page />);
    await waitFor(() => expect(has('Importar planilha')).toBe(true));
    await chooseFile(container, workbookFile());
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(true));
    await waitFor(() => expect(has('Verificando linhas')).toBe(false));
    await waitFor(() => expect(has('Categoria sugerida em 5 de 5 linha(s)')).toBe(true));
    expect(has('1 por regra')).toBe(true);
    expect(has('Falta unidade/categoria')).toBe(false);
    await clickButton('Salvar como pendentes');
    await waitFor(() => expect(upserts).toHaveLength(1));
    expect(upserts[0].rows[4]).toMatchObject({ unit_id: 'u-bou', category_id: 'c-rec' });
    expect(rpcCalls).toHaveLength(0);
  });

  it('cancelar não grava nada', async () => {
    const container = await mount(<Page />);
    await waitFor(() => expect(has('Importar planilha')).toBe(true));
    await chooseFile(container, workbookFile());
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(true));
    await clickButton('Cancelar');
    await waitFor(() => expect(has('Pré-lançamento da fatura')).toBe(false));
    expect(upserts).toHaveLength(0);
  });

  it('planilha sem cabeçalho reconhecível mostra o motivo e não abre a conferência', async () => {
    const container = await mount(<Page />);
    await waitFor(() => expect(has('Importar planilha')).toBe(true));
    const ws = XLSX.utils.aoa_to_sheet([['a', 'b'], [1, 2]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'X');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([bytes], 'ruim.xlsx');
    Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.resolve(bytes) });
    await chooseFile(container, file);
    await waitFor(() => expect(has(/Não encontrei a tabela de lançamentos/)).toBe(true));
    expect(has('Pré-lançamento da fatura')).toBe(false);
  });
});
