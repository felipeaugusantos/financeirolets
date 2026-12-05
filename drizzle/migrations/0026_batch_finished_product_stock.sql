ALTER TABLE public.product_stock_movements ADD COLUMN batch_id uuid REFERENCES public.factory_batches(id);
CREATE UNIQUE INDEX product_stock_movements_batch_once ON public.product_stock_movements(batch_id) WHERE batch_id IS NOT NULL;
COMMENT ON COLUMN public.product_stock_movements.batch_id IS 'Automatic finished-good receipt from a batch; historical batches are not backfilled';
CREATE FUNCTION public.receive_finished_batch_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'concluida' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.produced_units IS DISTINCT FROM OLD.produced_units OR NEW.lost_units IS DISTINCT FROM OLD.lost_units OR NEW.production_date IS DISTINCT FROM OLD.production_date) THEN
      RAISE EXCEPTION 'Fornada concluída não permite alterar produto, data, quantidades ou situação; registre um ajuste de estoque';
    END IF;
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  END IF;
  IF NEW.status <> 'concluida' THEN RETURN NEW; END IF;
  IF NEW.produced_units IS NULL OR NEW.lost_units IS NULL OR NEW.produced_units::text IN ('NaN','Infinity','-Infinity') OR NEW.lost_units::text IN ('NaN','Infinity','-Infinity') OR NEW.produced_units < 0 OR NEW.lost_units < 0 OR NEW.produced_units + NEW.lost_units <= 0 THEN
    RAISE EXCEPTION 'Informe quantidades válidas de cookies bons e perdas';
  END IF;
  IF NEW.produced_units > 0 THEN
    INSERT INTO public.product_stock_movements(product_id, unit_id, movement_date, kind, quantity, batch_id, notes, created_by)
    VALUES (NEW.product_id, NULL, NEW.production_date, 'entrada', NEW.produced_units, NEW.id, 'Conclusão de fornada ' || NEW.id::text, auth.uid());
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.receive_finished_batch_stock() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.receive_finished_batch_stock() TO authenticated, service_role;
CREATE TRIGGER receive_finished_batch_stock AFTER INSERT OR UPDATE ON public.factory_batches FOR EACH ROW EXECUTE FUNCTION public.receive_finished_batch_stock();