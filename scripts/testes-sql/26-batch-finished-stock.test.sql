\set ON_ERROR_STOP on
-- Run only in a disposable, empty local PostgreSQL database.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) = $2 $$;
CREATE FUNCTION public.has_any_role(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) IN ('admin','financeiro','gerente_unidade','consulta') $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.crm_products(id uuid PRIMARY KEY);
CREATE TABLE public.units(id uuid PRIMARY KEY);
CREATE TABLE public.store_transfers(id uuid PRIMARY KEY);
CREATE TABLE public.store_transfer_items(id uuid PRIMARY KEY);
CREATE TABLE public.factory_batches(id uuid PRIMARY KEY, product_id uuid, production_date date, status text, produced_units numeric DEFAULT 0, lost_units numeric DEFAULT 0);
GRANT SELECT,INSERT,UPDATE ON public.factory_batches TO authenticated;
ALTER TABLE public.factory_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY batches_read ON public.factory_batches FOR SELECT TO authenticated USING(public.has_any_role(auth.uid()));
CREATE POLICY batches_write ON public.factory_batches FOR ALL TO authenticated USING(public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro') OR public.has_role(auth.uid(),'gerente_unidade')) WITH CHECK(public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro') OR public.has_role(auth.uid(),'gerente_unidade'));
INSERT INTO public.crm_products VALUES ('00000000-0000-0000-0000-000000000002');
-- Historical completed batch: applying the migration must not generate a receipt.
INSERT INTO public.factory_batches VALUES ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002','2026-12-01','concluida',90,10);
\ir ../../drizzle/migrations/0025_product_stock.sql
\ir ../../drizzle/migrations/0026_batch_finished_product_stock.sql
DO $$ BEGIN IF EXISTS(SELECT 1 FROM product_stock_movements) THEN RAISE EXCEPTION 'Historical backfill forbidden'; END IF; END $$;
SET ROLE authenticated;
SET test.role = 'admin';
INSERT INTO factory_batches VALUES ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002','2026-12-05','planejada',0,0);
UPDATE factory_batches SET status='concluida', produced_units=90, lost_units=10 WHERE id='00000000-0000-0000-0000-000000000004';
DO $$ BEGIN
  IF (SELECT count(*) FROM product_stock_movements) <> 1 OR NOT EXISTS(SELECT 1 FROM product_stock_movements WHERE quantity=90 AND unit_id IS NULL AND kind='entrada' AND movement_date='2026-12-05' AND batch_id='00000000-0000-0000-0000-000000000004') THEN RAISE EXCEPTION 'Expected exactly 90 good units at Factory on production date'; END IF;
END $$;
UPDATE factory_batches SET status='concluida' WHERE id='00000000-0000-0000-0000-000000000004';
DO $$ BEGIN
  IF (SELECT count(*) FROM product_stock_movements) <> 1 THEN RAISE EXCEPTION 'Repeated completion duplicated stock'; END IF;
  BEGIN
    UPDATE factory_batches SET produced_units=100 WHERE id='00000000-0000-0000-0000-000000000004';
    RAISE EXCEPTION 'Changed a completed quantity';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='Changed a completed quantity' THEN RAISE; END IF; END;
END $$;
INSERT INTO factory_batches VALUES ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000002','2026-12-05','concluida',0,100);
DO $$ BEGIN IF (SELECT count(*) FROM product_stock_movements) <> 1 THEN RAISE EXCEPTION 'Discarded units entered stock'; END IF; END $$;
INSERT INTO factory_batches VALUES ('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000002','2026-12-05','planejada',0,0);
DO $$ BEGIN
  BEGIN
    UPDATE factory_batches SET status='concluida',produced_units=-1 WHERE id='00000000-0000-0000-0000-000000000006';
    RAISE EXCEPTION 'Accepted negative production';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM='Accepted negative production' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
-- Force a stock insertion error: completion must roll back with it.
REVOKE INSERT ON product_stock_movements FROM authenticated;
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN
    UPDATE factory_batches SET status='concluida',produced_units=50 WHERE id='00000000-0000-0000-0000-000000000006';
    RAISE EXCEPTION 'Completed without stock permission';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF NOT EXISTS(SELECT 1 FROM factory_batches WHERE id='00000000-0000-0000-0000-000000000006' AND status='planejada' AND produced_units=0) THEN RAISE EXCEPTION 'Completion did not roll back'; END IF;
END $$;
RESET ROLE;
GRANT INSERT ON product_stock_movements TO authenticated;
SET ROLE authenticated;
SET test.role = 'consulta';
DO $$ DECLARE n int; BEGIN
  IF (SELECT count(*) FROM product_stock_movements) <> 1 THEN RAISE EXCEPTION 'Consulta cannot see stock'; END IF;
  UPDATE factory_batches SET status='concluida',produced_units=50 WHERE id='00000000-0000-0000-0000-000000000006';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'Consulta completed batch'; END IF;
  BEGIN
    INSERT INTO product_stock_movements(product_id,kind,quantity) VALUES ('00000000-0000-0000-0000-000000000002','entrada',50);
    RAISE EXCEPTION 'Consulta inserted stock';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PASS: receipts, losses, history, idempotency, validation, rollback and Consulta RLS';