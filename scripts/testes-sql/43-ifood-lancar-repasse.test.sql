-- Teste do drizzle 0043: lançar o repasse semanal do iFood em uma gravação só (post_ifood_payout_week).
-- Preparar com scripts/testes-sql/replay-migrations.sh (ver README) e rodar neste banco.
\set ON_ERROR_STOP off
\pset format unaligned
\pset tuples_only on
grant all on all tables in schema public to authenticated, service_role;
truncate public.ifood_payout_postings, public.transactions, public.ifood_stores, public.user_roles, auth.users cascade;
-- Os dois primeiros usuários viram Admin pelo gatilho de cadastro; o operador é o terceiro.
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','fin@x');
insert into auth.users(id,email) values ('22222222-2222-2222-2222-222222222222','adm@x');
insert into auth.users(id,email) values ('33333333-3333-3333-3333-333333333333','op@x');
delete from public.user_roles where user_id = '33333333-3333-3333-3333-333333333333';
insert into public.user_roles(user_id, role) values ('11111111-1111-1111-1111-111111111111','financeiro'), ('33333333-3333-3333-3333-333333333333','operador') on conflict do nothing;
insert into public.units (id, name) values ('00000000-0000-0000-0000-0000000000a1', 'Boulevard teste') on conflict do nothing;
insert into public.ifood_stores (id, name, merchant_id, unit_id) values ('00000000-0000-0000-0000-0000000000b1', 'Boulevard', 'M1', '00000000-0000-0000-0000-0000000000a1');
insert into public.categories (id, name, type) values
  ('00000000-0000-0000-0000-0000000000c1', 'Vendas iFood teste', 'receita'),
  ('00000000-0000-0000-0000-0000000000c2', 'Taxas iFood teste', 'despesa'),
  ('00000000-0000-0000-0000-0000000000c3', 'Promoções iFood teste', 'despesa');
-- Semana de 06 a 12/07/2026 (segunda a domingo): a receber 200, taxas 30, promoções 10, líquido 160.
create or replace function pg_temp.payload() returns jsonb language sql as $$
 select jsonb_build_object('store_id','00000000-0000-0000-0000-0000000000b1','week_start','2026-07-06','payout_date','2026-07-15',
  'revenue',200,'net',160,'revenue_category','00000000-0000-0000-0000-0000000000c1',
  'expenses', jsonb_build_array(
    jsonb_build_object('kind','fees','amount',30,'category','00000000-0000-0000-0000-0000000000c2'),
    jsonb_build_object('kind','promo','amount',10,'category','00000000-0000-0000-0000-0000000000c3'))) $$;

\echo ===== 1) operador não lança (esperado: ERROR Só Admin ou Financeiro e 0|0)
begin; set local role authenticated; set local request.jwt.claim.sub='33333333-3333-3333-3333-333333333333';
select public.post_ifood_payout_week(pg_temp.payload());
rollback;
select (select count(*) from public.transactions) || '|' || (select count(*) from public.ifood_payout_postings);

\echo ===== 2) entradas inválidas abortam sem gravar (esperado: 6 ERROR e 0|0)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload() || '{"store_id":"00000000-0000-0000-0000-0000000000ff"}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload() || '{"week_start":"2026-07-07"}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload() || '{"net":150}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload() || '{"revenue_category":"00000000-0000-0000-0000-0000000000c2"}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload() || '{"revenue":0}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(jsonb_set(pg_temp.payload(), '{expenses,1,kind}', '"fees"'));
rollback;
select (select count(*) from public.transactions) || '|' || (select count(*) from public.ifood_payout_postings);

\echo ===== 3) falha no meio desfaz tudo: segunda despesa com categoria de receita (esperado: ERROR e 0|0)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(jsonb_set(pg_temp.payload(), '{expenses,1,category}', '"00000000-0000-0000-0000-0000000000c1"'));
commit;
select (select count(*) from public.transactions) || '|' || (select count(*) from public.ifood_payout_postings);

\echo ===== 4) financeiro lança: 1 receita + 2 despesas pendentes e 1 registro (esperado: 2 despesas, depois 1 receita 200.00|2 despesas 40.00|3 pendentes|1 registro net 160.00 com 2 despesas)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select (public.post_ifood_payout_week(pg_temp.payload())->>'expenses') || ' despesas';
commit;
select (select count(*) || ' receita ' || sum(amount) from public.transactions where type = 'receita') || '|' || (select count(*) || ' despesas ' || sum(amount) from public.transactions where type = 'despesa')
 || '|' || (select count(*) from public.transactions where status = 'pendente' and payment_date is null) || ' pendentes|'
 || (select count(*) || ' registro net ' || max(net) || ' com ' || max(array_length(expense_ids, 1)) || ' despesas' from public.ifood_payout_postings);

\echo ===== 5) datas, unidade e vínculo (esperado: iFood Boulevard — vendas 06/07 a 12/07|2026-07-12|2026-07-15|true|true)
select t.description || '|' || t.competence_date || '|' || t.due_date || '|' || (t.unit_id = '00000000-0000-0000-0000-0000000000a1') || '|'
 || (select bool_and(e.id = any(p.expense_ids)) from public.transactions e where e.type = 'despesa')
from public.transactions t join public.ifood_payout_postings p on p.receivable_id = t.id;

\echo ===== 6) lançar a mesma semana de novo é recusado (esperado: ERROR já foi lançada e 3|1)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.post_ifood_payout_week(pg_temp.payload());
rollback;
select (select count(*) from public.transactions) || '|' || (select count(*) from public.ifood_payout_postings);

\echo ===== 7) semana sem descontos lança só a receita (esperado: 0 despesas e 4|2)
begin; set local role authenticated; set local request.jwt.claim.sub='22222222-2222-2222-2222-222222222222';
select (public.post_ifood_payout_week(pg_temp.payload() || '{"week_start":"2026-07-13","payout_date":null,"net":200,"expenses":[]}')->>'expenses') || ' despesas';
commit;
select (select count(*) from public.transactions) || '|' || (select count(*) from public.ifood_payout_postings);
