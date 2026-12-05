CREATE SEQUENCE IF NOT EXISTS public.store_transfer_seq;

CREATE TABLE public.store_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE DEFAULT ('TR-' || lpad(nextval('public.store_transfer_seq')::text, 4, '0')),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  status text NOT NULL DEFAULT 'solicitada' CHECK (status IN ('solicitada','despachada','recebida','cancelada')),
  requested_date date NOT NULL DEFAULT current_date,
  dispatched_at timestamptz,
  received_at timestamptz,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX store_transfers_unit_idx ON public.store_transfers (unit_id);
CREATE INDEX store_transfers_status_idx ON public.store_transfers (status, created_at DESC);

CREATE TABLE public.store_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.store_transfers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.crm_products(id),
  requested_qty numeric NOT NULL DEFAULT 0,
  dispatched_qty numeric,
  received_qty numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX store_transfer_items_transfer_idx ON public.store_transfer_items (transfer_id);
CREATE INDEX store_transfer_items_product_idx ON public.store_transfer_items (product_id);

GRANT SELECT, INSERT, UPDATE ON public.store_transfers, public.store_transfer_items TO authenticated;
GRANT ALL ON public.store_transfers, public.store_transfer_items TO service_role;
GRANT USAGE ON SEQUENCE public.store_transfer_seq TO authenticated, service_role;

ALTER TABLE public.store_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_transfer_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY store_transfers_read ON public.store_transfers FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY store_transfers_insert ON public.store_transfers FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY store_transfers_update ON public.store_transfers FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')))
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));

CREATE POLICY store_transfer_items_read ON public.store_transfer_items FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY store_transfer_items_insert ON public.store_transfer_items FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY store_transfer_items_update ON public.store_transfer_items FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')))
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));

CREATE TRIGGER store_transfers_updated_at BEFORE UPDATE ON public.store_transfers FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();