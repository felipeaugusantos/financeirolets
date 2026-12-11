\set ON_ERROR_STOP on
-- Rodar só num PostgreSQL local, descartável e vazio. Verifica as taxas por canal (migração 0032).
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','financeiro','gerente_unidade','consulta');
CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) = $2::text $$;
CREATE FUNCTION public.has_any_role(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) IN ('admin','financeiro','gerente_unidade','consulta') $$;
GRANT USAGE ON SCHEMA auth, public TO authenticated;
\ir ../../drizzle/migrations/0032_channel_fee_rates.sql

DO $$ BEGIN IF (SELECT count(*) FROM channel_fee_rates WHERE commission_pct = 0 AND payment_fee_pct = 0 AND tax_pct = 0) <> 3 THEN RAISE EXCEPTION 'devem existir 3 canais, todos zerados'; END IF; END $$;

SET ROLE authenticated;
SET test.role = 'financeiro';
UPDATE channel_fee_rates SET commission_pct = 12, payment_fee_pct = 3.5 WHERE channel = 'ifood';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM channel_fee_rates WHERE channel='ifood' AND commission_pct=12 AND updated_by='00000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'faltou salvar a taxa com o autor'; END IF;
  BEGIN UPDATE channel_fee_rates SET tax_pct = 90 WHERE channel='ifood'; RAISE EXCEPTION 'soma >= 100 deveria falhar'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN UPDATE channel_fee_rates SET commission_pct = -1 WHERE channel='ifood'; RAISE EXCEPTION 'negativo deveria falhar'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN INSERT INTO channel_fee_rates(channel) VALUES ('outro'); RAISE EXCEPTION 'insert deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM channel_fee_rates; RAISE EXCEPTION 'delete deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
-- Consulta e gerente leem, mas não alteram.
SET test.role = 'consulta';
DO $$ BEGIN
  IF (SELECT count(*) FROM channel_fee_rates) <> 3 THEN RAISE EXCEPTION 'consulta deveria ler'; END IF;
  UPDATE channel_fee_rates SET tax_pct = 5;
  IF EXISTS (SELECT 1 FROM channel_fee_rates WHERE tax_pct = 5) THEN RAISE EXCEPTION 'consulta não pode alterar'; END IF;
END $$;
SET test.role = 'gerente_unidade';
DO $$ BEGIN
  UPDATE channel_fee_rates SET tax_pct = 5;
  IF EXISTS (SELECT 1 FROM channel_fee_rates WHERE tax_pct = 5) THEN RAISE EXCEPTION 'gerente não altera taxas'; END IF;
END $$;
SET test.role = 'nenhum';
DO $$ BEGIN IF (SELECT count(*) FROM channel_fee_rates) <> 0 THEN RAISE EXCEPTION 'sem papel não lê'; END IF; END $$;
SELECT 'OK channel_fee_rates' AS resultado;
