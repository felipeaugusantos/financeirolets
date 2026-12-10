# Changelog — Let's Finance

Versões publicadas e validadas com o cliente. A versão exibida no cabeçalho do
app vem de `APP_VERSION` em `src/lib/appEnv.ts` — atualizar os dois juntos.

## 1.12.0 — 2026-12-10
- DRE: cartões de EBITDA e Ponto de Equilíbrio, visão Mês a mês e novos nomes (DRE & Fluxo Gerencial / DRE Contábil CPC 26).
- Projeção de Caixa de 13 semanas com prazos médios e ciclo financeiro.
- Estoque: CMV real × teórico e contagem de inventário; Transferências: preço de transferência (custo + margem, informativo).
- Fábrica & Operações dividida em Produção, Suprimentos & Estoque, Expedição & Logística e Vendas das lojas; Funil de distribuição em Vendas & Comercial.

## 1.11.0 — 2026-12-09
- Compras & críticos com ordens de compra (sugeridas ou avulsas, itens, aviso de atraso) recebidas pela nota fiscal.
- Fichas técnicas: visão geral com custos e margem (60%/40%) e duplicar ficha.
- Cartão: categoria e unidade sugeridas por regras e histórico; "Lembrar desta escolha" com regras só do cartão.
- Transferências fábrica → lojas, estoque de prontos, operação iFood, Integrar ao financeiro, análise de itens, perfil Consulta total e menu por processos.
- Correção: importação de extrato compara data, valor e descrição em vez do código do banco.

## 1.10.0 — 2026-12-03
- Entregadores e acertos, SKU nos produtos, estoque de insumos e ficha técnica completa, funil de distribuição, vendas por canal (Saipos), busca por CNAE no CRM.
- Correções: custo de fornadas com perda, eventos arquivados, importação de cartão.

## 1.9.0 — 2026-11-15
- CRM: eventos, painel de eventos com valor das propostas, contrato em PDF e proposta por pessoa.

## 1.8.0 — 2026-11-13
- Manual de uso no sistema por função (Operador, Financeiro, Gerente).
- Topo com avatar, unidade e atalho "+ Lançamento".
- Conciliação: barra de progresso e cores por situação nas linhas.

## 1.7.3 — 2026-11-12
- Fábrica: romaneio de entrega em PDF por unidade/loja, com conferência e assinaturas.
- DRE: card de batimento de saldo entre extrato e resultado do período.

## 1.7.2 — 2026-11-12
- Conciliação bancária: opção de salvar como regra ao criar um lançamento individual, disponível para Administrador e Financeiro após escolher a categoria.
- Texto sugerido editável; regra preserva categoria, unidade ou rateio e parceiro, limitada à conta e à direção da movimentação.
- Reaplicação às linhas pendentes do extrato aberto, sem alterar lançamentos antigos; criação em lote ainda não oferece essa opção.

## 1.7.1 — 2026-11-12
- Dashboard: resultado do período e margem em destaque, com cores para resultado positivo ou negativo.
- Atalhos para contas vencidas, contas que vencem hoje e lançamentos sem categoria.
- DRE: cabeçalho fixo na rolagem vertical e coluna dos nomes fixa na rolagem horizontal.
- Melhorias apenas visuais, sem alterar dados financeiros ou fórmulas.

## 1.7.0 — 2026-11-04
- Conexão pública preservada na publicação para o acesso à base atual e à tela de login.
- Central de chamados: abertura, acompanhamento, respostas e até 3 imagens de 5 MB com acesso temporário privado.
- Avisos de indisponibilidade da central e motivos de recusa nas respostas; chamados automáticos para falhas de importação integradas.
- Dashboard: resultado por unidade, previsão de caixa vencido/7/15/30 dias com atualização periódica; menu recolhível.
- OFX reconhece repasses iFood já lançados com correspondência única de valor líquido e data.
- Kaikin: pergunta longa antiga não bloqueia perguntas curtas posteriores.
- Esta atualização não cria nem altera dados financeiros de produção.

## 1.6.0 — 2026-10-27
Lojas iFood nas Configurações; importação da planilha do Portal; botão Lançar dos repasses semanais.

## 1.5.0 — 2026-10-24
Menu Fábrica & Operações; pedido do CRM até a entrega com prazo; pedidos na fornada; painel de fornadas com custo real.

## 1.4.0 — 2026-10-24
Gestão Empresarial, Clientes e Produtos no CRM, pedidos com produtos, Fábrica, iFood com repasses no financeiro, baixa automática na conciliação.

## 1.3.0 — 18/10/2026
- Módulo CRM (agenda, empresas, funil, ficha) com acesso por perfil.
- Busca de empresas por CNPJ e Google Maps com importação.
- PDFs legíveis e completos; DRE contábil reclassificado; tela Depreciação e CSLL.

## 1.2.8 — 09/10/2026
- Totais do DRE seguem as fórmulas das linhas (motor único nos 3 DREs); aviso de fórmula circular.
- Suíte de testes T1–T20 do DRE.

## 1.2.7 — 09/10/2026
- DRE, DRE Comparativo e DRE Gerencial respeitam rateios em meses grandes (leitura em lotes).
- Filtro por unidade em Lançamentos limitado ao período.

## 1.2.6 — 08/10/2026
- Lançamentos: filtro por unidade mostra só a parte do rateio (lista e totais).
- Divisão por unidade exibida embaixo de cada lançamento rateado.

## 1.2.5 — 08/10/2026
- Dashboard por competência (padrão) ou caixa.
- DRE: lançamentos por linha, listas de fora do DRE e sem unidade; linha 1.1.10.
- Marcador de estorno; cartão com data do lançamento e competência.
- Rateio das regras respeitado em "Criar lançamento".

## 1.2.4 — 07/10/2026
- Dashboard calculado no banco (`dashboard_summary`), erros visíveis, filtros na URL, detalhe dos cartões, Resultado e botão Atualizar.
- Nova tela de pré-lançamento do cartão (cabeçalho/rodapé fixos) e Marcar/Desmarcar todas ao lançar linhas do extrato.
- Desvincular e excluir remove só lançamentos criados pelo extrato (SQL 10).
- Salvar/editar/excluir lançamentos de forma atômica (SQL 09).

## 1.2.3 — 07/10/2026
- Desvincular conciliação exclui o lançamento (opção de só desvincular).
- Filtros da conciliação lembrados; seleção limpa ao trocar conta/período.
- Lançar automaticamente: seleção respeitada, colunas editáveis, texto completo.
- Total do Criar lançamento corrigido; % conciliado; busca por valor.
- Regra Kaique → Pro Labore Sócios.

## 1.2.2 — 24/09/2026
- Divisão padrão por categoria (`category_split_rules`) e botão "Nova regra simples".
- 50 regras de conciliação (37 atualizadas + 13 novas).
- "Lançar pelas regras" só para Admin/Financeiro; tarifas fora da trava de duplicidade.
- Relatório Fluxo de Caixa por Unidade.
- Importação CSV aceita coluna Unidade (com rateio igual para várias).

## 1.2.1 — 24/09/2026
- Vínculo por descrição ignora a data no fim do histórico ("... 04/09").
- Quadro "Nomes repetidos sem regra" oculto.
- "Lançar pelas regras": só regras de baixo risco vêm marcadas; demais para conferência.

## 1.2.0 — 20/09/2026
- Regras de conciliação avançadas: por conta, exceções de texto, faixa de valor,
  unidade da conta do extrato e rateio dentro da regra (validação de 100%).
- Aba de Simulação e botão "Lançar pelas regras" com conferência, trava de
  duplicidade (descrição + valor + 5 dias na mesma conta) e quadro de nomes
  repetidos sem regra.
- Conciliação de Cartão (`/conciliacao/cartao`) com importação .xlsx/.csv e
  anti-duplicidade por hash.
- Assistente Kaikin com histórico por usuário (`kaikin_messages`).
- Escrita de conciliação bancária, de cartão e de regras restrita a Admin e
  Financeiro.
- Dados: 37 regras de conciliação validadas e unidade padrão por conta.

## 1.1.0 — 31/08/2026
> Padrão do projeto: a cada publicação, registrar as mudanças aqui **e** em
> `src/data/releases.ts` (tela Novidades + PDF da equipe), agrupadas por data
> de publicação.
- Tela **Novidades** (`/novidades`) com o que mudou em linguagem de cliente e
  botão para baixar o PDF com seção técnica para a equipe.
- Conciliação OFX: vínculo automático estrito (data + descrição + valor),
  ícone de similaridade, pareamento 1:1 de linhas duplicadas, criação em lote
  e agrupada, visão em painéis, desfazer conciliação, reprocessar arquivo e
  revalidar importados.
- Regras de Conciliação em menu próprio, com CRUD validado e simulação.
- DRE Gerencial com margens e EBITDA; pró-labore após o resultado líquido.

## 1.0.1 — 27/08/2026
- Totais de Lançamentos (Receitas/Despesas/Saldo) passam a somar **todos** os
  lançamentos do filtro por agregação no banco, em vez das 1.000 primeiras linhas
  carregadas. Lançamentos cancelados saem dos totais.
- Ordenação estável na paginação (desempate por `id`), corrigindo duplicidade
  de linhas na soma.
- Aviso na tela quando a lista exibida é apenas um recorte do período.
- Relatório do período na Conciliação Bancária (OFX): importadas, vinculadas,
  criadas, ignoradas, taxa de cobertura e exportação das pendências em CSV/PDF.
- Ambiente de homologação identificado por faixa no topo do app.

## 1.0.0 — Base
- Dashboard, Lançamentos, Contas a Pagar/Receber, DRE, Fluxo de Caixa,
  Reconciliação, Conferência de lançamentos, Conciliação Bancária (OFX) e Kaikin.
