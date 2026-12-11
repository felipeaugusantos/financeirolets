-- Histórico de preços e custos (migração 0031). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0031_pricing_history.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
-- Histórico de preços e custos da precificação: quem mudou o quê, de quanto para quanto. Só registra; não lança no financeiro.
CREATE TABLE IF NOT EXISTS public.pricing_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity text NOT NULL CHECK (entity = ANY (ARRAY['ingrediente'::text, 'produto'::text])),
  entity_id uuid NOT NULL,
  field text NOT NULL,
  old_value numeric,
  new_value numeric,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pricing_history_entity_idx ON public.pricing_history (entity, entity_id, changed_at DESC);

-- Sem escrita para os usuários: só o gatilho (SECURITY DEFINER) grava, então o histórico não pode ser editado nem apagado pelo app.
GRANT SELECT ON public.pricing_history TO authenticated;
GRANT ALL ON public.pricing_history TO service_role;
ALTER TABLE public.pricing_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pricing_history_read" ON public.pricing_history;
CREATE POLICY "pricing_history_read" ON public.pricing_history FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
DROP POLICY IF EXISTS "Consulta total pode ler" ON public.pricing_history;
CREATE POLICY "Consulta total pode ler" ON public.pricing_history FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'consulta'::public.app_role)));

CREATE OR REPLACE FUNCTION public.record_pricing_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f text;
  v_entity text := CASE TG_TABLE_NAME WHEN 'factory_ingredients' THEN 'ingrediente' ELSE 'produto' END;
  v_old jsonb := to_jsonb(OLD);
  v_new jsonb := to_jsonb(NEW);
BEGIN
  FOREACH f IN ARRAY TG_ARGV LOOP
    IF (v_old->f) IS DISTINCT FROM (v_new->f) THEN
      INSERT INTO public.pricing_history (entity, entity_id, field, old_value, new_value, changed_by)
      VALUES (v_entity, NEW.id, f, (v_old->>f)::numeric, (v_new->>f)::numeric, auth.uid());
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.record_pricing_history() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS factory_ingredients_pricing_history ON public.factory_ingredients;
CREATE TRIGGER factory_ingredients_pricing_history AFTER UPDATE OF package_cost, package_size ON public.factory_ingredients
  FOR EACH ROW EXECUTE FUNCTION public.record_pricing_history('package_cost', 'package_size');
DROP TRIGGER IF EXISTS crm_products_pricing_history ON public.crm_products;
CREATE TRIGGER crm_products_pricing_history AFTER UPDATE OF price, factory_price, transport_pack_cost, store_finish_cost, store_pack_cost ON public.crm_products
  FOR EACH ROW EXECUTE FUNCTION public.record_pricing_history('price', 'factory_price', 'transport_pack_cost', 'store_finish_cost', 'store_pack_cost');

NOTIFY pgrst, 'reload schema';
