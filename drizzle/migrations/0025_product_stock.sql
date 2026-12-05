CREATE TABLE public.product_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.crm_products(id),
  unit_id uuid REFERENCES public.units(id),
  movement_date date NOT NULL DEFAULT current_date,
  kind text NOT NULL CHECK (kind IN ('entrada','saida','ajuste')),
  quantity numeric NOT NULL,
  transfer_id uuid REFERENCES public.store_transfers(id),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.product_stock_movements.unit_id IS 'NULL = Fábrica; otherwise the store unit';
CREATE INDEX product_stock_movements_product_idx ON public.product_stock_movements (product_id, unit_id);
CREATE INDEX product_stock_movements_unit_idx ON public.product_stock_movements (unit_id);
CREATE INDEX product_stock_movements_transfer_idx ON public.product_stock_movements (transfer_id);
CREATE UNIQUE INDEX product_stock_movements_transfer_once ON public.product_stock_movements (transfer_id, product_id, kind) WHERE transfer_id IS NOT NULL;

GRANT SELECT, INSERT ON public.product_stock_movements TO authenticated;
GRANT ALL ON public.product_stock_movements TO service_role;
ALTER TABLE public.product_stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY product_stock_read ON public.product_stock_movements FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY product_stock_insert ON public.product_stock_movements FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')) OR (select public.has_role((select auth.uid()),'gerente_unidade')));

CREATE OR REPLACE FUNCTION public.advance_store_transfer(p_transfer uuid, p_step text, p_qty jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE t record; it record; q numeric;
BEGIN
  SELECT * INTO t FROM store_transfers WHERE id = p_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transferência não encontrada'; END IF;
  IF p_step = 'despachar' AND t.status <> 'solicitada' THEN RAISE EXCEPTION 'Transferência não está aguardando despacho'; END IF;
  IF p_step = 'receber' AND t.status <> 'despachada' THEN RAISE EXCEPTION 'Transferência não está em trânsito'; END IF;
  IF p_step NOT IN ('despachar','receber') THEN RAISE EXCEPTION 'Passo inválido'; END IF;
  FOR it IN SELECT * FROM store_transfer_items WHERE transfer_id = p_transfer LOOP
    q := COALESCE((p_qty ->> it.id::text)::numeric, 0);
    IF q < 0 THEN RAISE EXCEPTION 'Quantidade negativa'; END IF;
    IF p_step = 'despachar' THEN
      UPDATE store_transfer_items SET dispatched_qty = q WHERE id = it.id;
      IF q > 0 THEN INSERT INTO product_stock_movements (product_id, unit_id, kind, quantity, transfer_id, notes, created_by)
        VALUES (it.product_id, NULL, 'saida', q, p_transfer, 'Despacho ' || t.number, auth.uid()); END IF;
    ELSE
      UPDATE store_transfer_items SET received_qty = q WHERE id = it.id;
      IF q > 0 THEN INSERT INTO product_stock_movements (product_id, unit_id, kind, quantity, transfer_id, notes, created_by)
        VALUES (it.product_id, t.unit_id, 'entrada', q, p_transfer, 'Recebimento ' || t.number, auth.uid()); END IF;
    END IF;
  END LOOP;
  IF p_step = 'despachar' THEN UPDATE store_transfers SET status = 'despachada', dispatched_at = now() WHERE id = p_transfer;
  ELSE UPDATE store_transfers SET status = 'recebida', received_at = now() WHERE id = p_transfer; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.advance_store_transfer(uuid, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_store_transfer(uuid, text, jsonb) TO authenticated, service_role;