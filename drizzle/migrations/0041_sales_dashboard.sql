CREATE OR REPLACE FUNCTION public.sales_dashboard(p_from date, p_to date, p_unit uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $fn$
  WITH base AS (
    SELECT s.unit_id, s.sold_at, s.gross, s.discount, s.delivery_fee, s.net,
           COALESCE(NULLIF(btrim(s.sale_type), ''), 'Não informado') AS kind,
           COALESCE(NULLIF(btrim(s.payment_method), ''), 'Não informado') AS payment,
           (s.status IS NOT NULL AND s.status ILIKE '%cancel%') AS cancelled
    FROM public.store_sales s
    WHERE s.channel = 'saipos'
      AND s.sold_at BETWEEN p_from AND p_to
      AND (p_unit IS NULL OR s.unit_id = p_unit)
  ), ok AS (SELECT * FROM base WHERE NOT cancelled),
  prev AS (
    SELECT count(*) AS orders, COALESCE(sum(s.gross), 0) AS gross
    FROM public.store_sales s
    WHERE s.channel = 'saipos'
      AND s.sold_at BETWEEN (p_from - (p_to - p_from + 1)) AND (p_from - 1)
      AND (p_unit IS NULL OR s.unit_id = p_unit)
      AND NOT (s.status IS NOT NULL AND s.status ILIKE '%cancel%')
  )
  SELECT jsonb_build_object(
    'totals', (SELECT jsonb_build_object('orders', count(*), 'gross', COALESCE(sum(gross), 0), 'discount', COALESCE(sum(discount), 0),
                 'delivery_fee', COALESCE(sum(delivery_fee), 0), 'net', COALESCE(sum(net), 0)) FROM ok),
    'cancelled', (SELECT jsonb_build_object('orders', count(*), 'gross', COALESCE(sum(gross), 0)) FROM base WHERE cancelled),
    'previous', (SELECT jsonb_build_object('orders', orders, 'gross', gross) FROM prev),
    'by_channel', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', kind, 'orders', n, 'gross', g) ORDER BY g DESC, kind)
                   FROM (SELECT kind, count(*) n, sum(gross) g FROM ok GROUP BY kind) x), '[]'::jsonb),
    'by_payment', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', payment, 'orders', n, 'gross', g) ORDER BY g DESC, payment)
                   FROM (SELECT payment, count(*) n, sum(gross) g FROM ok GROUP BY payment) x), '[]'::jsonb),
    'by_day', COALESCE((SELECT jsonb_agg(jsonb_build_object('day', sold_at, 'orders', n, 'gross', g) ORDER BY sold_at)
                   FROM (SELECT sold_at, count(*) n, sum(gross) g FROM ok GROUP BY sold_at) x), '[]'::jsonb),
    'by_unit', COALESCE((SELECT jsonb_agg(jsonb_build_object('unit_id', unit_id, 'orders', n, 'gross', g) ORDER BY g DESC)
                   FROM (SELECT unit_id, count(*) n, sum(gross) g FROM ok GROUP BY unit_id) x), '[]'::jsonb)
  );
$fn$;

REVOKE ALL ON FUNCTION public.sales_dashboard(date, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sales_dashboard(date, date, uuid) TO authenticated, service_role;