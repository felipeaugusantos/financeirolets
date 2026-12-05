CREATE SEQUENCE IF NOT EXISTS public.purchase_order_seq;

CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL UNIQUE DEFAULT ('OC-' || lpad(nextval('public.purchase_order_seq')::text, 4, '0')),
  partner_id uuid REFERENCES public.partners(id),
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','enviada','recebida','cancelada')),
  expected_date date,
  notes text,
  total numeric NOT NULL DEFAULT 0,
  nfe_access_key text UNIQUE,
  received_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchase_orders_partner_idx ON public.purchase_orders (partner_id);
CREATE INDEX purchase_orders_status_idx ON public.purchase_orders (status, created_at DESC);

CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  ingredient_id uuid NOT NULL REFERENCES public.factory_ingredients(id),
  packages numeric NOT NULL DEFAULT 0,
  quantity numeric NOT NULL DEFAULT 0,
  package_cost numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchase_order_items_order_idx ON public.purchase_order_items (order_id);
CREATE INDEX purchase_order_items_ingredient_idx ON public.purchase_order_items (ingredient_id);

ALTER TABLE public.factory_stock_movements ADD COLUMN purchase_order_id uuid REFERENCES public.purchase_orders(id);
CREATE INDEX factory_stock_movements_po_idx ON public.factory_stock_movements (purchase_order_id);

GRANT SELECT, INSERT, UPDATE ON public.purchase_orders, public.purchase_order_items TO authenticated;
GRANT ALL ON public.purchase_orders, public.purchase_order_items TO service_role;
GRANT USAGE ON SEQUENCE public.purchase_order_seq TO authenticated, service_role;

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY purchase_orders_read ON public.purchase_orders FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY purchase_orders_insert ON public.purchase_orders FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY purchase_orders_update ON public.purchase_orders FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')))
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));

CREATE POLICY purchase_order_items_read ON public.purchase_order_items FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY purchase_order_items_insert ON public.purchase_order_items FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));
CREATE POLICY purchase_order_items_update ON public.purchase_order_items FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')))
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));

CREATE TRIGGER purchase_orders_updated_at BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();