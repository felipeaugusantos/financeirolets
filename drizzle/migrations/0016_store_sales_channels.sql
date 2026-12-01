CREATE TABLE public.store_sales (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 channel text NOT NULL DEFAULT 'saipos',
 unit_id uuid REFERENCES public.units(id),
 external_id text NOT NULL,
 sold_at date,
 gross numeric NOT NULL DEFAULT 0,
 discount numeric NOT NULL DEFAULT 0,
 delivery_fee numeric NOT NULL DEFAULT 0,
 net numeric NOT NULL DEFAULT 0,
 payment_method text,
 sale_type text,
 status text,
 source_file text,
 raw jsonb,
 imported_by uuid DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (channel, unit_id, external_id)
);
CREATE INDEX store_sales_unit_date_idx ON public.store_sales(unit_id, sold_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.store_sales TO authenticated;
GRANT ALL ON public.store_sales TO service_role;
ALTER TABLE public.store_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_sales_read ON public.store_sales FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY store_sales_insert ON public.store_sales FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY store_sales_update ON public.store_sales FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE TRIGGER store_sales_updated BEFORE UPDATE ON public.store_sales FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();