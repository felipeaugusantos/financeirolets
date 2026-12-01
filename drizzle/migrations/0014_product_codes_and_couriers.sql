CREATE UNIQUE INDEX crm_products_code_unique ON public.crm_products (upper(trim(code))) WHERE active AND code IS NOT NULL AND trim(code) <> '';

CREATE TABLE public.delivery_couriers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (length(trim(name)) > 0),
 phone text,
 pix_key text,
 unit_id uuid REFERENCES public.units(id),
 fixed_daily numeric NOT NULL DEFAULT 0 CHECK (fixed_daily >= 0),
 per_delivery numeric NOT NULL DEFAULT 0 CHECK (per_delivery >= 0),
 notes text,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.delivery_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 courier_id uuid NOT NULL REFERENCES public.delivery_couriers(id),
 run_date date NOT NULL DEFAULT current_date,
 unit_id uuid REFERENCES public.units(id),
 deliveries integer NOT NULL DEFAULT 0 CHECK (deliveries >= 0),
 fixed_amount numeric NOT NULL DEFAULT 0 CHECK (fixed_amount >= 0),
 per_delivery_amount numeric NOT NULL DEFAULT 0 CHECK (per_delivery_amount >= 0),
 extras numeric NOT NULL DEFAULT 0,
 order_refs text,
 status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto','pago')),
 notes text,
 created_by uuid DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_couriers_unit_idx ON public.delivery_couriers(unit_id);
CREATE INDEX delivery_runs_courier_date_idx ON public.delivery_runs(courier_id, run_date DESC);
CREATE INDEX delivery_runs_unit_date_idx ON public.delivery_runs(unit_id, run_date DESC);
GRANT SELECT, INSERT, UPDATE ON public.delivery_couriers, public.delivery_runs TO authenticated;
GRANT ALL ON public.delivery_couriers, public.delivery_runs TO service_role;
ALTER TABLE public.delivery_couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY delivery_couriers_read ON public.delivery_couriers FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY delivery_couriers_insert ON public.delivery_couriers FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY delivery_couriers_update ON public.delivery_couriers FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY delivery_runs_read ON public.delivery_runs FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY delivery_runs_insert ON public.delivery_runs FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY delivery_runs_update ON public.delivery_runs FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE TRIGGER delivery_couriers_updated BEFORE UPDATE ON public.delivery_couriers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER delivery_runs_updated BEFORE UPDATE ON public.delivery_runs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();