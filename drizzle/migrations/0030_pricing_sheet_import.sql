CREATE TABLE public.pricing_sheet_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind = ANY (ARRAY['insumo'::text, 'preparo'::text, 'produto'::text])),
  sheet_key text NOT NULL,
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pricing_sheet_links_unique UNIQUE (kind, sheet_key)
);
CREATE INDEX pricing_sheet_links_target_idx ON public.pricing_sheet_links (target_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pricing_sheet_links TO authenticated;
GRANT ALL ON public.pricing_sheet_links TO service_role;

ALTER TABLE public.pricing_sheet_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pricing_sheet_links_read" ON public.pricing_sheet_links FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY "Consulta total pode ler" ON public.pricing_sheet_links FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'consulta'::public.app_role)));
CREATE POLICY "pricing_sheet_links_write" ON public.pricing_sheet_links FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)));

INSERT INTO public.pricing_sheet_links (kind, sheet_key, target_id)
SELECT 'preparo', 'MASSA CAFE', i.id FROM public.factory_ingredients i WHERE i.kind = 'preparo' AND i.active AND i.name = 'MASSA CAFÉ COM CARAMELO' ORDER BY i.created_at LIMIT 1;

INSERT INTO public.pricing_sheet_links (kind, sheet_key, target_id)
SELECT 'produto', m.sheet_key, t.id
FROM (VALUES
  ('COOKIES CHIP|TRADICIONAL AO LEITE', 'Cookie Chip Tradicional ao Leite'),
  ('COOKIES CHIP|RED VELVET', 'Cookie Chip Red Velvet'),
  ('COOKIES CHIP|CHOCOLATE 100 CACAU', 'Cookie Chip Chocolate 100% Cacau'),
  ('SANDUICHINHO|SANDUICHINHO TRADICIONAL NUTELLA', 'Sanduichinho Tradicional Nutella'),
  ('SANDUICHINHO|RED VELVET BRIGADEIRO DE CREAM CHEESE', 'Sanduichinho Red Velvet Brigadeiro de Cream Cheese'),
  ('SANDUICHINHO|CHOCOLATE COM DOCE DE LEITE', 'Sanduichinho Chocolate com Doce de Leite'),
  ('COOKIES RECHEADOS|RED VELVET NUTELLA', 'Red Velvet Nutella'),
  ('COOKIES RECHEADOS|TRADICIONAL NUTELLA', 'Tradicional Nutella'),
  ('COOKIES RECHEADOS|RED VELVET LAKA OREO', 'Red Velvet Laka Oreo'),
  ('COOKIES RECHEADOS|TRADICIONAL M M', 'Tradicional M&M'),
  ('COOKIES RECHEADOS|BLACK WHITE', 'Black White'),
  ('COOKIES RECHEADOS|CHOCO NUTELLINHO', 'Choco Nutellinho'),
  ('COOKIES RECHEADOS|BLACK DUO', 'Black Duo'),
  ('COOKIES ESPECIAIS|BLUE VELVET', 'Blue Velvet Cream Cheese e Blueberry'),
  ('COOKIES ESPECIAIS|LEMON WHITE', 'Lemon White'),
  ('COOKIES ESPECIAIS|PISTACHE', 'Cookie Pistache'),
  ('COOKIES ESPECIAIS|CHURROS', 'Tchurros de Doce de Leite'),
  ('COOKIES ESPECIAIS|BROWNIE', 'Cookie Brownie'),
  ('COOKIES ESPECIAIS|FLORESTA NEGRA', 'Cookie Floresta Negra'),
  ('COOKIES ESPECIAIS|KINDER BUENO', 'Kinder Bueno'),
  ('COOKIES ESPECIAIS|OVOMALTINE', 'Cookie Ovomaltine'),
  ('COOKIES ESPECIAIS|CAFE', 'Cookie Café'),
  ('INSUMOS|BRIGADEIRO CREAM CHEESE', 'Brigadeiro Cream Cheese — 1 kg'),
  ('BROWNIE|BROWNIE', 'Brownie tradicional')
) AS m(sheet_key, product_name)
CROSS JOIN LATERAL (
  SELECT p.id FROM public.crm_products p
  WHERE p.active AND p.name = m.product_name AND EXISTS (SELECT 1 FROM public.factory_recipes r WHERE r.product_id = p.id)
  ORDER BY p.created_at LIMIT 1
) AS t;

CREATE OR REPLACE FUNCTION public.apply_pricing_sheet(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  ids jsonb := '{}'::jsonb;
  r jsonb; it jsonb; f jsonb;
  v_id uuid; v_ref uuid; v_recipe uuid;
  n_ing int := 0; n_prep int := 0; n_rec int := 0; n_prod int := 0;
BEGIN
  IF NOT (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'financeiro'::public.app_role) OR public.has_role(auth.uid(), 'gerente_unidade'::public.app_role)) THEN
    RAISE EXCEPTION 'Sem permissão para importar a planilha de precificação';
  END IF;

  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'ingredients', '[]'::jsonb)) LOOP
    IF r ? 'id' THEN
      UPDATE public.factory_ingredients SET package_size = (r->>'package_size')::numeric, package_cost = (r->>'package_cost')::numeric
        WHERE id = (r->>'id')::uuid AND kind <> 'preparo';
      IF NOT FOUND THEN RAISE EXCEPTION 'Insumo não encontrado: %', r->>'name'; END IF;
    ELSE
      INSERT INTO public.factory_ingredients (name, unit, package_size, package_cost, kind)
        VALUES (r->>'name', r->>'unit', (r->>'package_size')::numeric, (r->>'package_cost')::numeric, 'ingrediente') RETURNING id INTO v_id;
      ids := ids || jsonb_build_object(r->>'key', v_id);
    END IF;
    n_ing := n_ing + 1;
  END LOOP;

  -- Massas e recheios: primeiro o cadastro e o rendimento, depois a composição (um preparo pode usar outro).
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'preparations', '[]'::jsonb)) LOOP
    IF r ? 'id' THEN
      IF r ? 'package_size' THEN
        UPDATE public.factory_ingredients SET package_size = (r->>'package_size')::numeric WHERE id = (r->>'id')::uuid AND kind = 'preparo';
        IF NOT FOUND THEN RAISE EXCEPTION 'Massa ou recheio não encontrado: %', r->>'name'; END IF;
      END IF;
    ELSE
      INSERT INTO public.factory_ingredients (name, unit, package_size, package_cost, kind)
        VALUES (r->>'name', 'g', (r->>'package_size')::numeric, 0, 'preparo') RETURNING id INTO v_id;
      ids := ids || jsonb_build_object(r->>'key', v_id);
    END IF;
    n_prep := n_prep + 1;
  END LOOP;
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'preparations', '[]'::jsonb)) LOOP
    IF r ? 'items' THEN
      v_id := COALESCE((r->>'id')::uuid, (ids->>(r->>'key'))::uuid);
      DELETE FROM public.factory_preparation_items WHERE preparation_id = v_id;
      FOR it IN SELECT * FROM jsonb_array_elements(r->'items') LOOP
        v_ref := CASE WHEN it->>'ref' LIKE 'new:%' THEN (ids->>substr(it->>'ref', 5))::uuid ELSE (it->>'ref')::uuid END;
        IF v_ref IS NULL THEN RAISE EXCEPTION 'Insumo da composição de % não encontrado', r->>'name'; END IF;
        INSERT INTO public.factory_preparation_items (preparation_id, ingredient_id, quantity) VALUES (v_id, v_ref, (it->>'quantity')::numeric);
      END LOOP;
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'products', '[]'::jsonb)) LOOP
    f := COALESCE(r->'fields', '{}'::jsonb);
    IF r ? 'id' THEN
      v_id := (r->>'id')::uuid;
      IF f <> '{}'::jsonb THEN
        UPDATE public.crm_products SET
          price = CASE WHEN f ? 'price' THEN (f->>'price')::numeric ELSE price END,
          factory_price = CASE WHEN f ? 'factory_price' THEN (f->>'factory_price')::numeric ELSE factory_price END,
          transport_pack_cost = CASE WHEN f ? 'transport_pack_cost' THEN (f->>'transport_pack_cost')::numeric ELSE transport_pack_cost END,
          store_finish_cost = CASE WHEN f ? 'store_finish_cost' THEN (f->>'store_finish_cost')::numeric ELSE store_finish_cost END,
          store_pack_cost = CASE WHEN f ? 'store_pack_cost' THEN (f->>'store_pack_cost')::numeric ELSE store_pack_cost END
        WHERE id = v_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado: %', r->>'name'; END IF;
      END IF;
    ELSE
      INSERT INTO public.crm_products (name, flavor_type, price, factory_price, transport_pack_cost, store_finish_cost, store_pack_cost)
        VALUES (r->>'name', r->>'flavor_type', COALESCE((f->>'price')::numeric, 0), (f->>'factory_price')::numeric,
          COALESCE((f->>'transport_pack_cost')::numeric, 0), COALESCE((f->>'store_finish_cost')::numeric, 0), COALESCE((f->>'store_pack_cost')::numeric, 0))
        RETURNING id INTO v_id;
      ids := ids || jsonb_build_object(r->>'key', v_id);
    END IF;
    IF r ? 'recipe' THEN
      SELECT id INTO v_recipe FROM public.factory_recipes WHERE product_id = v_id ORDER BY created_at LIMIT 1;
      IF v_recipe IS NULL THEN
        INSERT INTO public.factory_recipes (product_id, yield_units) VALUES (v_id, (r->'recipe'->>'yield_units')::numeric) RETURNING id INTO v_recipe;
      ELSE
        UPDATE public.factory_recipes SET yield_units = (r->'recipe'->>'yield_units')::numeric WHERE id = v_recipe;
      END IF;
      DELETE FROM public.factory_recipe_items WHERE recipe_id = v_recipe;
      FOR it IN SELECT * FROM jsonb_array_elements(r->'recipe'->'items') LOOP
        v_ref := CASE WHEN it->>'ref' LIKE 'new:%' THEN (ids->>substr(it->>'ref', 5))::uuid ELSE (it->>'ref')::uuid END;
        IF v_ref IS NULL THEN RAISE EXCEPTION 'Ingrediente da ficha de % não encontrado', r->>'name'; END IF;
        INSERT INTO public.factory_recipe_items (recipe_id, ingredient_id, quantity) VALUES (v_recipe, v_ref, (it->>'quantity')::numeric);
      END LOOP;
      n_rec := n_rec + 1;
    END IF;
    n_prod := n_prod + 1;
  END LOOP;

  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p->'links', '[]'::jsonb)) LOOP
    v_ref := CASE WHEN r->>'ref' LIKE 'new:%' THEN (ids->>substr(r->>'ref', 5))::uuid ELSE (r->>'ref')::uuid END;
    IF v_ref IS NOT NULL THEN
      INSERT INTO public.pricing_sheet_links (kind, sheet_key, target_id) VALUES (r->>'kind', r->>'sheet_key', v_ref)
        ON CONFLICT (kind, sheet_key) DO UPDATE SET target_id = EXCLUDED.target_id;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ingredients', n_ing, 'preparations', n_prep, 'recipes', n_rec, 'products', n_prod);
END
$fn$;

REVOKE ALL ON FUNCTION public.apply_pricing_sheet(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_pricing_sheet(jsonb) TO authenticated;