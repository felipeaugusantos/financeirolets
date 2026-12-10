/**
 * Notas de liberação (release notes).
 *
 * Regra padrão do projeto: a cada publicação, adicionar um novo bloco no TOPO
 * desta lista, agrupado pela DATA DE PUBLICAÇÃO. Cada item tem:
 *  - `title` + `detail`: linguagem de cliente (é o que aparece na tela Novidades);
 *  - `tech`: detalhe técnico (só sai no PDF, seção técnica, para a equipe).
 * Atualizar também `APP_VERSION` em `src/lib/appEnv.ts` e o `CHANGELOG.md`.
 */

export type ReleaseArea =
  | 'Conciliação Bancária'
  | 'Relatórios'
  | 'Lançamentos'
  | 'Acessos'
  | 'Geral';

export type ReleaseKind = 'novidade' | 'melhoria' | 'correcao';

export interface ReleaseItem {
  area: ReleaseArea;
  kind: ReleaseKind;
  /** Frase curta em linguagem de cliente. */
  title: string;
  /** O que muda no dia a dia de quem usa. */
  detail: string;
  /** Detalhe técnico — aparece apenas no PDF da equipe. */
  tech?: string;
}

export interface Release {
  version: string;
  /** Data de publicação no formato ISO (YYYY-MM-DD). */
  date: string;
  /** Resumo de uma linha da liberação. */
  summary: string;
  items: ReleaseItem[];
}

export const KIND_LABEL: Record<ReleaseKind, string> = {
  novidade: 'Novidade',
  melhoria: 'Melhoria',
  correcao: 'Correção',
};

export const releases: Release[] = [
  {
    version: '1.12.0',
    date: '2026-12-10',
    summary: 'DRE com EBITDA e visão mês a mês, projeção de caixa de 13 semanas, CMV real e menu separado por área.',
    items: [
      { area: 'Relatórios', kind: 'novidade', title: 'EBITDA e Ponto de Equilíbrio no DRE', detail: 'O topo do DRE mostra o EBITDA (resultado da operação antes de juros, IOF e IRPJ) e quanto a empresa precisa faturar para cobrir as despesas fixas.', tech: 'dreInsights.ts dreIndicators; add-backs 4.2.02, 4.2.04, 2.3.03; sem novas linhas em dre_lines.' },
      { area: 'Relatórios', kind: 'novidade', title: 'DRE mês a mês', detail: 'O botão Mês a mês abre as mesmas linhas do DRE com uma coluna por mês e o total do período. CSV e PDF saem na visão escolhida.', tech: 'useDreReport monthValues; DreMonthlyTable; ?visao=mensal.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Novos nomes dos dois DREs', detail: 'O DRE principal passa a se chamar DRE & Fluxo Gerencial e o DRE Gerencial vira DRE Contábil (CPC 26). As linhas e os valores não mudaram.', tech: 'reportViews.ts; prompt da função kaikin.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Projeção de Caixa — 13 semanas', detail: 'Veja semana a semana o saldo previsto com as contas a pagar e a receber, a semana em que o caixa fica negativo e os prazos médios de recebimento, pagamento e estoque.', tech: 'treasury.ts buildTreasury/weeklyRunRate/cashCycle; somente leitura.' },
      { area: 'Geral', kind: 'novidade', title: 'CMV real × teórico e contagem de inventário', detail: 'Em Suprimentos › Estoque, compare o que as fichas técnicas previam consumir com o que realmente saiu do estoque no mês e registre a contagem física para ajustar os saldos.', tech: 'cmvRules.ts; contagem grava apenas movimentos de ajuste.' },
      { area: 'Geral', kind: 'novidade', title: 'Preço de transferência da fábrica para as lojas', detail: 'Em Transferências, veja quanto a fábrica entregou para cada loja no mês, pelo custo da ficha mais uma margem. É só informativo: não gera lançamentos nem altera o DRE.', tech: 'transferRules.ts transferPricing; TRANSFER_MARKUP_PCT provisório; ?margem=.' },
      { area: 'Geral', kind: 'melhoria', title: 'Fábrica & Operações dividida em quatro páginas', detail: 'Produção, Suprimentos & Estoque, Expedição & Logística e Vendas das lojas agora têm página e seção de menu próprias, com poucas abas cada. Links e favoritos antigos continuam funcionando.', tech: 'factoryAreas.ts; migrateLegacyUrl para /fabrica e abas que mudaram de área.' },
      { area: 'Geral', kind: 'melhoria', title: 'Funil de distribuição em Vendas & Comercial', detail: 'O Funil de distribuição saiu da Logística e fica junto de Vendas por canal e Análise de itens, mantendo os filtros de quem já tinha o link salvo.', tech: 'Aba funil na área vendas (/vendas-lojas/funil).' },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-12-09',
    summary: 'Compras, fichas técnicas, cartão com categoria sugerida, transferências para lojas e operação do iFood.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Compras & críticos e ordens de compra', detail: 'Veja os insumos abaixo do mínimo com a compra sugerida e gere a ordem de compra. Ao importar a nota do fornecedor e escolher a ordem, o estoque recebe as entradas e as parcelas vão para Contas a Pagar.', tech: 'purchase_orders/items; recebimento em FiscalInvoices por chave de acesso; OC não lança no financeiro.' },
      { area: 'Geral', kind: 'melhoria', title: 'Ordem de compra avulsa, com itens e aviso de atraso', detail: 'Crie uma ordem em branco, inclua qualquer insumo pela busca, cadastre um insumo novo ali mesmo e tire o que não vai comprar. Clique no número da ordem para ver os itens e acompanhe as entregas atrasadas.', tech: 'purchaseOrderRules.ts blankItem/addableIngredients/deliveryDelayDays.' },
      { area: 'Geral', kind: 'novidade', title: 'Visão geral das fichas técnicas', detail: 'Todos os produtos em uma tabela com rendimento, custo por cookie, custo da embalagem, preço e margem: verde a partir de 60%, amarelo entre 40% e 60% e vermelho abaixo de 40%.', tech: 'factoryRules.ts recipeCatalog/marginLevel; RecipeCatalog.tsx.' },
      { area: 'Geral', kind: 'novidade', title: 'Duplicar ficha técnica', detail: 'Copie rendimento, custos, perda e ingredientes de um sabor para outro que ainda não tem ingredientes.', tech: 'canReceiveCopy/recipeCopy; nunca sobrescreve ficha preenchida.' },
      { area: 'Lançamentos', kind: 'novidade', title: 'Fatura de cartão com categoria e unidade sugeridas', detail: 'As compras da fatura já chegam preenchidas pelas regras de conciliação e pelo histórico do mesmo estabelecimento. Nada é lançado sem você conferir e clicar em Lançar.', tech: 'cardSuggest.ts: planilha > regras > histórico.' },
      { area: 'Lançamentos', kind: 'novidade', title: 'Lembrar desta escolha no cartão', detail: 'Guarde a categoria escolhida para as próximas faturas. As regras criadas no cartão valem só para o cartão e não mudam as sugestões do extrato bancário.', tech: 'ofx_import_rules.origin (extrato/cartao); rulesForOrigin.' },
      { area: 'Conciliação Bancária', kind: 'correcao', title: 'Extrato importado sem linhas repetidas ou perdidas', detail: 'O sistema reconhece o que já foi importado pela data, valor e descrição de cada linha, e não mais pelo código do banco, que se repete entre os meses.', tech: 'ofxDedupe.ts; FITID com sufixo @data em colisão.' },
      { area: 'Geral', kind: 'novidade', title: 'Transferências da fábrica para as lojas', detail: 'Registre o pedido da loja, o despacho e o recebimento, com as diferenças entre o que foi enviado e o que chegou.', tech: 'store_transfers + RPC advance_store_transfer.' },
      { area: 'Geral', kind: 'novidade', title: 'Estoque de produtos prontos', detail: 'Saldo de cookies prontos na fábrica e em cada loja, atualizado ao concluir fornadas e a cada transferência.', tech: 'product_stock_movements; trigger receive_finished_batch_stock.' },
      { area: 'Geral', kind: 'novidade', title: 'Operação das lojas no iFood', detail: 'Consulte as lojas, veja a disponibilidade, pause e reabra a loja e ajuste os horários de funcionamento sem sair do sistema.', tech: 'Função ifood-merchant (Merchant API); nada gravado no banco.' },
      { area: 'Geral', kind: 'novidade', title: 'Integrar ao financeiro', detail: 'Lance os repasses semanais do iFood e as vendas de balcão e telefone da Saipos com um clique, sem contar a mesma receita duas vezes.', tech: 'ifood_payout_postings / saipos_sales_postings; ifood-financial-sync.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Análise de itens vendidos', detail: 'Curva ABC, os 10 mais vendidos e os sabores dos combos por loja e mês, com comparação ao longo do tempo.', tech: 'store_item_reports (informativo).' },
      { area: 'Acessos', kind: 'novidade', title: 'Perfil Consulta total', detail: 'Um perfil que enxerga tudo, mas não cria, altera nem exclui nada.', tech: 'Role consulta: políticas só de leitura + WriteVisibilityProvider.' },
      { area: 'Geral', kind: 'melhoria', title: 'Menu organizado por processos', detail: 'O menu agora segue a rotina: Financeiro, Vendas, Compras e Produção. No celular, o botão Menu abre a lista completa.', tech: 'AppSidebar.tsx.' },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-12-03',
    summary: 'Fábrica, entregadores, estoque, vendas por canal e busca de clientes por atividade.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Entregadores e acertos diários', detail: 'Cadastre motoboys com PIX, fixo por dia e valor por entrega, e acompanhe os acertos e o custo médio por entrega.', tech: 'delivery_couriers/delivery_runs; operacional, sem lançamentos.' },
      { area: 'Geral', kind: 'novidade', title: 'Código (SKU) nos produtos', detail: 'Cada produto pode ter um código único, com busca por código ou nome.', tech: 'Índice único em crm_products.code (ativos).' },
      { area: 'Geral', kind: 'novidade', title: 'Estoque de insumos e ficha técnica completa', detail: 'Ficha técnica com mão de obra, custos indiretos e perda esperada; estoque com alerta de compra, extrato e baixa automática ao concluir fornadas.', tech: 'factory_stock_movements (sem exclusão); stockRules.ts.' },
      { area: 'Geral', kind: 'novidade', title: 'Funil de distribuição e vendas por canal', detail: 'Acompanhe os pedidos da demanda ao faturamento e importe a planilha da Saipos para ver as vendas por loja e canal.', tech: 'store_sales (informativo, sem DRE).' },
      { area: 'Geral', kind: 'novidade', title: 'Buscar empresas por atividade (CNAE)', detail: 'No CRM, encontre empresas por tipo de atividade e cidade, com telefone, endereço e site.', tech: 'crm-discovery mode cnae via Google Places.' },
      { area: 'Lançamentos', kind: 'melhoria', title: 'Importação de fatura de cartão mais flexível', detail: 'Planilhas com colunas "Movimentação", "R$" ou descrição sem título agora são lidas.', tech: 'cardSheet.ts aliases.' },
      { area: 'Geral', kind: 'correcao', title: 'Custo das fornadas corrigido', detail: 'Quando a receita tem perda esperada, as perdas não são mais cobradas duas vezes no custo.', tech: 'recipeCost.perProducedUnit.' },
      { area: 'Geral', kind: 'correcao', title: 'Eventos arquivados', detail: 'Oportunidades ligadas a um evento arquivado voltam a poder ser salvas.', tech: 'canLinkEvent existingEventId.' },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-15',
    summary: 'CRM: eventos com painel de acompanhamento, contratos e propostas por pessoa.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Cadastro de eventos no CRM', detail: 'Cadastre data, horário, local, status e observações de cada evento e ligue as propostas a ele.', tech: 'crm_events + crm_opportunities.event_id; CrmEvents.tsx.' },
      { area: 'Geral', kind: 'novidade', title: 'Painel de eventos', detail: 'Veja total de eventos, próximos eventos, valor das propostas e valor ganho; cada evento mostra a soma das suas propostas (perdidas ficam fora). Não altera o financeiro.', tech: 'src/lib/eventDashboard.ts proposalTotalsByEvent.' },
      { area: 'Geral', kind: 'novidade', title: 'Contrato do evento em PDF', detail: 'Gere o contrato com contratante e contratado, valor, pagamento, escopo e assinaturas direto do evento.', tech: 'src/lib/contractPdf.ts + ContractDialog.tsx; sem gravação.' },
      { area: 'Geral', kind: 'melhoria', title: 'Proposta por pessoa', detail: 'A proposta começa com preço por pessoa; os produtos aparecem como itens inclusos. Condições definidas em cada evento.', tech: 'proposalMath.ts perPersonLine.' },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-13',
    summary: 'Manual de uso no sistema, novo topo com atalho de lançamento e conciliação mais visual.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Manual de uso dentro do sistema', detail: 'Novo item "Manual" no menu, com passo a passo para Operador de loja, Financeiro e Gerente, busca e botões que levam direto à tela certa.', tech: 'src/pages/Manual.tsx + src/data/manual.ts; rota /manual.' },
      { area: 'Geral', kind: 'melhoria', title: 'Novo topo com perfil e atalho', detail: 'O topo mostra suas iniciais, sua unidade e o botão "+ Lançamento", que abre direto o formulário de novo lançamento. Pelo menu do perfil você acessa o Manual e sai do sistema.', tech: 'HeaderUserMenu; /lancamentos?novo=1.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Barra de progresso da conciliação', detail: 'Quadro no topo com percentual conciliado, linhas conciliadas e pendentes; a barra fica verde ao chegar a 100%.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Cores nas linhas do extrato', detail: 'Verde para sugestão exata, turquesa para regra, azul para transferência própria e amarelo para pendente, com legenda.', tech: 'rowKind() em ClassicReconciliation; token --transfer.' },
    ],
  },
  {
    version: '1.7.3',
    date: '2026-11-12',
    summary: 'Romaneio de entrega em PDF na Fábrica e batimento de saldo no DRE.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Romaneio de entrega em PDF', detail: 'Em Fábrica › Sugestão de produção, o botão "Romaneio do dia" gera um PDF com os pedidos do dia escolhido, uma página por unidade ou loja, com produtos, caixas, cookies, campo de conferência, totais e assinaturas de expedição, motorista e recebimento.', tech: 'src/lib/romaneioPdf.ts (groupRomaneio + jsPDF/autoTable); pedidos pendente/em_producao/enviado com delivery_date do dia; somente leitura.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Batimento de saldo no DRE', detail: 'O DRE mostra um card comparando o saldo do extrato com o resultado do período e indica a diferença. Quando faltam saldos bancários exatos, o card avisa em vez de apontar desvio.', tech: 'DreBalanceCard + dreBalanceCheck.ts.' },
    ],
  },
  {
    version: '1.7.2',
    date: '2026-11-12',
    summary: 'Criação de regras diretamente na conciliação bancária para agilizar os próximos extratos.',
    items: [
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Salvar como regra na conciliação', detail: 'Ao criar um lançamento individual a partir do extrato, Administrador e Financeiro podem marcar "Salvar como regra para os próximos extratos" depois de escolher a categoria. A opção ainda não está disponível na criação em lote.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Texto sugerido e classificação reaproveitada', detail: 'O texto da regra é sugerido a partir da descrição do extrato e pode ser editado. A regra guarda categoria, unidade ou rateio e parceiro escolhidos, respeitando a conta e o tipo de movimentação: entrada ou saída.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Regras aplicadas às linhas pendentes', detail: 'Depois de salvar a regra, as linhas pendentes do extrato aberto são reclassificadas. Lançamentos antigos não são alterados.', tech: 'CreateFromStatementDialog e ruleFromEntry: criação de regra no fluxo individual, seguida de reaplicação às entradas pendentes; sem alteração retroativa de transações.' },
    ],
  },
  {
    version: '1.7.1',
    date: '2026-11-12',
    summary: 'Dashboard com resultado em destaque e atalhos de atenção; DRE com leitura mais fácil durante a rolagem.',
    items: [
      { area: 'Relatórios', kind: 'melhoria', title: 'Resultado do período em destaque', detail: 'O topo do Dashboard destaca o resultado do período e a margem, com cores diferentes para resultado positivo ou negativo.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Atalhos para pendências', detail: 'No Dashboard, acesse rapidamente as contas vencidas, as contas que vencem hoje e os lançamentos sem categoria quando houver pendências.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'DRE com cabeçalho e nomes das linhas fixos', detail: 'No DRE, os títulos das colunas permanecem visíveis durante a rolagem vertical, e os nomes das linhas ficam visíveis ao deslocar os valores para os lados.', tech: 'DreReport: cabeçalho sticky e primeira coluna fixa, com fundo próprio nas linhas e subtotais; cálculos inalterados.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Valores financeiros preservados', detail: 'Os ajustes são apenas de apresentação: não alteram lançamentos, classificações nem as fórmulas dos relatórios.' },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-04',
    summary: 'Chamados com respostas e imagens, melhorias no Dashboard e conexão de acesso preservada na publicação.',
    items: [
      { area: 'Acessos', kind: 'correcao', title: 'Conexão preservada ao publicar', detail: 'A publicação mantém a conexão com a base atual para evitar a tela em branco ao abrir o login.', tech: 'Valores públicos de conexão disponíveis na configuração de publicação; credenciais privadas não são incluídas.' },
      { area: 'Geral', kind: 'novidade', title: 'Central de chamados dentro do sistema', detail: 'Abra chamados pelo menu e acompanhe número, situação, responsável e última resposta sem sair do Let’s Finance.' },
      { area: 'Geral', kind: 'novidade', title: 'Imagens na abertura e nas respostas', detail: 'Anexe até 3 imagens de até 5 MB ao abrir ou responder um chamado, com prévia e opção de remover antes de enviar.', tech: 'Bucket privado attachments com links temporários; validação compartilhada de imagens.' },
      { area: 'Geral', kind: 'melhoria', title: 'Avisos quando a central não responde', detail: 'A tela de chamados mostra avisos de indisponibilidade e o motivo de uma resposta recusada, sem deixar a página em branco.' },
      { area: 'Geral', kind: 'novidade', title: 'Chamados automáticos em falhas de importação', detail: 'Falhas nas importações integradas ao suporte podem abrir um chamado automaticamente, evitando repetir o mesmo erro no mesmo dia.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Resultado por unidade no Dashboard', detail: 'Compare receitas, despesas, resultado e margem de cada unidade no período escolhido.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Previsão de caixa', detail: 'Veja contas vencidas e entradas, saídas e saldo previstos para os próximos 7, 15 e 30 dias. A previsão se atualiza periodicamente e ao retornar à tela.' },
      { area: 'Geral', kind: 'melhoria', title: 'Menu recolhível', detail: 'Recolha o menu para deixar só os ícones e expanda novamente quando precisar.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Reconhecimento automático de repasses iFood', detail: 'Ao importar ou reprocessar o extrato, um crédito identificado como iFood pode confirmar o repasse já lançado quando valor e data correspondem e existe uma única opção. Casos ambíguos continuam para conferência.', tech: 'ifoodAutoMatch: líquido com tolerância de R$ 0,01, janela de até 21 dias e correspondência única; baixa conjunta de receita e despesas.' },
      { area: 'Geral', kind: 'correcao', title: 'Perguntas longas não bloqueiam o Kaikin', detail: 'Uma pergunta acima de 4.000 caracteres é recusada, mas não impede o envio das próximas perguntas curtas.' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-27',
    summary: 'Cadastro de lojas iFood, importação da planilha do Portal e lançamento semanal dos repasses.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Lojas iFood nas Configurações', detail: 'Cadastre cada loja do iFood com Merchant ID e unidade. Com a loja escolhida na tela iFood, aparece o botão de importar planilha.', tech: 'IfoodStoresSettings sobre ifood_stores.' },
      { area: 'Geral', kind: 'novidade', title: 'Importar planilha do Portal iFood', detail: 'Importe a planilha financeira do Portal do Parceiro; reimportar a mesma planilha atualiza sem duplicar.', tech: 'ifoodSheet.ts / IfoodSheetImport.' },
      { area: 'Geral', kind: 'novidade', title: 'Botão Lançar no repasse semanal', detail: 'Cada semana importada pode ser lançada: cria a receita bruta e as taxas do iFood como pendentes em Lançamentos e atualiza o painel de rentabilidade. A baixa acontece na conciliação bancária.', tech: 'ifood_payout_postings; ofxSettle.ts.' },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-10-24',
    summary: 'Menu Fábrica & Operações, rotina completa do pedido corporativo até a entrega e painel de fornadas com custo real.',
    items: [
      { area: 'Geral', kind: 'melhoria', title: 'Menu Fábrica & Operações', detail: 'Distribuição & pedidos e Produtos saíram do CRM e agora ficam na Fábrica, junto com Sugestão de produção, Fichas técnicas e Ingredientes. O CRM ficou só com a parte comercial. Os links antigos levam para a nova página.', tech: 'Rotas /fabrica/:tab; redirects de /crm/pedidos e /crm/produtos.' },
      { area: 'Geral', kind: 'novidade', title: 'Do CRM para a fábrica em um clique', detail: 'Oportunidade ganha ganha o botão "Enviar à fábrica", que cria o pedido com cliente, data de entrega e condição de pagamento. Cada oportunidade gera um só pedido.', tech: 'crm_orders.opportunity_id (único).' },
      { area: 'Geral', kind: 'novidade', title: 'Prazo de entrega e etapas do pedido', detail: 'Cada pedido mostra se está atrasado, é para hoje ou em quantos dias, e avança por Produzir → Marcar enviado → Faturar.', tech: 'deliveryDeadline em crmRules.ts.' },
      { area: 'Geral', kind: 'novidade', title: 'Pedidos entram na fornada', detail: 'A Sugestão de produção soma os pedidos com entrega nos próximos 2 dias à previsão das lojas e calcula produção e ingredientes. O botão "Iniciar produção" coloca os pedidos em produção.', tech: 'ordersDemand em factoryRules.ts.' },
      { area: 'Geral', kind: 'novidade', title: 'Painel de fornadas', detail: 'Nova aba Fornadas com o que já foi produzido: situação, cookies bons, perdas, custo previsto e custo real, além de totais e custo por cookie no período.', tech: 'factory_batches; batchRealCost e batchesSummary.' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-10-24',
    summary: 'Gestão Empresarial, clientes e produtos no CRM, pedidos com produtos, Fábrica e iFood ligado ao financeiro.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'Menu Gestão Empresarial', detail: 'Novo grupo no menu com Contas a Pagar, Contas a Receber e Importação de Notas (leitura de XML de NF-e/NFC-e, com pré-visualização).', tech: 'src/lib/nfeParser.ts; src/pages/FiscalInvoices.tsx.' },
      { area: 'Geral', kind: 'novidade', title: 'Clientes e Produtos no CRM', detail: 'Abas Clientes (com responsável, endereço de entrega e condição de pagamento) e Produtos (cada tipo de cookie com embalagem, cookies por embalagem e preço).', tech: 'crm_products; status "cliente" em crm_companies.' },
      { area: 'Geral', kind: 'novidade', title: 'Pedidos com produtos', detail: 'Nos pedidos de distribuição, escolha os cookies e as quantidades: caixas, cookies e total são calculados sozinhos, com custo de fábrica e margem. Só é possível faturar pedido com produtos.', tech: 'crm_order_items; orderLinesTotals em factoryRules.ts.' },
      { area: 'Geral', kind: 'novidade', title: 'Fábrica: ficha técnica e produção', detail: 'Cadastro de ingredientes, ficha técnica com custo por cookie e por embalagem, e sugestão de produção por unidade com lista de ingredientes a comprar.', tech: 'factory_ingredients/recipes/recipe_items/forecasts; src/pages/Factory.tsx.' },
      { area: 'Geral', kind: 'novidade', title: 'iFood: rentabilidade e repasses semanais', detail: 'Tela iFood com os 5 indicadores (faturamento, descontos, motoqueiro, produto, líquido) e repasses semanais conferidos com o extrato. Admin e Financeiro podem lançar cada semana no Contas a Receber.', tech: 'ifoodProfit.ts; ifood_payout_postings (bruto + despesas pendentes).' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Baixa automática na conciliação', detail: 'Ao vincular uma linha do extrato a uma conta pendente, ela passa a recebida/paga na data e conta do extrato. No repasse iFood, as despesas recebem baixa junto. Ao desvincular, volta para pendente.', tech: 'src/lib/ofxSettle.ts com marcador [baixa pela conciliação].' },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-10-18',
    summary: 'Novo módulo CRM comercial, busca de empresas, PDFs mais legíveis e DRE contábil mais completo.',
    items: [
      { area: 'Geral', kind: 'novidade', title: 'CRM comercial', detail: 'Nova área CRM com Minha agenda, Leads e empresas, Funil de oportunidades e ficha de cada empresa com contatos, oportunidades e histórico. Foco em vendas corporativas e coffee breaks. Nada do CRM entra no financeiro.', tech: 'Tabelas crm_companies/contacts/opportunities/activities com RLS (crm_can_access), arquivamento em vez de exclusão; src/pages/Crm.tsx.' },
      { area: 'Geral', kind: 'novidade', title: 'Busca de empresas por CNPJ e localização', detail: 'No CRM, busque empresas pelo CNPJ ou por região no Google Maps e adicione as escolhidas direto na lista de empresas, sem duplicar cadastros.', tech: 'Função crm-discovery (Google Places limitado a 20 resultados, consulta CNPJ única); external_id por carteira.' },
      { area: 'Acessos', kind: 'melhoria', title: 'Acesso ao CRM por perfil', detail: 'Administradores veem tudo; gerentes veem as unidades deles; vendedores veem só a própria carteira.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'PDF com letras maiores e completo', detail: 'Os PDFs do DRE, Fluxo de Caixa e conciliação saem com texto legível, cabeçalho em cada página e incluem também os quadros de totais e gráficos.', tech: 'exportPdf com jspdf-autotable + captura html2canvas do conteúdo fora das tabelas.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'DRE contábil mais correto', detail: 'Matéria-Prima e Embalagens passam a aparecer em Custo das Mercadorias Vendidas e IRPJ em IR e CSLL. Novas categorias Depreciação e CSLL.', tech: 'Somente dre_line_contabil_id; DRE gerencial inalterado.' },
      { area: 'Lançamentos', kind: 'novidade', title: 'Tela Depreciação e CSLL', detail: 'Tela própria para registrar lançamentos de Depreciação e CSLL com a categoria já escolhida.' },
    ],
  },
  {
    version: '1.2.8',
    date: '2026-10-09',
    summary: 'Totais do DRE seguem a configuração das linhas.',
    items: [
      { area: 'Relatórios', kind: 'melhoria', title: 'Totais do DRE pela configuração das linhas', detail: 'Resultado Bruto, Superávit e Fluxo de Caixa Retido agora seguem a fórmula de cada linha, a mesma no DRE, no DRE Comparativo e no DRE Gerencial. Os valores não mudam: julho continua R$ 33.277,29.', tech: 'src/lib/dreTotals.ts (fórmula > filhos > regra antiga > valor×sinal); fórmulas 1+2, 3+4, 5+5.1+6+7 em dre_lines; suíte T1–T20.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Aviso de fórmula em círculo', detail: 'Se uma linha do DRE passar a somar a si mesma, o sistema avisa e zera a linha, em vez de travar.' },
    ],
  },
  {
    version: '1.2.7',
    date: '2026-10-09',
    summary: 'DRE respeita os rateios entre unidades em todos os meses.',
    items: [
      { area: 'Relatórios', kind: 'correcao', title: 'Rateio entre unidades respeitado no DRE', detail: 'Em meses com muitos lançamentos, o DRE, o DRE Comparativo e o DRE Gerencial mostravam o lançamento rateado inteiro na unidade principal. Agora cada unidade recebe a sua parte. O total consolidado não muda.', tech: 'fetchAllocationsFor em lotes de 150 + erro visível.' },
      { area: 'Lançamentos', kind: 'correcao', title: 'Filtro por unidade mais estável', detail: 'O filtro por unidade na lista de Lançamentos não falha mais quando a unidade tem muitos lançamentos rateados.', tech: 'id.in só com rateios de outra unidade principal no período; teto de 150.' },
    ],
  },
  {
    version: '1.2.6',
    date: '2026-10-08',
    summary: 'Lista de Lançamentos mostra o rateio por unidade.',
    items: [
      { area: 'Lançamentos', kind: 'correcao', title: 'Filtro por unidade mostra só a parte do rateio', detail: 'Ao filtrar por uma unidade, o lançamento rateado aparece com a parte dessa unidade (ex.: R$ 2.640,32 de um total de R$ 5.280,65), e os totais do topo somam só essa parte.', tech: 'useTransactions: allocIds por unidade + unitShare na lista e em sumAllPages.' },
      { area: 'Lançamentos', kind: 'melhoria', title: 'Divisão por unidade embaixo de cada rateio', detail: 'Todo lançamento rateado mostra embaixo a divisão, como "Café R$ 2.640,32 · Boulevard R$ 2.640,32", mesmo sem filtro.', tech: 'TransactionRow.split carregado de transaction_allocations em lotes de 150.' },
    ],
  },
  {
    version: '1.2.5',
    date: '2026-10-08',
    summary: 'Dashboard por competência, mais detalhes no DRE, estorno marcado, datas do cartão e rateio das regras corrigido.',
    items: [
      { area: 'Relatórios', kind: 'novidade', title: 'Dashboard por competência', detail: 'O Dashboard abre pelo mês de competência, igual ao DRE. Dá para trocar para "por caixa" quando quiser ver o que foi pago.', tech: 'dashboard_summary_comp + dash_*_comp; regime na URL (padrão competência).' },
      { area: 'Relatórios', kind: 'novidade', title: 'Ver os lançamentos de cada linha do DRE', detail: 'Cada linha com valor tem um ícone que abre os lançamentos que formam aquele número.', tech: 'lineItems em useDreReport.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Lançamentos fora do DRE e sem unidade aparecem listados', detail: 'Os avisos do DRE agora mostram quais lançamentos estão sem linha de DRE ou sem unidade, com link para abrir cada um.', tech: 'outOfDreItems / unallocItems.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Nova linha "Venda Produtos para Lojas Próprias"', detail: 'Linha 1.1.10 criada no DRE. Ligue a categoria em Configurações → Categorias.' },
      { area: 'Lançamentos', kind: 'novidade', title: 'Marcador "É estorno"', detail: 'Um estorno (por exemplo, de salário) abate o valor da mesma linha no DRE e aparece identificado como estorno.', tech: 'transactions.is_reversal; txValue nega o valor.' },
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Cartão: data do lançamento e competência', detail: 'Na importação do cartão você informa a data do lançamento (pagamento da fatura) e o mês de competência em que o valor vale no DRE. A data da compra fica guardada.', tech: 'card_statement_entries.launch_date / competence_date; RPC create_transaction_from_card_entry.' },
      { area: 'Conciliação Bancária', kind: 'correcao', title: 'Rateio das regras respeitado ao criar lançamento', detail: 'Ao criar um lançamento a partir do extrato, o rateio entre unidades definido na regra é aplicado e mostrado na tela. Se escolher uma unidade, tudo vai para ela.', tech: 'confirmCreate mantém ruleAllocations quando unit_id vazio.' },
    ],
  },
  {
    version: '1.2.4',
    date: '2026-10-07',
    summary: 'Dashboard mais rápido e confiável, nova tela de pré-lançamento do cartão e salvamento seguro de lançamentos.',
    items: [
      { area: 'Relatórios', kind: 'melhoria', title: 'Dashboard mais rápido e confiável',
        detail: 'Os números do Dashboard agora vêm calculados de uma vez e batem com os relatórios. Se algo falhar, o sistema avisa em vez de mostrar zeros.',
        tech: 'Função dashboard_summary (SQL 11a–11g) substitui as consultas paginadas do hook useDashboard; erro PGRST202 orienta aplicar a migração 20261008120000.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Dashboard com filtros na URL e detalhe dos cartões',
        detail: 'Período, unidade e frente ficam no endereço da página (dá para compartilhar o link). Clicar num cartão abre os lançamentos que o compõem.',
        tech: 'useSearchParams em Dashboard.tsx; drill-down para /lancamentos com filtro regime=caixa|dashboard.' },
      { area: 'Relatórios', kind: 'melhoria', title: 'Resultado, variação colorida e botão Atualizar',
        detail: 'Novo cartão Resultado com margem %, variações verdes/vermelhas, eixo do gráfico compacto e horário da última atualização com botão Atualizar.' },
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Nova tela de pré-lançamento do cartão',
        detail: 'Confira as linhas do cartão antes de lançar, com cabeçalho e rodapé fixos e a lista rolando no meio. Botão Lançar cria os lançamentos conciliados.',
        tech: 'Funções create_transaction_from_entries / create_transaction_from_card_entry (SQL 07/08).' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Marcar e desmarcar todas ao lançar linhas do extrato',
        detail: 'Na janela Lançar linhas do extrato há caixa no cabeçalho e botões Marcar todas / Desmarcar todas (linhas com possível duplicidade ficam de fora).' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Desvincular só exclui o que o extrato criou',
        detail: 'Ao desvincular e excluir, apenas lançamentos criados a partir do extrato são removidos; lançamentos que já existiam são preservados, e meses fechados são respeitados.',
        tech: 'Função unlink_statement_entries (SQL 10).' },
      { area: 'Lançamentos', kind: 'correcao', title: 'Salvar e excluir lançamentos sem deixar pela metade',
        detail: 'Criar, editar e excluir lançamentos (com rateio e parcelas) agora acontece tudo ou nada, evitando lançamentos incompletos.',
        tech: 'Funções create_transactions_with_allocations, update_transaction_with_allocations, delete_transaction_with_children (SQL 09).' },
    ],
  },
  {
    version: '1.2.3',
    date: '2026-10-07',
    summary: 'Ajustes na conciliação bancária: desvincular exclui o lançamento, busca por valor e revisão editável.',
    items: [
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Desvincular exclui o lançamento',
        detail: 'Ao desvincular, o lançamento ligado é excluído (ou você escolhe só desvincular). Em mês fechado nada é apagado.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Filtros lembrados',
        detail: 'Conta, período, status, visão e busca voltam como estavam ao reabrir a tela.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Lançar automaticamente revisado',
        detail: 'Traz as linhas selecionadas, mostra possíveis duplicidades desmarcadas, colunas editáveis e texto completo.' },
      { area: 'Conciliação Bancária', kind: 'correcao', title: 'Total da seleção corrigido',
        detail: 'O total ao lado de Criar lançamento soma só as linhas do extrato marcadas e zera ao trocar de conta ou período.' },
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Percentual conciliado e busca por valor',
        detail: 'Barra de % conciliado e busca no extrato por descrição ou valor.' },
    ],
  },
  {
    version: '1.2.2',
    date: '2026-09-24',
    summary: 'Divisão padrão por categoria, 50 regras de conciliação e fluxo de caixa por unidade.',
    items: [
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Divisão padrão por categoria',
        detail: 'Em Regras de Conciliação, a aba "Divisão por categoria" define como uma despesa é dividida entre as unidades quando nenhuma unidade é escolhida.',
        tech: 'Tabela category_split_rules (categoria + conta opcional); aplicada em useOfxImport só sem unidade e sem rateio.' },
      { area: 'Conciliação Bancária', kind: 'novidade', title: 'Nova regra simples',
        detail: 'Botão para criar uma regra em poucos passos: texto, categoria e unidade ou divisão.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: '50 regras de conciliação',
        detail: 'Entraram regras para Receita Federal, Hapvida, CPFL e água por conta, Stone, Pix, contabilidade, jurídico e outras.',
        tech: 'Upsert por id de 50 regras (37 atualizadas, 13 novas).' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Lançar pelas regras restrito',
        detail: 'Só Administrador e Financeiro veem o botão. Tarifas iguais em dias próximos não são tratadas como repetidas.' },
      { area: 'Relatórios', kind: 'novidade', title: 'Fluxo de Caixa por Unidade',
        detail: 'Unidades lado a lado e evolução mês a mês, realizado e previsto, com rateios aplicados.' },
      { area: 'Lançamentos', kind: 'melhoria', title: 'Importação CSV com coluna Unidade',
        detail: 'Uma unidade vai direto; duas ou mais dividem o valor igualmente.' },
    ],
  },
  {
    version: '1.2.1',
    date: '2026-09-24',
    summary: 'Ajustes pedidos pelo cliente na conciliação bancária.',
    items: [
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Data no fim do histórico é ignorada',
        detail: 'Históricos como "... 04/09" agora casam com o lançamento mesmo com a data colada pelo banco.',
        tech: 'stripDateSuffix em ofxMatch.ts no vínculo por descrição.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Sem sugestão de novas regras',
        detail: 'O quadro "Nomes repetidos sem regra" foi ocultado.',
        tech: 'SuggestedRulesPanel desativado em OfxImportSettings.' },
      { area: 'Conciliação Bancária', kind: 'melhoria', title: 'Lançar pelas regras com conferência',
        detail: 'Tarifas, antecipações, telefone, contabilidade e similares vêm marcados; o restante (ex.: Pix por nome) vem desmarcado para conferir.',
        tech: 'isSafeRule em AutoPostDialog.' },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-09-20',
    summary:
      'Regras de conciliação avançadas com rateio e simulação, lançamento em lote pelas regras, conciliação de cartão e assistente com histórico.',
    items: [
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Regras mais espertas',
        detail:
          'Uma regra pode valer só para uma conta, ignorar textos específicos, valer apenas dentro de uma faixa de valor, usar a unidade da própria conta do extrato e já dividir o valor entre unidades ou frentes.',
        tech:
          'Colunas account_id, exclude_pattern, min_amount, max_amount, use_statement_unit e allocations em ofx_import_rules; accounts.default_unit_id.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Simulação antes de conciliar',
        detail:
          'Uma aba mostra qual regra cairia em cada linha do extrato, com o rateio sugerido, antes de gravar qualquer coisa.',
        tech: 'RuleSimulationPanel.tsx sobre as linhas pendentes.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Lançar pelas regras',
        detail:
          'Um botão junta as linhas já classificadas, abre uma conferência item a item e grava os lançamentos de uma vez, com trava contra duplicidade.',
        tech: 'AutoPostDialog.tsx; trava por descrição + valor + 5 dias na mesma conta.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'melhoria',
        title: 'Nomes repetidos sem regra',
        detail:
          'Um quadro aponta os nomes que se repetem nas pendências, com quantidade e total, e oferece criar a regra na hora.',
        tech: 'SuggestedRulesPanel.tsx.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Conciliação de cartão',
        detail:
          'Importação da fatura em Excel ou CSV, sem repetir linhas já importadas, com escolha de unidade, frente, categoria e forma de pagamento.',
        tech: 'Rota /conciliacao/cartao; tabela card_statement_entries com row_hash único.',
      },
      {
        area: 'Geral',
        kind: 'melhoria',
        title: 'Assistente com histórico',
        detail:
          'O Kaikin guarda as conversas de cada usuário e responde com base nos dados reais do sistema.',
        tech: 'Tabela kaikin_messages com acesso restrito ao próprio usuário; hook useKaikinHistory.',
      },
      {
        area: 'Acessos',
        kind: 'melhoria',
        title: 'Conciliação só para Admin e Financeiro',
        detail:
          'Consultar continua liberado para todos, mas incluir, alterar e excluir dados de conciliação e regras passa a ser exclusivo dos perfis Admin e Financeiro.',
        tech: 'Políticas de escrita com has_role(admin|financeiro) em bank_statement_entries, card_statement_entries e ofx_import_rules.',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-08-31',
    summary:
      'Conciliação bancária muito mais automática, DRE gerencial com margens e um canal oficial de novidades.',
    items: [
      {
        area: 'Geral',
        kind: 'novidade',
        title: 'Tela de Novidades',
        detail:
          'Agora existe um espaço no sistema que mostra tudo o que mudou em cada liberação, em linguagem simples. Também é possível baixar o documento em PDF.',
        tech:
          'Rota /novidades, dados em src/data/releases.ts, PDF gerado por src/lib/releaseNotesPdf.ts (jsPDF, texto vetorial, inclui seção técnica).',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Vínculo automático quando data, descrição e valor batem',
        detail:
          'Ao importar o extrato, as linhas idênticas a um lançamento já existente são vinculadas sozinhas — sem conciliar por conta própria. Você só confere.',
        tech:
          'matchByDescription/pairDuplicates em src/lib/ofxMatch.ts exigem igualdade estrita de data, valor e descrição normalizada; pareamento 1:1 reserva um lançamento por linha duplicada.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Aviso de similaridade',
        detail:
          'Quando só parte das informações coincide (por exemplo, valor e descrição, mas data diferente), a linha ganha um ícone de similaridade e fica aguardando sua decisão.',
        tech: 'Badge "similar" derivada do resultado de match sem igualdade total; nunca entra em pickAutoLinkable.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Criação de lançamentos em lote e agrupada',
        detail:
          'Selecione várias linhas do extrato e crie tudo de uma vez com conta, unidade, frente, categoria e parceiro em comum — ou junte as linhas em um único lançamento com o valor total.',
        tech: 'src/components/ofx/BulkCreateDialog.tsx + createGrouped em src/hooks/useOfxImport.ts (soma valores, usa a data mais recente e vincula todas as linhas).',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Visão em painéis (clássica)',
        detail:
          'Extrato de um lado, lançamentos pendentes do outro, com ordenação por data e valor e painel de detalhes embaixo.',
        tech: 'src/components/ofx/ClassicReconciliation.tsx, alternância Lista/Painéis em OfxImportSettings.tsx.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Regras de Conciliação como menu próprio',
        detail:
          'As regras por texto do extrato saíram da tela de conciliação e ganharam menu próprio, com cadastro, edição, exclusão e uma aba de simulação para testar antes de aplicar.',
        tech: 'src/pages/ReconciliationRules.tsx (rota /conciliacao/regras) e src/components/ofx/RuleSimulationPanel.tsx (dry-run sobre arquivo OFX).',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'melhoria',
        title: 'Reprocessar arquivo e revalidar importados',
        detail:
          'Dá para reaplicar as regras novas em um arquivo já importado, sem recomeçar, e revalidar os registros antigos com as regras atuais. Suas decisões manuais são preservadas.',
        tech: 'Funções de reprocessamento/revalidação em useOfxImport.ts; decisões com decided_by/decided_at não são sobrescritas.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'melhoria',
        title: 'Desfazer conciliação',
        detail:
          'É possível excluir o vínculo de uma linha ou de várias de uma vez, voltando o registro para pendente sem apagar o lançamento.',
        tech: 'unlinkMany em useOfxImport.ts: status volta a "pendente" e transaction_id é limpo.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'melhoria',
        title: 'Alerta de lançamento já existente e conferência de duplicados',
        detail:
          'Linhas que já têm lançamento equivalente aparecem sinalizadas e ficam fora da criação em lote. Um painel mostra como o sistema distribuiu linhas idênticas entre os lançamentos.',
        tech: 'Janela de ±35 dias com texto normalizado; src/components/ofx/DuplicatePairingPanel.tsx e suíte src/test/ofxPairing.test.ts (15 cenários).',
      },
      {
        area: 'Relatórios',
        kind: 'novidade',
        title: 'DRE Gerencial com margens e EBITDA',
        detail:
          'Nova visão com cartões de margem (bruta, operacional, líquida) e EBITDA, além da tabela hierárquica — sem mexer no DRE que você já usa.',
        tech: 'src/hooks/useDreGerencial.ts (motor de fórmulas por linha) + src/components/reports/DreGerencial.tsx; camada paralela usando dre_lines.formula/view_scope.',
      },
      {
        area: 'Relatórios',
        kind: 'melhoria',
        title: 'Pró-labore depois do resultado líquido',
        detail:
          'A linha de Honorários da Diretoria passou a aparecer após o resultado líquido, sem afetar o resultado operacional.',
        tech: 'Grupo 5.1 excluído dos subtotais operacionais em useDreReport.ts e mantido no caixa retido.',
      },
      {
        area: 'Acessos',
        kind: 'melhoria',
        title: 'Usuários de homologação',
        detail: 'Criados acessos de teste para validação do sistema em ambiente separado da produção.',
        tech: 'Edge function create-test-user + inserção manual em profiles/user_roles (perfil admin).',
      },
    ],
  },
  {
    version: '1.0.1',
    date: '2026-08-27',
    summary: 'Totais de lançamentos corrigidos e primeiro relatório do período na conciliação.',
    items: [
      {
        area: 'Lançamentos',
        kind: 'correcao',
        title: 'Totais consideram todos os lançamentos do filtro',
        detail:
          'Receitas, despesas e saldo passam a somar todos os lançamentos do período filtrado, e não apenas os primeiros exibidos. Cancelados ficam fora dos totais.',
        tech: 'Agregação no banco em vez de soma no cliente (limite de 1.000 linhas); ordenação com desempate por id.',
      },
      {
        area: 'Lançamentos',
        kind: 'melhoria',
        title: 'Aviso de recorte da lista',
        detail: 'A tela avisa quando você está vendo apenas parte dos lançamentos do período.',
      },
      {
        area: 'Conciliação Bancária',
        kind: 'novidade',
        title: 'Relatório do período',
        detail:
          'Resumo de importadas, vinculadas, criadas, ignoradas e taxa de cobertura, com exportação das pendências em CSV e PDF.',
        tech: 'src/components/ofx/OfxPeriodReport.tsx.',
      },
      {
        area: 'Geral',
        kind: 'melhoria',
        title: 'Identificação do ambiente de homologação',
        detail: 'Faixa no topo indicando quando você está no ambiente de testes.',
        tech: 'detectEnv/IS_HOMOLOG em src/lib/appEnv.ts.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-08-01',
    summary: 'Versão base do Let\u2019s Finance.',
    items: [
      {
        area: 'Geral',
        kind: 'novidade',
        title: 'Sistema em operação',
        detail:
          'Dashboard, Lançamentos, Contas a Pagar/Receber, DRE, Fluxo de Caixa, Reconciliação, Conferência de lançamentos, Conciliação Bancária (OFX) e assistente Kaikin.',
      },
    ],
  },
];

export const latestRelease = releases[0];

export function formatReleaseDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
