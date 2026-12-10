ALTER TABLE public.factory_ingredients DROP CONSTRAINT factory_ingredients_kind_check;
ALTER TABLE public.factory_ingredients ADD CONSTRAINT factory_ingredients_kind_check CHECK (kind = ANY (ARRAY['ingrediente'::text, 'embalagem'::text, 'preparo'::text]));

CREATE TABLE public.factory_preparation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preparation_id uuid NOT NULL REFERENCES public.factory_ingredients(id) ON DELETE CASCADE,
  ingredient_id uuid NOT NULL REFERENCES public.factory_ingredients(id),
  quantity numeric NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT factory_preparation_items_unique UNIQUE (preparation_id, ingredient_id),
  CONSTRAINT factory_preparation_items_not_self CHECK (preparation_id <> ingredient_id)
);
CREATE INDEX factory_preparation_items_ingredient_idx ON public.factory_preparation_items (ingredient_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.factory_preparation_items TO authenticated;
GRANT ALL ON public.factory_preparation_items TO service_role;

ALTER TABLE public.factory_preparation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "factory_preparation_items_read" ON public.factory_preparation_items FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY "Consulta total pode ler" ON public.factory_preparation_items FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'consulta'::public.app_role)));
CREATE POLICY "factory_preparation_items_write" ON public.factory_preparation_items FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)));