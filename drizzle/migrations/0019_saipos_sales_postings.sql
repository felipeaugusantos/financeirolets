CREATE TABLE public.saipos_sales_postings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL REFERENCES public.units(id),
  month date NOT NULL,
  transaction_id uuid NOT NULL REFERENCES public.transactions(id),
  orders integer NOT NULL DEFAULT 0,
  gross numeric NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (unit_id, month)
);
GRANT SELECT, INSERT ON public.saipos_sales_postings TO authenticated;
GRANT ALL ON public.saipos_sales_postings TO service_role;
ALTER TABLE public.saipos_sales_postings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Perfis veem integrações Saipos" ON public.saipos_sales_postings FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "Admin/financeiro integram Saipos" ON public.saipos_sales_postings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'financeiro'));