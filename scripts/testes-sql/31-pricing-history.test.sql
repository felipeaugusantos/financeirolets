\set ON_ERROR_STOP on
-- Rodar só num PostgreSQL local, descartável e vazio. Verifica o histórico de preços (migração 0031).
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','financeiro','gerente_unidade','consulta');
CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) = $2::text $$;
CREATE FUNCTION public.has_any_role(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true) IN ('admin','financeiro','gerente_unidade','consulta') $$;
GRANT USAGE ON SCHEMA auth, public TO authenticated;
CREATE TABLE public.factory_ingredients(id uuid PRIMARY KEY, name text, package_size numeric, package_cost numeric, min_stock numeric DEFAULT 0);
CREATE TABLE public.crm_products(id uuid PRIMARY KEY, name text, price numeric DEFAULT 0, factory_price numeric, transport_pack_cost numeric DEFAULT 0, store_finish_cost numeric DEFAULT 0, store_pack_cost numeric DEFAULT 0);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.factory_ingredients, public.crm_products TO authenticated;
INSERT INTO public.factory_ingredients VALUES ('00000000-0000-0000-0000-0000000000a1','Farinha',1000,5);
INSERT INTO public.crm_products VALUES ('00000000-0000-0000-0000-0000000000b1','Cookie',8,NULL);
\ir ../../drizzle/migrations/0031_pricing_history.sql

DO $$ BEGIN IF EXISTS (SELECT 1 FROM pricing_history) THEN RAISE EXCEPTION 'migração não pode gerar histórico retroativo'; END IF; END $$;

SET ROLE authenticated;
SET test.role = 'financeiro';
UPDATE factory_ingredients SET package_cost = 6 WHERE id = '00000000-0000-0000-0000-0000000000a1';
UPDATE factory_ingredients SET package_cost = 6, min_stock = 10 WHERE id = '00000000-0000-0000-0000-0000000000a1'; -- sem mudança de preço: não registra
UPDATE factory_ingredients SET package_size = 2000, package_cost = 9 WHERE id = '00000000-0000-0000-0000-0000000000a1';
UPDATE crm_products SET price = 9.5, factory_price = 4 WHERE id = '00000000-0000-0000-0000-0000000000b1';
UPDATE crm_products SET name = 'Cookie 2' WHERE id = '00000000-0000-0000-0000-0000000000b1';
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM pricing_history;
  IF n <> 5 THEN RAISE EXCEPTION 'esperava 5 registros, veio %', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM pricing_history WHERE entity='ingrediente' AND field='package_cost' AND old_value=5 AND new_value=6 AND changed_by='00000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'faltou 5 -> 6 com usuário'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pricing_history WHERE entity='produto' AND field='factory_price' AND old_value IS NULL AND new_value=4) THEN RAISE EXCEPTION 'faltou preço da fábrica null -> 4'; END IF;
END $$;

-- Ninguém edita nem apaga o histórico pelo app, nem com papel de admin.
SET test.role = 'admin';
DO $$ BEGIN
  BEGIN INSERT INTO pricing_history(entity, entity_id, field) VALUES ('produto', gen_random_uuid(), 'price'); RAISE EXCEPTION 'insert deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE pricing_history SET new_value = 0; RAISE EXCEPTION 'update deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM pricing_history; RAISE EXCEPTION 'delete deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
-- A função do gatilho não é chamável diretamente.
DO $$ BEGIN
  BEGIN PERFORM public.record_pricing_history(); RAISE EXCEPTION 'chamada direta deveria falhar'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
-- Leitura: perfis com papel leem; sem papel não vê nada.
SET test.role = 'consulta';
DO $$ BEGIN IF (SELECT count(*) FROM pricing_history) <> 5 THEN RAISE EXCEPTION 'consulta deveria ler'; END IF; END $$;
SET test.role = 'nenhum';
DO $$ BEGIN IF (SELECT count(*) FROM pricing_history) <> 0 THEN RAISE EXCEPTION 'sem papel não pode ler'; END IF; END $$;
SELECT 'OK pricing_history' AS resultado;
