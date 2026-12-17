-- Teste do drizzle 0042: importação do Relatório de Conciliação do iFood (apply_ifood_conciliation).
-- Preparar com scripts/testes-sql/replay-migrations.sh (ver README) e rodar neste banco.
\set ON_ERROR_STOP off
\pset format unaligned
\pset tuples_only on
grant all on all tables in schema public to authenticated, service_role;
truncate public.ifood_settlements, public.ifood_order_financials, public.ifood_orders, public.ifood_stores, public.user_roles, auth.users cascade;
-- Os dois primeiros usuários viram Admin pelo gatilho de cadastro; o operador é o terceiro.
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','fin@x');
insert into auth.users(id,email) values ('22222222-2222-2222-2222-222222222222','adm@x');
insert into auth.users(id,email) values ('33333333-3333-3333-3333-333333333333','op@x');
delete from public.user_roles where user_id = '33333333-3333-3333-3333-333333333333';
insert into public.user_roles(user_id, role) values ('11111111-1111-1111-1111-111111111111','financeiro'), ('33333333-3333-3333-3333-333333333333','operador') on conflict do nothing;
insert into public.ifood_stores (id, name, merchant_id) values ('00000000-0000-0000-0000-0000000000b1', 'Boulevard', 'M1');
create or replace function pg_temp.payload(net_a numeric, dates text[]) returns jsonb language sql as $$
 select jsonb_build_object('store_id','00000000-0000-0000-0000-0000000000b1','competencia','2026-07',
  'orders', jsonb_build_array(
    jsonb_build_object('id','A','display','1220','ordered_at','2026-07-02T15:00:00Z','status','CONCLUDED','method','Pix','gross',21.89,'paid_store',0,'commission',1.86,'fee',0.47,'delivery',0,'promo_store',5,'promo_ifood',3.99,'net',net_a,'payout','2026-07-29'),
    jsonb_build_object('id','B','display','1227','ordered_at','2026-07-02T16:00:00Z','status','CONCLUDED','method','Crédito','gross',20.92,'paid_store',13.89,'commission',1.75,'fee',0,'delivery',0,'promo_store',5,'promo_ifood',2.99,'net',0.28,'payout','2026-07-29')),
  'payouts', (select jsonb_agg(jsonb_build_object('pay_date',d,'period_start','2026-07-01','period_end','2026-07-05','gross',13.89,'net',-145.16,'raw',jsonb_build_object('charges',-160))) from unnest(dates) d)) $$;

\echo ===== 1) financeiro importa: 2 pedidos, 2 valores, 2 repasses (esperado: {"orders": 2, "payouts": 2} e 2|2|2|13.89)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(pg_temp.payload(14.56, array['2026-07-29','2026-08-05']));
commit;
select (select count(*) from public.ifood_orders) || '|' || (select count(*) from public.ifood_order_financials) || '|' || (select count(*) from public.ifood_settlements where status = 'conciliacao') || '|' || (select sum(paid_at_store) from public.ifood_order_financials);

\echo ===== 2) reimportar o mês atualiza sem duplicar e zera o repasse que saiu do arquivo (esperado: 2|2|15.00|1 conciliacao|1 substituido net 0.00)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(pg_temp.payload(15.00, array['2026-07-29'])) is not null;
commit;
select (select count(*) from public.ifood_orders) || '|' || (select count(*) from public.ifood_order_financials) || '|' || (select net_value from public.ifood_order_financials f join public.ifood_orders o on o.id = f.order_id where o.ifood_order_id = 'A')
 || '|' || (select count(*) from public.ifood_settlements where status = 'conciliacao') || ' conciliacao|' || (select count(*) || ' substituido net ' || sum(net) from public.ifood_settlements where status = 'substituido');

\echo ===== 3) operador não importa (esperado: ERROR Só Admin ou Financeiro)
begin; set local role authenticated; set local request.jwt.claim.sub='33333333-3333-3333-3333-333333333333';
select public.apply_ifood_conciliation(pg_temp.payload(1, array['2026-07-29']));
rollback;

\echo ===== 4) loja inexistente, mês inválido e sem pedidos abortam (esperado: 3 ERROR)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(pg_temp.payload(1, array['2026-07-29']) || '{"store_id":"00000000-0000-0000-0000-0000000000ff"}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(pg_temp.payload(1, array['2026-07-29']) || '{"competencia":"julho"}');
rollback;
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(pg_temp.payload(1, array['2026-07-29']) || '{"orders":[]}');
rollback;

\echo ===== 5) falha no meio não grava nada: pedido sem identificação (esperado: ERROR e pedido A ainda 15.00)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.apply_ifood_conciliation(jsonb_set(pg_temp.payload(99, array['2026-07-29']), '{orders,1,id}', '""'));
rollback;
select net_value from public.ifood_order_financials f join public.ifood_orders o on o.id = f.order_id where o.ifood_order_id = 'A';

\echo ===== 6) nenhum lançamento financeiro criado (esperado: 0)
select count(*) from public.transactions;
