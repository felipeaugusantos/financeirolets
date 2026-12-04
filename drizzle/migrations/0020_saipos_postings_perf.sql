CREATE INDEX saipos_sales_postings_tx_idx ON public.saipos_sales_postings (transaction_id);
DROP POLICY "Perfis veem integrações Saipos" ON public.saipos_sales_postings;
DROP POLICY "Admin/financeiro integram Saipos" ON public.saipos_sales_postings;
CREATE POLICY "Perfis veem integrações Saipos" ON public.saipos_sales_postings FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));
CREATE POLICY "Admin/financeiro integram Saipos" ON public.saipos_sales_postings FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'financeiro')));