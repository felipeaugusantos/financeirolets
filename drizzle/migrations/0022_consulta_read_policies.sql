DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND c.relrowsecurity AND c.relname <> 'kaikin_messages'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Consulta total pode ler" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Consulta total pode ler" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), ''consulta''::public.app_role)))', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Consulta total pode ler anexos" ON storage.objects;
CREATE POLICY "Consulta total pode ler anexos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'attachments' AND (SELECT public.has_role((SELECT auth.uid()), 'consulta'::public.app_role)));