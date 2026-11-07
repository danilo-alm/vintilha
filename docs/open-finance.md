# Open Finance e Polp

Detalha RF-16 e RF-17. A Polp foi escolhida como provedora de Open Finance do Vintilha pela API v2 baseada em Celcoin. O adaptador e o fluxo de consentimento, prévia/associação, confirmação e sincronização estão implementados para sandbox. Não foram feitas chamadas externas nesta tarefa: todas as verificações usam dados sintéticos e servidor falso em loopback. Desenvolvimento/homologação sintética usam exclusivamente sandbox; nenhuma conexão real está autorizada nesta etapa.

A integração usa a porta interna `OpenFinanceConnector` de `src/modules/open-finance/ports.ts`; chamadas Polp ficam no adaptador. Domínio, web e worker não acessam API externa diretamente. Cada vínculo, importação e tarefa preserva contexto de tenant e proteção dos dados. A seleção `sandbox`/`production` ocorre no bootstrap por configuração fechada do servidor, com credenciais distintas e sem opção controlável pelo cliente ou fallback silencioso. Testes automatizados usam servidor falso em loopback, não a internet. Ver [arquitetura](arquitetura-tecnica.md) e [segurança](seguranca-multitenant.md).

## Provedor e sandbox

Consulta da documentação oficial da [API v2/Celcoin](https://polp.com.br/docs/celcoin) em **07/11/2026**. O sandbox em `/api/v2/sandbox` gera dados fictícios sem plano ativo ou cobrança, já autoriza consentimentos de teste e simula recursos e webhooks; ele não autentica usuário em banco nem valida cobertura real. Sandbox e produção são isolados e um ID de um ambiente responde 404 no outro. A v2 é descrita pela documentação como recém-liberada, com possibilidade de erros pontuais. A [API legada baseada em Pluggy](https://polp.com.br/docs) está marcada como descontinuada em 28/11/2026; não iniciar integração nova nela.

As fontes comerciais publicam plano Starter de R$ 159/mês mais consentimentos ativos. Faixas e regras podem mudar; confirmar custo com a Polp para a frequência de sincronização pretendida antes de ativar produção. Os termos informam uso de parceiros regulados, incluindo Celcoin; revisar contrato, DPA, SLA e subprocessadores antes de processar dados reais.

Contrato de configuração implementado: `POLP_MODE=sandbox|production`, selecionado apenas no servidor; `POLP_SANDBOX_CLIENT_ID`/`POLP_SANDBOX_CLIENT_SECRET` separados de `POLP_PRODUCTION_CLIENT_ID`/`POLP_PRODUCTION_CLIENT_SECRET`. O bootstrap web/worker lê esse contrato. Em dev/homologação, somente sandbox poderá ser selecionado. `production` é reconhecido, mas recusado incondicionalmente nesta etapa, mesmo com credenciais; não existe flag para antecipar o aceite. Modo omitido usa sandbox. Credencial sandbox ausente mantém o restante do aplicativo utilizável, com conector não configurado. Não expor segredos ou URLs do provedor ao navegador.

## RF-16 — Configurar e vincular

1. Explicar o que ficará armazenado na instalação e quais serviços externos participarão.
2. No desenvolvimento, criar consentimentos de teste pela rota sandbox com dados fictícios; não pedir conta bancária real para validar a integração.
3. Em uma futura ativação real, orientar conexão pelo fluxo regulado hospedado pelo provedor/banco. Exibir e versionar os termos, finalidades, produtos e informações do consentimento conforme os requisitos atuais de Polp/Celcoin.
4. Permitir registrar credenciais no ambiente seguro do servidor; apresentar somente situação e identificação mascarada na interface.
5. Exibir as contas e cartões efetivamente disponíveis e permitir escolher quais acompanhar.
6. Vincular conta local existente ou criar uma nova, com instituição, moeda, apelido, período disponível e saldo inicial revisados.
7. Mostrar resultado da primeira importação e encaminhar inconsistências à fila de revisão.

Contas manuais não devem ser limitadas pelo número de consentimentos externos.

## Identidade e cobertura

- Manter vínculo entre instituição real, consentimento externo, conta local, cartão e produto. O provedor não substitui a identidade da instituição financeira.
- Confirmar os campos de instituição de origem e metadados visuais retornados pela API Polp; se faltarem, permitir associação manual ao catálogo local.
- Selecionar produtos e registros realmente disponíveis; não prometer investimentos, limites, faturas ou parcelas para todas as instituições.
- A documentação Polp v2 inclui endpoints de posições e transações de investimentos; validar disponibilidade por conector/instituição no runtime antes de prometer cobertura. Cadastro manual e cotação de mercado são independentes dessa cobertura; ver [avaliação de investimentos](investimentos.md).
- Mostrar a primeira e a última data de dados obtidos; preservar histórico anterior importado manualmente.
- Suporte visual no catálogo e suporte de conexão são informações independentes.
- O tracker não deve solicitar nem armazenar a senha de acesso ao banco. As autorizações são feitas nos fluxos do provedor/banco.

## RF-17 — Sincronização e resiliência

- Buscar dados novos em segundo plano mesmo com a interface fechada. A periodicidade respeita limites e plano contratado; não prometer atualização em tempo real.
- Webhook é uma opção de aviso externo; deve existir alternativa de consulta periódica para instalações sem endpoint público. Mecanismo e implantação serão discutidos depois.
- Distinguir horário da consulta à API de horário da última atualização financeira, quando conhecido. Uma consulta bem-sucedida pode retornar os mesmos dados.
- A ação de atualizar a interface pode buscar o espelho disponível na API; o texto deve esclarecer quando não é possível forçar nova coleta bancária.
- Repetir consulta, webhook ou lote sem duplicar lançamentos ou destruir correções manuais.
- Reprocessar falhas parciais e retomar paginação sem considerar uma consulta incompleta como histórico integral.
- Associar pendências que se tornaram efetivadas e preservar mudanças relevantes de origem.
- Em reconexões, oferecer vínculo com a conta anterior, revisar identificadores externos e reconciliar o histórico. Não assumir que o item conservará seu ID.
- Ausência de dados em uma resposta não autoriza apagar contas, zerar saldos ou eliminar histórico. Investigar autorização, falha, filtro, paginação e cobertura.
- Distinguir remoção confirmada pela origem de ausência temporária. Alterações relevantes devem ser revisáveis.
- Guardar proveniência, data de consulta e período importado; dados de diagnóstico devem ser minimizados e não expor segredos.

## Estados apresentados ao usuário

Os rótulos abaixo são estados do produto, não uma reprodução literal de todos os estados da API.

| Estado | O que mostrar | Ação disponível |
| --- | --- | --- |
| Não configurado | Estado do provedor e ambiente configurado; em desenvolvimento, credencial de sandbox ausente. | Configurar integração no servidor. |
| Importando | Contas encontradas, progresso e dados ainda parciais. | Acompanhar; consultar dados já disponíveis com aviso. |
| Atualizado | Data da origem, quando conhecida, e última consulta local. | Ver conta, revisar dados, consultar espelho. |
| Parcial/desatualizado | Instituição/produto afetado e última informação válida. | Ver detalhes e tentar nova consulta permitida. |
| Requer autorização | Qual autorização precisa de intervenção e como renová-la. | Abrir orientação de renovação. |
| Falha temporária | Mensagem útil e próxima tentativa prevista, se conhecida. | Repetir consulta e consultar diagnóstico. |
| Desconectado | Histórico preservado e automação interrompida. | Reconectar ou manter conta manual. |

## Consentimento e desconexão

- Apresentar autorizações e vencimentos disponíveis, com aviso antecipado configurável.
- Distinguir desconectar o tracker, revogar acesso no provedor/banco e apagar dados locais. Não afirmar que uma operação executa as demais sem confirmação da API.
- Desconectar interrompe futuras consultas e mantém histórico até escolha explícita de exclusão.
- A autorização do Open Finance é por titular, instituição e escopos aprovados. Atender revogação no Vintilha e no provedor.

## Validação obrigatória antes da implementação completa

- Testar no sandbox os produtos, paginação, repetição, respostas parciais, webhooks, revogação e reconciliação, sem rede externa nas suítes automatizadas.
- Antes de produção, confirmar com Polp/Celcoin cobertura por instituição e produto, frequência/limites de sincronização, campos, histórico, faturas, investimentos, custos e suporte contratual. Não usar dados bancários reais antes do aceite operacional e de recuperação.
- Exercitar resposta vazia, autorização vencida, importação parcial e reconexão com IDs diferentes usando fixtures de teste.
- Registrar limitações reais em vez de completar dados ausentes com inferências silenciosas.

A proposta é somente de leitura. Iniciação de pagamentos, Pix e movimentação bancária estão fora deste escopo.


## Fluxo implementado — 07/11/2026

1. `GET /api/open-finance` retorna instituições pessoais, produtos solicitáveis, vínculos locais e destinos autorizados. As categorias da API não provam cobertura da instituição; a prévia mostra o que foi efetivamente retornado.
2. `POST /api/open-finance` exige aceite explícito, instituição, produtos e CPF fictício efêmero. O registro local guarda referência opaca própria, modo, produtos, versão dos termos e instante do aceite; não guarda CPF ou URL/token bancário. Um consentimento ativo da mesma instituição só é reutilizado se o conjunto de produtos for igual.
3. `POST /api/open-finance/{id}/refresh` consulta estado. `preview` reúne páginas de recursos e movimentos, guarda checkpoint por página, separa dados financeiros cifrados e devolve somente resumo autorizado. Não cria contas, cartões, lançamentos ou posições. Cancelar a prévia mantém o consentimento por escolha explícita; revogação é uma ação separada.
4. `confirm` recebe revisão válida da prévia (30 minutos), recursos selecionados e associações. Destinos de outro tenant, arquivados, moedas incompatíveis e contas comuns para investimentos são recusados antes da primeira gravação financeira. Para cartão novo, fechamento e vencimento são informados pela pessoa; não vêm de inferência.
5. Após a confirmação, os casos de uso internos criam/associam contas e cartões, importam lançamentos/charges e declaram posições datadas. Movimentações de investimentos com tipo, quantidade, preço e custos conhecidos usam `Investments.importConnectedOperation`; lacunas ficam para revisão, sem inventar custos zero, compras ou rendimentos. As operações e declarações compartilham as regras existentes de posição, sem dupla contagem. Cotações pessoais não são criadas automaticamente.
6. O resultado informa criados, associados, atualizados, duplicados, revisão e falhas/parcial. As correções manuais e os tombstones locais prevalecem. Identidade financeira local não é substituída pelo ID externo.
7. `sync` e o worker usam os mesmos casos de aplicação. O worker consulta o espelho no máximo a cada três horas por vínculo confirmado (backoff maior quando informado pelo provedor); não força coleta no banco. Persistem última consulta, referência do saldo, atualização do recurso e até 100 resultados operacionais por vínculo. Resposta vazia/incompleta jamais remove registros ou transforma ausência em saldo zero.
8. `revoke` marca pendência antes da chamada e só conclui após validar a resposta de confirmação do DELETE documentada pelo provedor. O histórico local permanece. Exclusão do tenant copia somente ID do consentimento/modo para `vintilha_jobs.finance_revocations`; o worker tenta revogar sem ler dados financeiros e mantém retry horário sanitizado até confirmar. A fila sobrevive ao tenant; confirmações são removidas após sete dias.

### Mapeamento físico e fronteiras

`vintilha.open_finance_connections` tem `tenant_id REFERENCES vintilha.tenants ON DELETE CASCADE`, PK composta, RLS forçada e grants SELECT/INSERT/UPDATE para web/worker. `data` guarda vínculo, instituição, produtos, consentimento, modo, estados, datas, nomes/descrições/categorias sugeridas, referências locais, contagens, seleção, metadados do snapshot e cursores de retomada. `secret` cifra os mapas de saldos, valores, preços, quantidades e custos de prévia/checkpoint pelo envelope existente. Não há coluna CPF, documento de contraparte, número integral de conta, senha bancária ou credencial Polp. Unicidade de modo/referência externa impede apropriação do mesmo consentimento por outro tenant.

Criação grava a intenção antes do POST externo. Se houver resposta perdida, conserva `pending:<referência-local>` e recupera pela listagem de consentimentos comparando apenas `cliente_user_id` opaco, sem repetir criação nem usar CPF. Exclusão durante esse estado conserva a mesma referência para recuperação/revogação pelo worker.

A tabela operacional de revogação guarda somente `id`, `external_id`, `mode`, `attempts`, `next_attempt_at`, `confirmed_at`; não tem relação com tenant vivo, dados pessoais ou financeiros. Um trigger de cascata a alimenta sem expor o conteúdo financeiro ao administrador. Não declarar revogação concluída enquanto `confirmed_at` estiver ausente.

### Cobertura conservadora e pendências de produção

- Integração pessoal BRL. Instituições exclusivamente empresariais ficam fora do seletor; não coletar CNPJ do titular por inferência.
- Saldo externo é observado na prévia, sem assumir um saldo inicial anterior ao histórico. O saldo local não é zerado nem sobrescrito pelo espelho.
- Pendências de conta com identidade estável são atualizadas para efetivadas pelo caso de uso. A API v2 documenta ID estável do cartão; transações de cartão com sentinela de lançamento futuro aguardam efetivação e permanecem para revisão, sem projetar parcelas inexistentes. Mudanças de valor/ciclo e candidatos a duplicata exigem revisão.
- Posições ausentes permanecem `null`. Eventos como come-cotas, custódia, proventos, impostos ou operações sem custos completos ficam para revisão; não são convertidos em compras/vendas silenciosamente. A cobertura das cinco famílias de investimentos é consultada apenas quando o produto foi consentido.
- Transferências/carteiras/resgates/pagamentos de fatura reconhecíveis como candidatos ficam para revisão para não gerar consumo duplicado. Sugestão de categoria do provedor não vira categoria manual. Regras locais confirmadas continuam sendo aplicadas.
- O adaptador espaça chamadas em 600 ms por processo (web/worker atuais), com timeout de 15 s, sem seguir redirects. Escala horizontal exige limitador compartilhado antes de produção; 429/Retry-After ficam sanitizados e adiam a próxima sync. Não há retry automático do POST de criação.
- Webhooks foram pesquisados, mas o receptor público não é habilitado: usar a alternativa periódica em instalações sem endpoint público. Validar autenticação de entrega/replay com o provedor antes de expor esse receptor. As URLs e query strings de webhook nunca são seguidas como destino remoto.
- Reautorização real, aprovação da jornada regulatória e os disclaimers literais completos do manual são gates de produção. No sandbox a autorização já nasce concedida e não há autenticação bancária. Para consentimento revogado, iniciar um novo vínculo e associar os destinos após prévia. Não usar `recreate` automaticamente: no sandbox ele gera novos IDs.
- Confirmar contrato, preços, DPA, cobertura por instituição/produto, frequência do plano, limites regulatórios, histórico, SLA e Celcoin como destinatária regulada antes de liberar dados reais. Concluir também KMS/IAM, backup/restauração e aceite operacional/recuperação do Vintilha. Nenhum desses gates foi validado com dados reais nesta tarefa.

### Fontes oficiais consultadas em 07/11/2026

- [API v2](https://polp.com.br/docs/celcoin), [autenticação](https://polp.com.br/docs/celcoin/authentication), [sandbox](https://polp.com.br/docs/celcoin/sandbox) e [instituições](https://polp.com.br/docs/celcoin/institutions).
- [Listar consentimentos](https://polp.com.br/docs/celcoin/consents), [criar consentimento](https://polp.com.br/docs/celcoin/consents/create), [revogar](https://polp.com.br/docs/celcoin/consents/destroy), [cronograma](https://polp.com.br/docs/celcoin/consents/sync-schedules), [recursos](https://polp.com.br/docs/celcoin/consents/resources), [limites HTTP](https://polp.com.br/docs/celcoin/rate-limits) e [limites operacionais](https://polp.com.br/docs/celcoin/operational-limits).
- [Contas](https://polp.com.br/docs/celcoin/consents/accounts), [transações de conta](https://polp.com.br/docs/celcoin/accounts/transactions), [cartões](https://polp.com.br/docs/celcoin/consents/credit-cards) e [transações de cartão](https://polp.com.br/docs/celcoin/credit-cards/transactions).
- [Renda fixa bancária](https://polp.com.br/docs/celcoin/consents/bank-fixed-incomes), [renda fixa crédito](https://polp.com.br/docs/celcoin/consents/credit-fixed-incomes), [fundos](https://polp.com.br/docs/celcoin/consents/funds), [Tesouro](https://polp.com.br/docs/celcoin/consents/treasure-titles) e [renda variável](https://polp.com.br/docs/celcoin/consents/variable-incomes).
- [Movimentações de renda fixa](https://polp.com.br/docs/celcoin/bank-fixed-incomes/transactions), [fundos](https://polp.com.br/docs/celcoin/funds/transactions), [renda variável](https://polp.com.br/docs/celcoin/variable-incomes/transactions), [webhooks](https://polp.com.br/docs/celcoin/webhooks), [eventos](https://polp.com.br/docs/celcoin/webhooks/events) e [manual da jornada](https://polp.com.br/docs/celcoin/termos).

### Verificação local da entrega — 07/11/2026

- `npm test`: 2.664 testes de unidade, API e componentes passaram. Na conclusão, a seleção focada de Open Finance/adaptador/API/componentes/convenções também passou: 1.242 testes.
- `npm run test:integration -- tests/integration/postgres.test.ts -t 'Open Finance|applies the versioned migration repeatedly'`: três cenários passaram com PostgreSQL real descartável, incluindo contextos cruzados recusados, cifra/RLS, importação e worker/revogação.
- `npm run test:e2e -- tests/e2e/open-finance.test.ts`: nove comportamentos passaram; depois dos ajustes de data civil e estimativas, os três cenários afetados de associação/investimentos foram reexecutados e passaram.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `git diff --check` e verificação dos destinos locais dos links Markdown: passaram.
- Capturas inspecionadas em 390/768/1440 px, claro/escuro, com nome local longo e opcionais ausentes. Valores extremos exatos também foram verificados nos testes de componente/contrato.

Os testes não chamaram Polp, Celcoin ou bancos reais. Credenciais e dados reais não foram configurados. A migration foi exercitada somente nas bases descartáveis dos testes; a instalação persistente deve recebê-la pelo processo operacional separado antes de usar esta versão.
