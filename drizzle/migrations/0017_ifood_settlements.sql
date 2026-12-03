CREATE TABLE public.ifood_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.ifood_stores(id),
  external_id text NOT NULL,
  payment_date date,
  period_start date,
  period_end date,
  gross numeric NOT NULL DEFAULT 0,
  net numeric NOT NULL DEFAULT 0,
  status text,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, external_id)
);
CREATE INDEX ifood_settlements_payment_idx ON public.ifood_settlements (store_id, payment_date DESC);
GRANT SELECT, INSERT, UPDATE ON public.ifood_settlements TO authenticated;
GRANT ALL ON public.ifood_settlements TO service_role;
ALTER TABLE public.ifood_settlements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Perfis leem repasses iFood" ON public.ifood_settlements FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY "Admin/financeiro inserem repasses iFood" ON public.ifood_settlements FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'financeiro')));
CREATE POLICY "Admin/financeiro atualizam repasses iFood" ON public.ifood_settlements FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'financeiro'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR (select public.has_role((select auth.uid()), 'financeiro')));
CREATE TRIGGER ifood_settlements_updated_at BEFORE UPDATE ON public.ifood_settlements FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();