-- Teste do drizzle 0036: o marcador "É estorno" (is_reversal) é gravado ao criar e ao editar pelas funções atômicas.
-- Preparar como no README (stubs + supabase/migrations), garantir a coluna is_reversal e aplicar
-- drizzle/migrations/0036_save_and_delete_transaction_atomic.sql antes de rodar.
\set ON_ERROR_STOP off
\pset format unaligned
\pset tuples_only on
truncate public.transaction_allocations, public.attachments, public.transactions, public.closed_periods, public.user_roles, auth.users cascade;
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','fin@x');
insert into public.user_roles(user_id, role) values ('11111111-1111-1111-1111-111111111111','financeiro');
create or replace function pg_temp.row(d text, rev jsonb) returns jsonb language sql as $$
 select jsonb_build_object('type','receita','description',d,'status','pendente','amount',200,'tax_amount',0,'net_amount',200,
  'competence_date','2026-09-10','due_date','2026-09-10') || coalesce(rev, '{}'::jsonb) $$;

\echo ===== 1) criar com estorno marcado e sem informar (esperado: Estorno=true, Normal=false)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select 'ids=' || array_length(public.create_transactions_with_allocations(
  jsonb_build_array(pg_temp.row('Estorno','{"is_reversal":true}'), pg_temp.row('Normal', null))),1);
commit;
select description || '=' || is_reversal from public.transactions order by description;

\echo ===== 2) editar outro campo (esperado: Estorno continua true)
select id as tid from public.transactions where description='Estorno' \gset
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.update_transaction_with_allocations(:'tid', '{"notes":"obs"}'::jsonb);
commit;
select 'is_reversal=' || is_reversal || ' notes=' || notes from public.transactions where id=:'tid';

\echo ===== 3) desmarcar e marcar de novo (esperado: false, depois true)
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.update_transaction_with_allocations(:'tid', '{"is_reversal":false}'::jsonb);
commit;
select 'is_reversal=' || is_reversal from public.transactions where id=:'tid';
begin; set local role authenticated; set local request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
select public.update_transaction_with_allocations(:'tid', '{"is_reversal":true}'::jsonb);
commit;
select 'is_reversal=' || is_reversal from public.transactions where id=:'tid';
