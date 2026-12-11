-- Taxas por canal de venda (migração 0032). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0032_channel_fee_rates.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
-- Taxas por canal de venda (comissão, taxa de pagamento, imposto), usadas só para calcular a margem real na Precificação.
-- Informativo: não lança no financeiro nem altera DRE/Dashboard. Começa em zero: as taxas contratadas são cadastradas pela empresa.
CREATE TABLE IF NOT EXISTS public.channel_fee_rates (
  channel text PRIMARY KEY CHECK (channel = ANY (ARRAY['balcao'::text, 'ifood'::text, 'eventos'::text])),
  commission_pct numeric NOT NULL DEFAULT 0 CHECK (commission_pct >= 0 AND commission_pct <= 100),
  payment_fee_pct numeric NOT NULL DEFAULT 0 CHECK (payment_fee_pct >= 0 AND payment_fee_pct <= 100),
  tax_pct numeric NOT NULL DEFAULT 0 CHECK (tax_pct >= 0 AND tax_pct <= 100),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_fee_rates_total CHECK (commission_pct + payment_fee_pct + tax_pct < 100)
);
INSERT INTO public.channel_fee_rates (channel) VALUES ('balcao'), ('ifood'), ('eventos') ON CONFLICT (channel) DO NOTHING;

GRANT SELECT, UPDATE ON public.channel_fee_rates TO authenticated;
GRANT ALL ON public.channel_fee_rates TO service_role;
ALTER TABLE public.channel_fee_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "channel_fee_rates_read" ON public.channel_fee_rates;
CREATE POLICY "channel_fee_rates_read" ON public.channel_fee_rates FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));
DROP POLICY IF EXISTS "Consulta total pode ler" ON public.channel_fee_rates;
CREATE POLICY "Consulta total pode ler" ON public.channel_fee_rates FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'consulta'::public.app_role)));
DROP POLICY IF EXISTS "channel_fee_rates_update" ON public.channel_fee_rates;
CREATE POLICY "channel_fee_rates_update" ON public.channel_fee_rates FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role) OR public.has_role((select auth.uid()), 'financeiro'::public.app_role)));

CREATE OR REPLACE FUNCTION public.touch_channel_fee_rates() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN NEW.updated_at := now(); NEW.updated_by := auth.uid(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.touch_channel_fee_rates() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS channel_fee_rates_touch ON public.channel_fee_rates;
CREATE TRIGGER channel_fee_rates_touch BEFORE UPDATE ON public.channel_fee_rates FOR EACH ROW EXECUTE FUNCTION public.touch_channel_fee_rates();

NOTIFY pgrst, 'reload schema';
