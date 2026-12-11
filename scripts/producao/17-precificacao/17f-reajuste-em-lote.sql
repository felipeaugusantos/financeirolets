-- Reajuste de preços em lote (migração 0039). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0039_bulk_price_adjustment.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
CREATE OR REPLACE FUNCTION public.apply_bulk_prices(p jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  r jsonb;
  n int := 0;
  v_f numeric;
  v_p numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'array' THEN RAISE EXCEPTION 'Lista de reajustes inválida'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(p) LOOP
    IF NOT ((r ? 'factory_price') OR (r ? 'price')) THEN CONTINUE; END IF;
    v_f := (r->>'factory_price')::numeric;
    v_p := (r->>'price')::numeric;
    IF ((r ? 'factory_price') AND NOT COALESCE(v_f > 0, false)) OR ((r ? 'price') AND NOT COALESCE(v_p > 0, false)) THEN
      RAISE EXCEPTION 'Preço inválido para %. Nada foi gravado.', r->>'name';
    END IF;
    UPDATE public.crm_products SET
      factory_price = CASE WHEN r ? 'factory_price' THEN v_f ELSE factory_price END,
      price = CASE WHEN r ? 'price' THEN v_p ELSE price END
    WHERE id = (r->>'id')::uuid
      AND (NOT (r ? 'factory_price_from') OR factory_price IS NOT DISTINCT FROM (r->>'factory_price_from')::numeric)
      AND (NOT (r ? 'price_from') OR price IS NOT DISTINCT FROM (r->>'price_from')::numeric);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'O preço de % mudou desde a conferência ou você não tem permissão para alterá-lo. Nada foi gravado.', r->>'name';
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END
$fn$;

REVOKE ALL ON FUNCTION public.apply_bulk_prices(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_bulk_prices(jsonb) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
