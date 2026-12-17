-- Lançar o repasse semanal do iFood em uma gravação só (migração 0043). Idempotente: pode rodar de novo.
-- Mesmo SQL de drizzle/migrations/0043_ifood_post_payout_week.sql, para colar no SQL Editor do Supabase quando a migração não chegou ao banco.
-- Cria a conta a receber (bruto), as despesas do iFood e o registro do lançamento juntos, todos pendentes: ou grava tudo, ou nada.
-- Só roda no clique em Lançar (Admin/Financeiro); a baixa continua sendo feita pela conciliação bancária.
CREATE OR REPLACE FUNCTION public.post_ifood_payout_week(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  v_store uuid;
  v_store_name text;
  v_unit uuid;
  v_week date;
  v_end date;
  v_due date;
  v_revenue numeric;
  v_net numeric;
  v_exp_total numeric := 0;
  v_rev_cat uuid;
  v_rec uuid;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_period text;
  v_net_label text;
  e record;
BEGIN
  IF p IS NULL OR jsonb_typeof(p) <> 'object' THEN RAISE EXCEPTION 'Lançamento inválido. Nada foi gravado.'; END IF;
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) OR COALESCE(public.has_role(auth.uid(), 'financeiro'::public.app_role), false)) THEN
    RAISE EXCEPTION 'Só Admin ou Financeiro pode lançar o repasse do iFood. Nada foi gravado.';
  END IF;
  v_store := NULLIF(p->>'store_id', '')::uuid;
  SELECT s.name, s.unit_id INTO v_store_name, v_unit FROM public.ifood_stores s WHERE s.id = v_store;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loja do iFood não encontrada. Nada foi gravado.'; END IF;
  IF COALESCE(p->>'week_start', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Semana inválida. Nada foi gravado.'; END IF;
  v_week := (p->>'week_start')::date;
  IF EXTRACT(ISODOW FROM v_week) <> 1 THEN RAISE EXCEPTION 'A semana de vendas precisa começar na segunda-feira. Nada foi gravado.'; END IF;
  v_end := v_week + 6;
  v_due := COALESCE(NULLIF(p->>'payout_date', '')::date, v_end);
  v_revenue := round(COALESCE((p->>'revenue')::numeric, 0), 2);
  v_net := round(COALESCE((p->>'net')::numeric, 0), 2);
  IF v_revenue <= 0 THEN RAISE EXCEPTION 'A semana não tem receita a receber do iFood. Nada foi gravado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.ifood_payout_postings WHERE store_id = v_store AND week_start = v_week) THEN
    RAISE EXCEPTION 'Esta semana já foi lançada para esta loja. Nada foi gravado.';
  END IF;
  v_rev_cat := NULLIF(p->>'revenue_category', '')::uuid;
  IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v_rev_cat AND c.type = 'receita' AND c.active) THEN
    RAISE EXCEPTION 'Escolha uma categoria de receita ativa. Nada foi gravado.';
  END IF;
  IF COALESCE(jsonb_typeof(p->'expenses'), 'array') <> 'array' THEN RAISE EXCEPTION 'Despesas do repasse inválidas. Nada foi gravado.'; END IF;
  IF (SELECT count(*) <> count(DISTINCT x->>'kind') FROM jsonb_array_elements(COALESCE(p->'expenses', '[]'::jsonb)) x) THEN
    RAISE EXCEPTION 'Há despesa repetida no repasse. Nada foi gravado.';
  END IF;
  FOR e IN SELECT * FROM jsonb_to_recordset(COALESCE(p->'expenses', '[]'::jsonb)) AS x(kind text, amount numeric, category uuid) LOOP
    IF e.kind IS NULL OR e.kind NOT IN ('fees', 'promo') THEN RAISE EXCEPTION 'Tipo de despesa do iFood desconhecido. Nada foi gravado.'; END IF;
    IF COALESCE(e.amount, 0) <= 0 THEN RAISE EXCEPTION 'Despesa do iFood sem valor. Nada foi gravado.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = e.category AND c.type = 'despesa' AND c.active) THEN
      RAISE EXCEPTION 'Escolha uma categoria de despesa ativa para cada desconto do iFood. Nada foi gravado.';
    END IF;
    v_exp_total := v_exp_total + round(e.amount, 2);
  END LOOP;
  -- A receita menos as despesas precisa fechar no líquido que cai no banco: é por esse valor que a conciliação reconhece o crédito.
  IF abs(v_revenue - v_exp_total - v_net) > 0.01 THEN
    RAISE EXCEPTION 'Receita menos despesas não fecha com o líquido do repasse. Nada foi gravado.';
  END IF;

  v_period := to_char(v_week, 'DD/MM') || ' a ' || to_char(v_end, 'DD/MM');
  v_net_label := 'R$ ' || translate(to_char(v_net, 'FM999G999G990D00'), ',.', '.,');

  INSERT INTO public.transactions (type, description, amount, net_amount, tax_amount, competence_date, due_date, status, payment_method, unit_id, category_id, notes, created_by)
  VALUES ('receita', 'iFood ' || v_store_name || ' — vendas ' || v_period, v_revenue, v_revenue, 0, v_end, v_due, 'pendente', 'transferencia', v_unit, v_rev_cat,
    'Repasse previsto ' || v_net_label || ' (líquido). Gerado pela tela iFood.', auth.uid())
  RETURNING id INTO v_rec;

  FOR e IN SELECT * FROM jsonb_to_recordset(COALESCE(p->'expenses', '[]'::jsonb)) AS x(kind text, amount numeric, category uuid) LOOP
    INSERT INTO public.transactions (type, description, amount, net_amount, tax_amount, competence_date, due_date, status, payment_method, unit_id, category_id, notes, created_by)
    VALUES ('despesa',
      CASE e.kind WHEN 'fees' THEN 'Comissão e taxas iFood' ELSE 'Promoções da loja no iFood' END || ' — ' || v_period || ' (' || v_store_name || ')',
      round(e.amount, 2), round(e.amount, 2), 0, v_end, v_due, 'pendente', 'transferencia', v_unit, e.category,
      'Descontado do repasse iFood. Baixa junto com o repasse na conciliação.', auth.uid())
    RETURNING id INTO v_id;
    v_ids := v_ids || v_id;
  END LOOP;

  INSERT INTO public.ifood_payout_postings (store_id, week_start, receivable_id, expense_ids, gross, net, created_by)
  VALUES (v_store, v_week, v_rec, v_ids, v_revenue, v_net, auth.uid());

  RETURN jsonb_build_object('receivable_id', v_rec, 'expenses', COALESCE(array_length(v_ids, 1), 0), 'due_date', v_due);
END
$fn$;

REVOKE ALL ON FUNCTION public.post_ifood_payout_week(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_ifood_payout_week(jsonb) TO authenticated, service_role;
