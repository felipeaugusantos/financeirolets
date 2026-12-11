-- Referência de margens por produto (migração 0034). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0034_pricing_baselines.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
-- Referência de margens por produto: as margens no momento da última revisão, para avisar quando uma piora depois de uma alta de custo.
-- Só controle de revisão: não altera preços nem custos e não lança no financeiro.
CREATE TABLE IF NOT EXISTS public.pricing_baselines (
  product_id uuid PRIMARY KEY REFERENCES public.crm_products(id) ON DELETE CASCADE,
  factory_margin_pct numeric,
  store_margin_pct numeric,
  factory_cost numeric,
  store_cost numeric,
  reviewed_by uuid,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.pricing_baselines TO authenticated;
GRANT ALL ON public.pricing_baselines TO service_role;
ALTER TABLE public.pricing_baselines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pricing_baselines_read" ON public.pricing_baselines;
CREATE POLICY "pricing_baselines_read" ON public.pricing_baselines FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
DROP POLICY IF EXISTS "Consulta total pode ler" ON public.pricing_baselines;
CREATE POLICY "Consulta total pode ler" ON public.pricing_baselines FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'consulta'::public.app_role)));
DROP POLICY IF EXISTS "pricing_baselines_insert" ON public.pricing_baselines;
CREATE POLICY "pricing_baselines_insert" ON public.pricing_baselines FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)));
DROP POLICY IF EXISTS "pricing_baselines_update" ON public.pricing_baselines;
CREATE POLICY "pricing_baselines_update" ON public.pricing_baselines FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role) OR public.has_role((select auth.uid()), 'gerente_unidade'::public.app_role)));

CREATE OR REPLACE FUNCTION public.touch_pricing_baselines() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN NEW.reviewed_at := now(); NEW.reviewed_by := auth.uid(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.touch_pricing_baselines() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS pricing_baselines_touch ON public.pricing_baselines;
CREATE TRIGGER pricing_baselines_touch BEFORE INSERT OR UPDATE ON public.pricing_baselines FOR EACH ROW EXECUTE FUNCTION public.touch_pricing_baselines();

NOTIFY pgrst, 'reload schema';
