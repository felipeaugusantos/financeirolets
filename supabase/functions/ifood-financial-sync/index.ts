import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsFor } from '../_shared/cors.ts';
import { ENDPOINTS, IFOOD_API, ifoodFailure, listOf, mapSale, mapSettlement, syncSchema } from './rules.ts';

// Sincroniza vendas e repasses de uma loja via API Financeira do iFood. Somente leitura no iFood;
// grava só store_sales (canal ifood) e ifood_settlements — nunca lançamentos, DRE ou Dashboard.
let cachedToken: { value: string; expires: number } | null = null;

async function ifoodToken(clientId: string, clientSecret: string): Promise<string | { status: number }> {
  if (cachedToken && cachedToken.expires > Date.now()) return cachedToken.value;
  const res = await fetch(IFOOD_API + ENDPOINTS.token, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grantType: 'client_credentials', clientId, clientSecret }),
  });
  if (!res.ok) { console.error('[ifood-financial-sync] token status', res.status, (await res.text()).slice(0, 300)); return { status: res.status }; }
  const body = await res.json();
  cachedToken = { value: body.accessToken, expires: Date.now() + (Number(body.expiresIn ?? 3600) - 60) * 1000 };
  return cachedToken.value;
}

Deno.serve(async req => {
  const cors = corsFor(req);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Entre no sistema para sincronizar' }, 401);
    const url = Deno.env.get('SUPABASE_URL')!;
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: u, error: ae } = await client.auth.getUser(auth.slice(7));
    if (ae || !u.user) return json({ error: 'Sessão expirada. Entre novamente.' }, 401);
    const [{ data: isAdmin }, { data: isFin }] = await Promise.all([
      client.rpc('has_role', { _user_id: u.user.id, _role: 'admin' }),
      client.rpc('has_role', { _user_id: u.user.id, _role: 'financeiro' }),
    ]);
    if (!isAdmin && !isFin) return json({ error: 'Só Admin ou Financeiro podem sincronizar o iFood' }, 403);

    const parsed = syncSchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.issues.map(i => i.message).join('; ') }, 400);
    const { storeId, from, to } = parsed.data;
    const { data: store } = await client.from('ifood_stores').select('id,merchant_id,unit_id,secret_prefix,active').eq('id', storeId).maybeSingle();
    if (!store?.active || !store.merchant_id) return json({ error: 'Cadastre o Merchant ID da loja antes de sincronizar' }, 400);

    const prefix = (store.secret_prefix || 'IFOOD').replace(/[^A-Z0-9_]/gi, '').toUpperCase();
    const clientId = Deno.env.get(`${prefix}_CLIENT_ID`) ?? Deno.env.get('IFOOD_CLIENT_ID');
    const clientSecret = Deno.env.get(`${prefix}_CLIENT_SECRET`) ?? Deno.env.get('IFOOD_CLIENT_SECRET');
    if (!clientId || !clientSecret) return json({ error: 'Credenciais do iFood ainda não configuradas' }, 503);

    // Recusas do iFood voltam 200 com o aviso: são respostas esperadas, e a tela mostra o motivo.
    const token = await ifoodToken(clientId, clientSecret);
    if (typeof token !== 'string') { const f = ifoodFailure(token.status); return json({ error: f.error }); }
    const get = async (path: string, q: Record<string, string>) => {
      const r = await fetch(`${IFOOD_API}${path}?${new URLSearchParams(q)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) { console.error('[ifood-financial-sync] status', r.status, path.split('/').slice(0, 3).join('/')); return { fail: ifoodFailure(r.status) }; }
      return { body: await r.json() };
    };
    const sales = await get(ENDPOINTS.sales(store.merchant_id), { beginSalesDate: from, endSalesDate: to });
    if ('fail' in sales) { await client.from('ifood_stores').update({ last_error: sales.fail!.error }).eq('id', storeId); return json({ error: sales.fail!.error }); }
    const sets = await get(ENDPOINTS.settlements(store.merchant_id), { beginPaymentDate: from, endPaymentDate: to });
    if ('fail' in sets) { await client.from('ifood_stores').update({ last_error: sets.fail!.error }).eq('id', storeId); return json({ error: sets.fail!.error }); }

    const saleRows = listOf(sales.body).map(s => mapSale(s, store.unit_id)).filter(Boolean);
    const setRows = listOf(sets.body).map(s => mapSettlement(s, storeId)).filter(Boolean);
    if (saleRows.length) {
      const { error } = await client.from('store_sales').upsert(saleRows.map(r => ({ ...r!, imported_by: u.user!.id })), { onConflict: 'channel,unit_id,external_id', ignoreDuplicates: true });
      if (error) throw error;
    }
    if (setRows.length) {
      const { error } = await client.from('ifood_settlements').upsert(setRows, { onConflict: 'store_id,external_id' });
      if (error) throw error;
    }
    await client.from('ifood_stores').update({ last_sync_at: new Date().toISOString(), last_error: null }).eq('id', storeId);
    return json({ sales: saleRows.length, settlements: setRows.length });
  } catch (e) {
    console.error('[ifood-financial-sync] erro', e instanceof Error ? e.message : 'desconhecido');
    return json({ error: 'Não foi possível sincronizar agora' }, 500);
  }
});
