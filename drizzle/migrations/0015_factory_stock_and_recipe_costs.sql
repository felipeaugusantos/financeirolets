ALTER TABLE public.factory_ingredients ADD COLUMN kind text NOT NULL DEFAULT 'ingrediente' CHECK (kind IN ('ingrediente','embalagem')), ADD COLUMN min_stock numeric NOT NULL DEFAULT 0 CHECK (min_stock >= 0);
ALTER TABLE public.factory_recipes ADD COLUMN labor_cost numeric NOT NULL DEFAULT 0 CHECK (labor_cost >= 0), ADD COLUMN overhead_cost numeric NOT NULL DEFAULT 0 CHECK (overhead_cost >= 0), ADD COLUMN loss_pct numeric NOT NULL DEFAULT 0 CHECK (loss_pct >= 0 AND loss_pct < 100);
CREATE TABLE public.factory_stock_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ingredient_id uuid NOT NULL REFERENCES public.factory_ingredients(id),
 movement_date date NOT NULL DEFAULT current_date,
 kind text NOT NULL CHECK (kind IN ('entrada','saida','ajuste')),
 quantity numeric NOT NULL,
 unit_cost numeric,
 batch_id uuid REFERENCES public.factory_batches(id),
 notes text,
 created_by uuid DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind = 'ajuste') OR quantity > 0)
);
CREATE INDEX factory_stock_movements_ing_idx ON public.factory_stock_movements(ingredient_id, movement_date DESC);
CREATE INDEX factory_stock_movements_batch_idx ON public.factory_stock_movements(batch_id);
GRANT SELECT, INSERT ON public.factory_stock_movements TO authenticated;
GRANT ALL ON public.factory_stock_movements TO service_role;
ALTER TABLE public.factory_stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY factory_stock_movements_read ON public.factory_stock_movements FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY factory_stock_movements_insert ON public.factory_stock_movements FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));