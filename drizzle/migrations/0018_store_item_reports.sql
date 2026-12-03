CREATE TABLE public.store_item_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  month date NOT NULL,
  period_from text,
  period_to text,
  source_file text,
  revenue numeric NOT NULL DEFAULT 0,
  units numeric NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  imported_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (unit_id, month)
);
GRANT SELECT, INSERT, UPDATE ON public.store_item_reports TO authenticated;
GRANT ALL ON public.store_item_reports TO service_role;
ALTER TABLE public.store_item_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_item_reports_read ON public.store_item_reports FOR SELECT TO authenticated USING ((SELECT public.has_any_role((SELECT auth.uid()))));
CREATE POLICY store_item_reports_insert ON public.store_item_reports FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR (SELECT public.has_role((SELECT auth.uid()), 'financeiro')) OR (SELECT public.has_role((SELECT auth.uid()), 'gerente_unidade')));
CREATE POLICY store_item_reports_update ON public.store_item_reports FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR (SELECT public.has_role((SELECT auth.uid()), 'financeiro')) OR (SELECT public.has_role((SELECT auth.uid()), 'gerente_unidade')));
CREATE TRIGGER store_item_reports_updated BEFORE UPDATE ON public.store_item_reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();