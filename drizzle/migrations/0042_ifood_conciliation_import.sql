-- Importação do Relatório de Conciliação do iFood por loja (migração 0042). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0042_ifood_conciliation_import.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
-- Só grava pedidos, valores por pedido e repasses do iFood (informativos). Nunca cria lançamentos financeiros.
ALTER TABLE public.ifood_order_financials ADD COLUMN IF NOT EXISTS paid_at_store numeric NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.ifood_order_financials.paid_at_store IS 'Valor que o cliente pagou direto na loja (dinheiro ou maquininha na entrega); não passa pelo repasse do iFood.';

CREATE OR REPLACE FUNCTION public.apply_ifood_conciliation(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  v_store uuid;
  v_comp text;
  v_orders int := 0;
  v_payouts int := 0;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'Importação inválida'; END IF;
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) OR COALESCE(public.has_role(auth.uid(), 'financeiro'::public.app_role), false)) THEN
    RAISE EXCEPTION 'Só Admin ou Financeiro pode importar o relatório do iFood. Nada foi gravado.';
  END IF;
  v_store := NULLIF(p->>'store_id', '')::uuid;
  v_comp := COALESCE(p->>'competencia', '');
  IF v_comp !~ '^[0-9]{4}-[0-9]{2}$' THEN RAISE EXCEPTION 'Mês do relatório inválido. Nada foi gravado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ifood_stores WHERE id = v_store) THEN
    RAISE EXCEPTION 'Loja do iFood não encontrada. Nada foi gravado.';
  END IF;
  IF COALESCE(jsonb_typeof(p->'orders'), '') <> 'array' OR jsonb_array_length(p->'orders') = 0 THEN
    RAISE EXCEPTION 'O relatório não tem pedidos. Nada foi gravado.';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p->'orders') o WHERE btrim(COALESCE(o->>'id', '')) = '') THEN
    RAISE EXCEPTION 'Há pedido sem identificação no relatório. Nada foi gravado.';
  END IF;

  WITH src AS (
    SELECT * FROM jsonb_to_recordset(p->'orders') AS x(
      id text, display text, ordered_at timestamptz, status text, method text,
      gross numeric, paid_store numeric, commission numeric, fee numeric, delivery numeric,
      promo_store numeric, promo_ifood numeric, net numeric, payout date)
  ), up AS (
    INSERT INTO public.ifood_orders (store_id, ifood_order_id, display_id, status, ordered_at, sub_total, order_amount, payment_method, raw)
    SELECT v_store, s.id, s.display, s.status, s.ordered_at, COALESCE(s.gross, 0), COALESCE(s.gross, 0), s.method,
      jsonb_build_object('origem', 'relatório de conciliação', 'competencia', v_comp)
    FROM src s
    ON CONFLICT (store_id, ifood_order_id) DO UPDATE SET
      display_id = EXCLUDED.display_id, status = EXCLUDED.status, ordered_at = EXCLUDED.ordered_at,
      sub_total = EXCLUDED.sub_total, order_amount = EXCLUDED.order_amount, payment_method = EXCLUDED.payment_method,
      raw = EXCLUDED.raw, updated_at = now()
    RETURNING id, ifood_order_id
  )
  INSERT INTO public.ifood_order_financials (order_id, gross_value, commission, payment_fee, delivery_cost, merchant_promo, ifood_promo, net_value, paid_at_store, expected_payout_date, raw)
  SELECT up.id, COALESCE(s.gross, 0), COALESCE(s.commission, 0), COALESCE(s.fee, 0), COALESCE(s.delivery, 0), COALESCE(s.promo_store, 0),
    COALESCE(s.promo_ifood, 0), COALESCE(s.net, 0), COALESCE(s.paid_store, 0), s.payout,
    jsonb_build_object('origem', 'relatório de conciliação', 'competencia', v_comp)
  FROM src s JOIN up ON up.ifood_order_id = s.id
  ON CONFLICT (order_id) DO UPDATE SET
    gross_value = EXCLUDED.gross_value, commission = EXCLUDED.commission, payment_fee = EXCLUDED.payment_fee,
    delivery_cost = EXCLUDED.delivery_cost, merchant_promo = EXCLUDED.merchant_promo, ifood_promo = EXCLUDED.ifood_promo,
    net_value = EXCLUDED.net_value, paid_at_store = EXCLUDED.paid_at_store, expected_payout_date = EXCLUDED.expected_payout_date,
    raw = EXCLUDED.raw, updated_at = now();
  GET DIAGNOSTICS v_orders = ROW_COUNT;

  INSERT INTO public.ifood_settlements (store_id, external_id, payment_date, period_start, period_end, gross, net, status, raw)
  SELECT v_store, 'conciliacao:' || v_comp || ':' || x.pay_date::text, x.pay_date, x.period_start, x.period_end,
    COALESCE(x.gross, 0), COALESCE(x.net, 0), 'conciliacao', x.raw
  FROM jsonb_to_recordset(COALESCE(p->'payouts', '[]'::jsonb)) AS x(pay_date date, period_start date, period_end date, gross numeric, net numeric, raw jsonb)
  ON CONFLICT (store_id, external_id) DO UPDATE SET
    payment_date = EXCLUDED.payment_date, period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end,
    gross = EXCLUDED.gross, net = EXCLUDED.net, status = EXCLUDED.status, raw = EXCLUDED.raw, updated_at = now();
  GET DIAGNOSTICS v_payouts = ROW_COUNT;

  UPDATE public.ifood_settlements s
  SET gross = 0, net = 0, status = 'substituido',
    raw = jsonb_build_object('origem', 'relatório de conciliação', 'substituido', true), updated_at = now()
  WHERE s.store_id = v_store AND s.external_id LIKE 'conciliacao:' || v_comp || ':%'
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(p->'payouts', '[]'::jsonb)) o
      WHERE 'conciliacao:' || v_comp || ':' || (o->>'pay_date') = s.external_id);

  RETURN jsonb_build_object('orders', v_orders, 'payouts', v_payouts);
END
$fn$;

REVOKE ALL ON FUNCTION public.apply_ifood_conciliation(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_ifood_conciliation(jsonb) TO authenticated, service_role;
