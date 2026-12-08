import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsFor } from '../_shared/cors.ts';
import { ENDPOINTS, IFOOD_API, actionSchema, isWrite, merchantFailure, tokenFailure } from './rules.ts';

// Operação de loja no iFood (API Merchant): lista lojas, consulta dados/disponibilidade, pausas e horários.
// Não grava nada no banco e não cria lançamentos; as alterações acontecem só no iFood.
const tokens = new Map<string, { value: string; expires: number }>();

async function ifoodToken(clientId: string, clientSecret: string): Promise<string | { status: number }> {
  const cached = tokens.get(clientId);
  if (cached && cached.expires > Date.now()) return cached.value;
  const res = await fetch(IFOOD_API + ENDPOINTS.token, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grantType: 'client_credentials', clientId, clientSecret }),
  });
  if (!res.ok) { console.error('[ifood-merchant] token status', res.status, (await res.text()).slice(0, 300)); return { status: res.status }; }
  const body = await res.json();
  tokens.set(clientId, { value: body.accessToken, expires: Date.now() + (Number(body.expiresIn ?? 3600) - 60) * 1000 });
  return body.accessToken;
}

interface Call { method: string; path: string; status: number; at: string }

Deno.serve(async req => {
  const cors = corsFor(req);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  const calls: Call[] = [];
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Entre no sistema para usar a operação iFood' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: u, error: ae } = await client.auth.getUser(auth.slice(7));
    if (ae || !u.user) return json({ error: 'Sessão expirada. Entre novamente.' }, 401);

    const parsed = actionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.issues.map(i => i.message).join('; ') }, 400);
    const input = parsed.data;

    const role = (r: 'admin' | 'financeiro' | 'consulta') => client.rpc('has_role', { _user_id: u.user!.id, _role: r }).then(x => !!x.data);
    const [isAdmin, isFin, isView] = await Promise.all([role('admin'), role('financeiro'), role('consulta')]);
    const canWrite = isAdmin || isFin;
    if (isWrite(input.action) ? !canWrite : !(canWrite || isView)) return json({ error: 'Seu perfil não pode fazer isso na operação iFood' }, 403);

    const { data: store } = await client.from('ifood_stores').select('id,merchant_id,secret_prefix,active').eq('id', input.storeId).maybeSingle();
    if (!store?.active || !store.merchant_id) return json({ error: 'Cadastre o Merchant ID da loja em Configurações › Lojas iFood' }, 400);
    const m = store.merchant_id as string;
    const prefix = (store.secret_prefix || 'IFOOD').replace(/[^A-Z0-9_]/gi, '').toUpperCase();
    const clientId = Deno.env.get(`${prefix}_CLIENT_ID`) ?? Deno.env.get('IFOOD_CLIENT_ID');
    const clientSecret = Deno.env.get(`${prefix}_CLIENT_SECRET`) ?? Deno.env.get('IFOOD_CLIENT_SECRET');
    if (!clientId || !clientSecret) return json({ error: 'Credenciais do iFood ainda não configuradas' }, 503);

    const tokenAt = new Date().toISOString();
    const token = await ifoodToken(clientId, clientSecret);
    if (typeof token !== 'string') {
      calls.push({ method: 'POST', path: ENDPOINTS.token, status: token.status, at: tokenAt });
      // Recusa do iFood é resposta esperada, não falha do sistema: volta 200 com o aviso para a tela mostrar.
      return json({ error: tokenFailure(token.status).error, calls });
    }

    const call = async (method: string, path: string, body?: unknown): Promise<{ data?: unknown; error?: string; status: number }> => {
      const at = new Date().toISOString();
      const r = await fetch(IFOOD_API + path, {
        method, signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      calls.push({ method, path, status: r.status, at });
      const text = await r.text();
      if (!r.ok) {
        if (r.status === 401) tokens.delete(clientId);
        console.error('[ifood-merchant]', method, path.split('/').slice(-1)[0].split('?')[0], r.status, text.slice(0, 300));
        return { error: merchantFailure(r.status).error, status: r.status };
      }
      let data: unknown = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      return { data, status: r.status };
    };
    const single = (r: { data?: unknown; error?: string; status: number }, extra: Record<string, unknown> = {}) =>
      r.error ? json({ error: r.error, calls }) : json({ data: r.data, calls, ...extra });

    if (input.action === 'list') return single(await call('GET', ENDPOINTS.list));
    if (input.action === 'overview') {
      const [details, status, interruptions, hours] = await Promise.all([
        call('GET', ENDPOINTS.details(m)), call('GET', ENDPOINTS.status(m)),
        call('GET', ENDPOINTS.interruptions(m)), call('GET', ENDPOINTS.hours(m)),
      ]);
      const part = (r: { data?: unknown; error?: string }) => (r.error ? { error: r.error } : { data: r.data });
      return json({ merchantId: m, credential: prefix, details: part(details), status: part(status), interruptions: part(interruptions), hours: part(hours), calls });
    }
    if (input.action === 'createInterruption') {
      return single(await call('POST', ENDPOINTS.interruptions(m), {
        id: crypto.randomUUID(), description: input.description,
        start: new Date(input.start).toISOString(), end: new Date(input.end).toISOString(),
      }));
    }
    if (input.action === 'deleteInterruption') return single(await call('DELETE', ENDPOINTS.interruption(m, input.interruptionId)));
    return single(await call('PUT', ENDPOINTS.hours(m), { storeId: m, shifts: input.shifts }));
  } catch (e) {
    console.error('[ifood-merchant] erro', e instanceof Error ? e.message : 'desconhecido');
    return json({ error: 'Não foi possível falar com o iFood agora', calls }, 500);
  }
});
