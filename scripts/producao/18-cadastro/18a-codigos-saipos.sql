-- Importação dos códigos da Saipos (migração 0040). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0040_saipos_codes_import.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
CREATE OR REPLACE FUNCTION public.apply_saipos_codes(p jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  r jsonb;
  n int := 0;
  v_code text;
  v_price numeric;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'Importação inválida'; END IF;
  BEGIN
    FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'updates', '[]'::jsonb)) LOOP
      v_code := upper(btrim(COALESCE(r->>'code', '')));
      IF v_code = '' THEN RAISE EXCEPTION 'Código vazio para %. Nada foi gravado.', r->>'name'; END IF;
      UPDATE public.crm_products SET code = v_code
      WHERE id = (r->>'id')::uuid AND active
        AND COALESCE(upper(btrim(code)), '') = COALESCE(upper(btrim(r->>'code_from')), '');
      IF NOT FOUND THEN
        RAISE EXCEPTION 'O produto % mudou desde a conferência ou você não tem permissão para alterá-lo. Nada foi gravado.', r->>'name';
      END IF;
      n := n + 1;
    END LOOP;
    FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'creates', '[]'::jsonb)) LOOP
      v_code := upper(btrim(COALESCE(r->>'code', '')));
      v_price := (r->>'price')::numeric;
      IF v_code = '' OR btrim(COALESCE(r->>'name', '')) = '' OR NOT COALESCE(v_price >= 0, false) THEN
        RAISE EXCEPTION 'Produto novo inválido: %. Nada foi gravado.', r->>'name';
      END IF;
      INSERT INTO public.crm_products (name, code, flavor_type, package, cookies_per_package, price)
      VALUES (btrim(r->>'name'), v_code, NULLIF(btrim(COALESCE(r->>'category', '')), ''), 'unidade', 1, v_price);
      n := n + 1;
    END LOOP;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'O código % já está em uso por outro produto ativo. Nada foi gravado.', v_code;
  END;
  RETURN n;
END
$fn$;

REVOKE ALL ON FUNCTION public.apply_saipos_codes(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_saipos_codes(jsonb) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
