# Migrações e scripts SQL

Estado em 12/11/2026. O SQL chega ao banco por **três canais**; nenhum deles reproduz sozinho o schema inteiro.

| Canal | O que é | Como chega ao banco |
|---|---|---|
| `supabase/migrations/` (40 arquivos) | Histórico principal. Até `20260924…` gerado pelo Lovable; de `20261002…` em diante escrito à mão (RPCs atômicas, dashboard, iFood, Bradesco, cota do Kaikin). | Aplicado pelo Lovable Cloud |
| `drizzle/migrations/` (0000–0038) | CRM, fábrica e repasses do iFood. `drizzle/legacy-migrations/` guarda o histórico antigo sem alteração (reaplicar blocos já aplicados bloqueia migrações aditivas; ver `AGENTS.md`). | `drizzle-kit` (`drizzle.config.ts`) |
| `scripts/producao/` | Entrega manual para o SQL Editor do Supabase, em partes pequenas (o editor falha com função grande). Idempotente. | Colado à mão em produção |

## Relação entre os canais

- **Cópias idênticas** (mesmo SQL, só muda o nome): `07`, `08`, `09`, `10`, `13`, `15` e `16` de `scripts/producao` espelham uma migração de `supabase/migrations`. `src/test/migrationsDrift.test.ts` falha se divergirem.
- **Não são cópias, por desenho:**
  - `04-permissoes-conciliacao.sql` é um superconjunto (inclui as políticas de escrita de `20260920203519…` além da migração `20261002120000…`).
  - `11-dashboard/11a`–`11g` dividem a migração `20261008120000…` em partes (já coberto por `dashboardSummarySql.test.ts`).
  - `14-crm-fabrica/14a`–`14f` consolidam o estado final das migrações drizzle (já coberto por `crmFabricaSql.test.ts`).

## Verificação automática

- **CI `migrations-replay`**: num Postgres vazio com o stub do Supabase (`scripts/testes-sql/replay-migrations.sh`), aplica `supabase/migrations`, depois a base da fábrica (`scripts/producao/14-crm-fabrica/14d-fabrica-base.sql`) e por fim `drizzle/migrations`. Hoje as 40 + 40 passam. Rodar local: ver `scripts/testes-sql/README.md`.
- **`migrationsDrift.test.ts`**: cópias idênticas, nomes/prefixos únicos e `_journal.json` do drizzle coerente com os arquivos.

## Lacuna conhecida: a base da fábrica não está em migração

`crm_products`, `factory_ingredients`, `factory_recipes`, `factory_recipe_items` e `factory_forecasts` só são criadas em `scripts/producao/14-crm-fabrica/14d-fabrica-base.sql` (manual, reconstruído a partir de `types.ts`) e não constam em `drizzle/schema.ts`. Sem elas, `drizzle/migrations` `0005`, `0007` e `0009` (e as seguintes que as referenciam) falham em banco vazio.

Para o CI cobrir tudo, o replay aplica o `14d` (idempotente) entre `supabase/migrations` e `drizzle/migrations`. Isso valida que o conjunto aplica em ordem, mas o `14d` é uma reconstrução: pode diferir do schema real de produção. O stub também cria a publicação `supabase_realtime` exigida pela `0010`.

## Caminho recomendado (precisa de decisão e de acesso ao banco)

Não movi nem apaguei nada: o que já foi aplicado em produção não deve ser reaplicado, e o `AGENTS.md` exige manter o histórico do drizzle.

1. Tirar um `pg_dump --schema-only` de produção e conferir o que existe de fato contra os três canais.
2. Declarar as tabelas faltantes (`crm_products`, `factory_*`) em `drizzle/schema.ts` e numa migração `IF NOT EXISTS` que rode **antes** de `0005`, sem alterar o que já existe em produção.
3. ~~Definir uma ordem única de aplicação (supabase → base da fábrica → drizzle) e estendê-la ao job `migrations-replay`.~~ Feito; falta trocar o `14d` por uma migração própria (passo 2).
4. Só então aposentar `scripts/producao`, mantendo-o como cópia gerada se o SQL Editor continuar sendo usado.

## Precificação (0031–0033, 0037 e 0038): se a tela acusar tabela inexistente

Se uma tela mostrar "Could not find the table ... in the schema cache", a migração drizzle ainda não chegou ao banco. Rode as partes de `scripts/producao/17-precificacao/` (17a histórico de preços, 17b taxas por canal, 17c custo pela compra, 17d referência de margens, 17e perda do preparo, 17f reajuste em lote) no SQL Editor, em qualquer ordem, e recarregue a página. São idempotentes: pode rodar de novo sem efeito.

## Cadastro (0040): importação dos códigos da Saipos

Se a importação em Produtos › Importar códigos da Saipos acusar que a função `apply_saipos_codes` não existe, rode `scripts/producao/18-cadastro/18a-codigos-saipos.sql` no SQL Editor e recarregue a página. É idempotente.

## iFood (0042): importação do Relatório de Conciliação

Se a importação em iFood › Importar conciliação do iFood acusar que a função `apply_ifood_conciliation` ou a coluna `paid_at_store` não existe, rode `scripts/producao/20-ifood-conciliacao.sql` no SQL Editor e recarregue a página. É idempotente e não cria lançamentos financeiros.

## iFood (0043): Lançar o repasse semanal em uma gravação só

Se o botão Lançar da tela iFood acusar que a função `post_ifood_payout_week` não existe, rode `scripts/producao/21-ifood-lancar-repasse.sql` no SQL Editor e recarregue a página. É idempotente; sozinho não cria lançamento nenhum — a função só grava quando Admin ou Financeiro clica em Lançar.
