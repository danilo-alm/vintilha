# Firefly III — investigação técnica e funcional para o Vintilha

Consulta em **02/11/2026**. Referência de código: **`d65e916130c91d8f13ca808ca088d225ddd9a939`**, commit de **26/10/2026** na `main`, mensagem “Add PHP_MEMORY_LIMIT to .env.example”. O código declara versão **6.7.9**, PHP >=8.5 e Laravel ^13. Licença declarada no Composer: **AGPL-3.0-or-later**. Isso identifica o snapshot analisado, sem afirmar que a `main` é idêntica a uma imagem Docker ou release publicada. [Versão](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/config/firefly.php), [manifesto](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/composer.json), [licença](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/LICENSE).

## Método e alcance da evidência

- Clone público raso em `/private/tmp/vintilha-research/firefly`; leitura direta de modelos, fábricas, serviços, engine de regras, filtros, jobs, rotas, middleware, templates Blade, JavaScript, manifestos e testes.
- Consulta web ao repositório oficial e ao repositório oficial do Data Importer. A documentação e a demo retornaram HTTP 403 nas URLs consultadas. Não foi executado o aplicativo, instalado PHP/Composer, criado banco nem rodada a suíte upstream.
- A análise da interface combina inspeção de templates/classes/controles/scripts com inspeção visual de três imagens oficiais históricas já presentes no clone. Não foram renderizadas telas atuais nem testados acessibilidade/teclado. Quando o relatório infere uma consequência de UX, isso é dito explicitamente.
- O Vintilha foi confrontado com `agent.md`, arquitetura, segurança multi-tenant, requisitos funcionais, interface funcional e domínio/listagem locais. A entrega aqui é pesquisa e recomendação; as implementações efetivas devem constar separadamente na consolidação do trabalho.
- Não se copiou código nem assets do projeto. As ideias de produto devem ganhar implementação independente na stack já aprovada do Vintilha.

## Evidência visual histórica, separada do código atual

Foram abertas e inspecionadas as imagens oficiais de desktop, tablet e celular em `.github/assets/img`, presentes no snapshot e referenciadas num bloco atualmente comentado do README. As telas mostram datas de janeiro de 2020: são **material histórico de apresentação**, não prova da aparência exata da versão 6.7.9 ou da execução atual.

- [Desktop — dashboard em iMac](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/.github/assets/img/imac-complete.png): lateral textual, período global, quatro indicadores com ícones, gráfico de contas e últimos movimentos por conta. Demonstra hierarquia indicador → evolução → operação. A densidade e os vários códigos de cor devem ser adaptados à paleta e às páginas compactas do Vintilha.
- [Tablet — gráficos em iPad](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/.github/assets/img/ipad-complete.png): lateral reduzida a ícones, gráfico temporal grande e comparações por categoria/orçamento. O espaço é aproveitado, mas ícones sem texto e gráficos muito altos exigem cuidado com orientação e leitura acessível.
- [Celular — detalhe de operação em iPhone](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/.github/assets/img/iphone-complete.png): blocos empilhados com tipo/descrição/data, ações, origem/destino/valor e classificação. O bom padrão é tornar o detalhe completo em uma coluna. A imagem também mostra muitos botões próximos, reforçando a conveniência de uma ação principal e demais ações organizadas com alvos de toque adequados.

As imagens locais estão em `/private/tmp/vintilha-research/firefly/.github/assets/img/`. Não foram copiadas para os assets do produto nem usadas como identidade visual própria. A avaliação principal da implementação atual permanece ancorada nos templates do SHA fixado.

## Síntese para decisão

A contribuição mais forte do Firefly III é **organizar finanças como operações com natureza, relações e explicação**, sustentadas por busca poderosa, regras determinísticas, conciliação e relatórios com escopo explícito. O benefício para o Vintilha não é trocar Next/TypeScript por PHP ou reproduzir a aparência AdminLTE. É aplicar a disciplina de operação → classificação → revisão → evidência, preservando os requisitos brasileiros.

Três adaptações têm relação direta com o estágio atual:

1. Expor melhor o trabalho pendente no livro: recortes rápidos de pendentes/sem categoria, com contagem correta e contexto que acompanha detalhe/edição/retorno.
2. Dar a mudanças de classificação uma prévia estável com registros e versões, antes/depois, impacto e execução atômica autorizada. A engine upstream já diferencia localizar candidatos de executar ações; o Vintilha deve manter ainda a precedência das edições manuais.
3. Tratar cada relatório/listagem como um recorte verificável: período, contas incluídas, status, natureza, base e moeda, com os próprios registros como evidência. As transferências continuam separadas de consumo.

## Inventário funcional observado

A tabela não afirma que todos os fluxos foram executados. “Código” significa componentes e contratos encontrados no snapshot.

| Área | Recursos e comportamento observados | Evidência principal | Aplicação ao Vintilha |
| --- | --- | --- | --- |
| Contas | Contas de ativo, de despesas, de receitas e de passivos; listagem/detalhe/edição e relações com operações. Contrapartes são contas no modelo contábil, não apenas texto livre. | `app/Models/Account.php`, sidebar, rotas de contas | Preservar múltiplas contas e identidade por instituição. Não impor ao usuário brasileiro o jargão de contas de receita/despesa para cadastrar um favorecido. |
| Livro | Operação agrupadora, journals de partes e duas transações financeiras por journal. Naturezas Withdrawal, Deposit, Transfer e outras internas. | `app/Models/TransactionGroup.php`, `TransactionJournal.php`, `Transaction.php`, `app/Factory/TransactionJournalFactory.php` | Manter natureza e pares como unidade de consistência, não duas despesas/receitas avulsas. |
| Divisão | Formulário com múltiplas abas/partes; grupo preserva o contexto e journals carregam classificação própria. | `resources/views/transactions/create.blade.php`, `components/transaction/split.blade.php` | RF-02: soma das partes deve preservar total original; distribuir centavos deterministicamente. |
| Classificação | Categorias, tags, orçamentos e agrupamentos de objetos são conceitos separados. | `app/Models/Category.php`, `Tag.php`, `Budget.php`, sidebar | Categoria explica natureza; tag recorta viagem/trabalho; orçamento define limite. Evitar um campo sobrecarregado. |
| Busca | Campos tipados, sinônimos, expressões com aspas, negação e agrupamento. Operadores abrangem descrição, datas diversas, valores, contas, categoria, tags, conciliação, moeda e anexos. | `config/search.php`, `app/Support/Search/QueryParser/QueryParser.php` | Introduzir filtros guiados gradualmente, sem exigir linguagem de consulta para ações comuns. |
| Listagem | Naturezas em abas/rotas próprias; período atual ou histórico integral; tabela com origem/destino, valor, data, categoria/orçamento, ações e seleção. | `resources/views/transactions/index.blade.php`, `components/lists/groups-large.blade.php` | Disponibilizar leitura compacta no desktop e cartões completos no celular. Preservar o contexto ao abrir uma operação. |
| Operações em lote | Seleção de registros, edição em massa, edição de vários registros e exclusão em massa são controles distintos. | `resources/views/transactions/mass`, `bulk`, `groups-large.blade.php` | Adaptar só ações com prévia/versão/autorização por item. Não introduzir exclusão ampla por analogia. |
| Clonagem | Menu da tabela permite clonar ou clonar e editar uma operação. | `components/lists/groups-large.blade.php`, `app/Services/Internal/Update/GroupCloneService.php` | Futuro atalho manual útil; exigir novo identificador e separar de recorrência/sync. |
| Conciliação | Seleção de conta/período, saldos inicial/final, seleção de movimentos e diferença; ajuste opcional explícito. | `app/Http/Controllers/Account/ReconcileController.php`, `resources/views/accounts/reconcile/index.blade.php` | RF-04: diferença deve ficar visível; ajuste não esconde falta de dados. Depende de saldo RF-01 ainda pendente. |
| Regras | Grupos ordenados, condições estritas/não estritas, ação sobre descrição, categoria, orçamento, tags, notas, valor, contas, conversão de natureza e parada de processamento. | `app/TransactionRules/Engine/SearchRuleEngine.php`, `Actions`, modelos Rule/RuleGroup | Adotar determinismo, teste e explicação; não habilitar ações financeiras destrutivas por padrão. |
| Recorrências | Séries ativas, primeira data, término, repetições, opção de aplicar regras, cálculo de ocorrência e política de fim de semana. | `app/Models/Recurrence.php`, `app/Jobs/CreateRecurringTransactions.php`, `FiltersWeekends.php` | Separar previsão e efetivação; banco confirmar pagamento é evento diferente da passagem da data. |
| Assinaturas | Bills/Subscriptions identificáveis e associadas a operações; navegação e API preservam aliases de bills/subscriptions. | `app/Models/Bill.php`, `app/Repositories/Bill`, `routes/api.php` | Correspondência revisável de previsão com transação real, sem registrar dívida duas vezes. |
| Orçamento | Limites por período, modo automático reset/rollover/adjusted e cálculo do período anterior. | `app/Enums/AutoBudgetType.php`, `app/Jobs/CreateAutoBudgetLimits.php`, modelos Budget/Limit | RF-07: carregar/reiniciar precisa ser preferência explícita; realizado, reservado e comprometido não se confundem. |
| Metas | Piggy banks e seus eventos registram alocação/progresso. | `app/Models/PiggyBank.php`, `PiggyBankEvent.php`, `app/Factory/PiggyBankEventFactory.php` | RF-09: reserva continua no patrimônio e não vira nova despesa de consumo. |
| Relatórios | Seletor de tipo padrão, auditoria, orçamento, categoria, tag e dupla entrada; contas e período explícitos; atalhos por mês, ano e ano fiscal. | `resources/views/reports/index.blade.php`, `app/Generator/Report` | Reutilizar consulta financeira autorizada; evidências e base da visão acompanham exportação. |
| Dashboard | Caixas de indicadores, gráficos de contas/orçamentos/categorias e movimentos por conta. | `resources/views/index.blade.php`, `components/dashboard/boxes.blade.php` | Aproveitar links de continuidade; conservar D-27 e sua visão geral compacta. |
| Calendário | Recorrências possuem visualização/calendário e cálculo próprio de periodicidades. | `resources/assets/v3/js/pages/recurring/create.js`, `app/Support/Calendar` | RF-08 deve cobrir calendário e lista acessível, mantendo datas civis e fuso independentes. |
| Multimoeda | Moeda da transação, moeda estrangeira e valores de apresentação/conversão separados; taxas têm modelo, API e regras. | `app/Models/Transaction.php`, `app/Factory/TransactionJournalFactory.php`, `app/Models/TransactionCurrency.php`, rotas exchange-rates | Preservar valor/moeda originais e taxa/data/fonte; nunca somar unidades distintas. |
| Anexos/notas/localização | Entidades e relações para anexos e notas; localização é recurso disponível no modelo. | `app/Models/Attachment.php`, `TransactionJournal.php`, `Location.php` | RF-02 permite anexos; localização não justifica coleta automática. Seguir object storage e envelope próprios. |
| Exportação | Endpoints separados para contas, operações, categorias, tags, regras, recorrências, orçamentos e piggy banks. | `routes/api.php`, `app/Api/V1/Controllers/Data/Export/ExportController.php` | Exportar relações e proveniência é parte de portabilidade, não só um CSV com números. |
| API/automação | API versionada ampla, autocomplete, insights, resumos, relatórios de dados, operações, webhooks e endpoint específico de cron. | `routes/api.php`, controllers Api/V1 e `app/Services/Webhook` | RF-30 começa com leitura. Não herdar escopo amplo de escrita como default. |
| Autenticação | Sessão web, MFA, OAuth/API por Laravel Passport, bloqueio de usuário e controles de admin. | `bootstrap/app.php`, `config/auth.php`, middleware | Fonte de casos de teste; Better Auth e D-29/D-31 continuam decisões próprias. |
| Idiomas/tema | Catálogos incluindo pt_BR/en_US; frontend usa i18next; tema claro/escuro/sistema e preferências. | `resources/locales`, `resources/assets/v3/package.json`, `layout/v3/session.blade.php` | Exigir cobertura equivalente pt-BR/en; idioma não muda moeda/regra financeira. |
| Instalação/manutenção | Configuração por ambiente, comandos de instalação/upgrade, jobs e separação do importador. | `.env.example`, `composer.json`, `app/Console/Commands`, repositório do importer | Diagnóstico e upgrades devem ser explícitos; não misturar credencial administrativa com web/worker. |

Fontes permanentes para os principais agrupamentos: [modelos](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Models), [rotas web](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/routes/web.php), [rotas API](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/routes/api.php), [templates](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views).

## Fluxos e interface

### Organização da informação

A lateral agrupa “controle financeiro”, “contabilidade”, “organização” e outras áreas. Orçamentos, assinaturas e metas aparecem como destinos próprios; operações subdividem despesas, receitas, transferências e todas; automação reúne regras, recorrências e webhooks; classificação reúne categorias, tags e grupos. A distinção é útil para localizar tarefas. No Vintilha, deve ser traduzida em páginas focadas e linguagem acessível, mantendo Investimentos como área própria, conforme D-27. Não há motivo para reproduzir toda a árvore ou chamar o cotidiano de “contabilidade”. [Sidebar implementada](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/components/layout/sidebar.blade.php).

A home upstream empilha gráficos grandes e movimentos por conta. A inferência de UX é que a página privilegia densidade e exploração, porém pode ficar longa conforme o número de contas. O Vintilha já aprovou uma visão geral compacta: importar a continuidade “indicador → área → evidência” é mais relevante do que copiar a composição inteira. [Home](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/index.blade.php).

### Lista → detalhe → edição → retorno

A listagem apresenta a descrição como acesso ao grupo, explicita conta de origem e destino e mostra ícones de conciliação/anexo. Grupos divididos têm uma linha agregadora e linhas de partes. Ações de edição recebem `_from`, mantendo uma referência de retorno. A boa ideia é conservar o caminho da investigação: o usuário abre um lançamento porque ele pertence a um resultado ou filtro, e volta para esse resultado. No Vintilha, o contexto precisa ser validado e reconstruído em rotas internas conhecidas, evitando retorno arbitrário a URL externa. [Tabela](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/components/lists/groups-large.blade.php).

No desktop, a tabela compacta atende leitura de vários registros. A implementação usa classes para esconder algumas colunas em telas estreitas. Isso demonstra intenção responsiva, mas não comprova equivalência funcional no celular. Para o Vintilha, não esconder a única entrada para uma ação necessária: manter cartões ou detalhe tocável com status, conta, natureza e classificação, alvos de toque adequados e a mesma jornada de edição/revisão.

### Períodos e relatórios

O seletor de período oferece atual, próximo, anterior, hoje, sete/trinta dias, mês/ano até hoje e intervalo personalizado. Relatórios oferecem filtros de contas e datas e exemplos de links marcáveis. O ponto forte é tornar a pergunta visível, evitando “um total” sem delimitação. No Vintilha, atalhos de período devem respeitar o fuso configurado e usar datas civis; uma comparação parcial de novembro com outubro inteiro precisa de aviso ou recorte equivalente. [Período](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/components/layout/range.blade.php), [relatórios](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/reports/index.blade.php).

### Formulários, estados, tema e acessibilidade

O cadastro de operação usa componentes de mensagens, abas e partes repetidas. Recorrências possuem calendário, e o sistema usa componentes reutilizáveis de formulário/lista/relatório. A intenção de reuso é clara, mas a convivência de JS novo em Vite e assets `v1` em páginas lidas exige cautela: uma aplicação madura pode carregar mais de uma geração de UI. No Vintilha, uma composição comum e contratos de formulário únicos reduzem divergência entre demonstração e fluxos funcionais. [Cadastro](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/transactions/create.blade.php), [listagem e scripts](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/transactions/index.blade.php).

O tema é inicializado antes da renderização para evitar flash incorreto, com opções light/dark/browser e sincronização de preferência. Há rótulos ARIA em navegação/controles e traduções, mas não foi verificada a experiência de foco ou leitor de tela. A análise localiza oportunidades de testes, sem atribuir conformidade WCAG ao upstream. Há inclusive rótulos de navegação em inglês no template; isso reforça a necessidade de verificar mensagens assistivas, não só títulos visíveis. [Layout](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/layout/v3/session.blade.php), [sidebar](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/components/layout/sidebar.blade.php).

## Regras financeiras e mecanismos que merecem adaptação

### Operação não é uma linha solta

`TransactionGroup` reúne journals, que por sua vez se relacionam a transações nas contas. `TransactionJournalFactory::createJournal` constrói a ponta negativa na origem e a positiva no destino. Em transferência com moedas diferentes, o tratamento da ponta de destino preserva a moeda esperada por essa conta. Essa estrutura dá base para rastrear relações e evita interpretar cada ponta como evento econômico independente. [Fábrica](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Factory/TransactionJournalFactory.php), [transações](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Factory/TransactionFactory.php).

O Vintilha já tem `legs()` com duas pontas de transferência, inclusive datas diferentes, e indicadores que excluem transferências do consumo. Isso deve ser preservado e ampliado com testes de filtro por uma conta, duas contas, período que inclui apenas uma ponta e futura tarifa separada. Não é necessário remodelar toda a base local para copiar as entidades upstream. Cartões brasileiros exigem regras adicionais de compra/parcelas/fatura/pagamento, que não podem ser presumidas apenas pela existência de contas de passivo.

### Precisão e unidade

O modelo financeiro upstream mantém valores como string e usa BCMath em cálculos de orçamento/conciliação. Entretanto, templates lidos contêm multiplicação e conversões para float em certos ramos de apresentação. Não foi medido um defeito efetivo, mas o contraste é uma oportunidade de prevenção: manter `decimal.js` e strings exatas até o formatador, usando `number` somente para coordenadas de gráfico. [Modelo](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Models/Transaction.php), [orçamento](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Jobs/CreateAutoBudgetLimits.php), [apresentação](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/components/lists/groups-large.blade.php).

### Conciliação com diferença explícita

O controlador calcula saldo no início com limite exclusivo e no fim com limite inclusivo; o formulário permite definir período/saldos, selecionar movimentos e ver diferença antes de concluir. O ajuste é uma alternativa expressa, não uma substituição silenciosa do saldo. Essa clareza combina com D-28: saldo inicial anterior aos movimentos da data. No Vintilha, o fluxo deve exigir justificativa e preservar a origem/revisão; conciliação não pode converter conta com histórico incompleto em “tudo certo”. [Controlador](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Http/Controllers/Account/ReconcileController.php), [tela em template](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/resources/views/accounts/reconcile/index.blade.php).

### Duplicação de importação não é cobrança duplicada

A fábrica calcula `import_hash_v2` e pode rejeitar correspondência quando `errorOnHash` está habilitado; a consulta limita pelo usuário e também considera registros apagados. Isso comprova um mecanismo de reconhecimento, não uma garantia absoluta de que qualquer importação seja idempotente. Hash de conteúdo é sensível à normalização e não prova que dois pagamentos com mesmo valor/descrição sejam o mesmo evento. O Vintilha deve separar chave externa/lote idempotente, identidade do registro e hipótese de duplicação comercial; edições manuais não podem desaparecer no reprocessamento. Não expor hash não classificado como metadado por conveniência. [Reconhecimento e hash](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Factory/TransactionJournalFactory.php).

### Regras: localizar antes de executar

`SearchRuleEngine::find()` coleta candidatos e distingue regras estritas/não estritas; `fire()` executa ações, com comportamento de parada dependendo do contexto de grupo. Há ações simples de categoria/tags e ações financeiras mais amplas, como valor, troca de contas, conversão e exclusão. O aprendizado mais útil é separar seleção e aplicação, e explicar precedência e condição de parada. [Engine](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/TransactionRules/Engine/SearchRuleEngine.php), [ações](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/app/TransactionRules/Actions).

Para o Vintilha, um contrato adequado é: `preview(context, filtros, regra) → candidatos com versão e diff`; `apply(context, candidatos/versões, regraVersion) → mudanças ou conflito sem aplicação parcial`. A política inicial pode limitar ações a classificação e nunca sobrescrever campos corrigidos manualmente por sugestão automática. O “desfazer” deve ser uma nova revisão condicionada à versão, preservando a história e sem reverter alterações posteriores de outra ação.

### Recorrência, calendário e repetição segura

`CreateRecurringTransactions` filtra série ativa e início/fim, procura journals existentes para a data e consulta se já foi criada; há opção de forçar execução. O cálculo de calendário e ajuste de fim de semana fica separado da criação, e existem testes de periodicidades. O Vintilha deve manter essa separação e acrescentar chave de ocorrência/versão, teste de reexecução concorrente e correspondência com transação importada. Uma ocorrência prevista não se transforma em pagamento bancário confirmado apenas porque o relógio avançou. [Job](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Jobs/CreateRecurringTransactions.php), [fins de semana](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Support/Repositories/Recurring/FiltersWeekends.php), [testes de calendário](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/tests/unit/Support/Calendar).

### Orçamento e reservas

A enumeração distingue reset, rollover e adjusted; o job calcula limites a partir do período anterior e despesas. O modelo de piggy bank registra eventos de alocação. Para RF-07/09, o Vintilha precisa definir claramente o destino da sobra e do déficit, manter reserva como alocação e permitir explicar os componentes do disponível. Não assumir equivalência entre limite planejado, saldo em conta e patrimônio líquido. [Tipos de orçamento](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Enums/AutoBudgetType.php), [cálculos](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Jobs/CreateAutoBudgetLimits.php), [metas](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Models/PiggyBank.php).

## Organização técnica, dados e integração

O projeto usa monólito Laravel com controllers web e API, Requests, Repositories/interfaces, Factories, Services, Jobs, Events/Listeners, Transformers e geradores de relatórios/gráficos. As operações passam por camadas próprias, mas modelos Eloquent, container e infraestrutura aparecem em vários serviços. É uma arquitetura do ecossistema Laravel; o benefício para Vintilha está em manter responsabilidades explícitas, não transpor suas dependências. Domínio/casos de uso do Vintilha devem continuar livres de SDK/ORM e receber contexto autorizado. [Estrutura app](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/app), [serviços](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Services/Internal).

A API cobre CRUD, insights, resumos, busca, autocomplete, anexos, exportações, regras e cron. `bootstrap/app.php` configura autenticação API e binder; modelos como `TransactionJournal::routeBinder` procuram o objeto na relação do usuário autenticado. Esse padrão é uma boa evidência de autorização perto da resolução do identificador. Ele não demonstra RLS PostgreSQL nem política equivalente à D-31. Para o Vintilha, a aplicação de contexto precisa ocorrer também em jobs, totais, cache, storage e API, e cada relacionamento exige validação cruzada no tenant. [Middleware](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/bootstrap/app.php), [binder](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Models/TransactionJournal.php), [API](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/routes/api.php).

O Data Importer é outro repositório/aplicativo, separado por segurança/manutenção segundo sua documentação. Seu README anuncia importação CSV e CAMT.052/053, execução manual/CLI/API, mapeamento e provedores de dados externos; não diz que o core fala diretamente com todo banco. Não foi clonado nem auditado o importer neste recorte. Portanto, não atribuir OFX ao núcleo ou prometer cobertura bancária brasileira com base nessa referência. Para Vintilha, manter adapters Pluggy/CSV/OFX com contratos internos, prévia, resultado por item e origem/lote. Separar fronteiras não exige outro serviço ou repositório antes de haver necessidade. [Data Importer oficial](https://github.com/firefly-iii/data-importer).

O core declara escolha de não incorporar IA. Isso oferece uma referência útil de produto que continua funcional sem modelos: regras, orçamento e relatórios são determinísticos. O Vintilha mantém OpenAI opcional conforme D-04; a IA explica cálculos e sugere classificações com evidências, sem substituir o ledger ou inventar disponibilidade. [Apresentação oficial](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/readme.md).

## Segurança e limites que não devem ser herdados

O snapshot contém aviso explícito em `config/upgrade.php` de que o Firefly III deixou de cifrar valores do banco e recomenda proteção de disco/banco. Campos legados chamados `encrypted` em modelos não significam proteção privada atual. A função de salvar anexo pela API em `AttachmentHelper` grava conteúdo sem criptografia; a leitura tenta decifrar e aceita conteúdo legado sem cifra. Esses fatos do código são incompatíveis com o contrato atual do Vintilha, que exige AES-256-GCM/envelope por tenant/finalidade/versão e Google Cloud KMS em produção, sem downgrade silencioso. [Aviso](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/config/upgrade.php), [anexos](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Helpers/Attachments/AttachmentHelper.php).

Também há debug logs com descrição, dados de origem/destino e valores de metadados em fábricas. Isso não prova um vazamento em uma instalação específica; o nível de log e o operador influenciam exposição. Para o Vintilha, a lição é evitar dados financeiros/pessoais em logs desde o início e registrar IDs operacionais sanitizados. Não copiar payloads financeiros para diagnósticos, jobs ou histórico em claro. [Fábrica e logs](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/Factory/TransactionJournalFactory.php).

O parser e a engine aproveitam busca sobre valores privados disponíveis ao backend e consultas de banco. A capacidade de SQL upstream não autoriza tornar valores/descrições do Vintilha metadados legíveis: os filtros devem atuar no backend após decifrar candidatos autorizados, conforme a classificação aprovada em D-34. Paginação não pode cortar candidatos antes dos filtros privados e apresentar o recorte como completo.

O endpoint de cron inclui token no caminho e tem configuração própria de middleware. Para o Vintilha, não assumir esse desenho de URL: segredos em caminhos podem alcançar logs e intermediários; pg-boss e bootstrap de worker continuam escolhas aprovadas. A referência é o objetivo de execução agendada observável e repetível, não sua forma de autenticação. [Rota de cron](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/routes/api.php).

## Testes e operação observados

O checkout possui 48 arquivos sob `tests`, incluindo suportes e arquivos `.disabled`; esse número não é número de cenários executados. `phpunit.xml` divide unit/integration/feature e usa ambiente de teste com SQLite. Há testes de navegação por período, calendário, parser, API de contas, gráficos e autocomplete. Existem testes desabilitados de parser e home; não devem ser contados como cobertura ativa. Não foi executado PHPUnit, auditoria de dependências, build frontend ou teste de navegador. [Configuração](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/phpunit.xml), [testes](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939/tests).

O aprendizado para Vintilha é investir em exemplos determinísticos de fronteiras financeiras: exclusividade/inclusividade da data, ano bissexto, fim de mês, fim de semana, parte transferida fora do recorte, reexecução de ocorrência e edição concorrente. SQLite de teste não comprovaria RLS/pool PostgreSQL; quando persistência chegar, verificar infraestrutura real separadamente. As verificações locais atuais em memória continuam valiosas, com limites declarados.

## Recomendações priorizadas e critérios de aceite

### Agora — fluxo local sintético existente

**FF-P0. Classificação em lote revisável.** Referência: `find()`/`fire()` e tabela selecionável; RF-02/04/23/24/25/28. Implementar uma ação limitada a categoria sobre seleção pequena explícita, com prévia de descrição/classificação anterior/nova, versões e contagem. Aceite: transferência não é categorizada como consumo; categoria de outro tenant é recusada; seleção mista de tenant falha; conflito de qualquer versão aplica zero mudanças; cada mudança cria revisão e preserva origem; pt-BR/en e celular/teclado têm a mesma jornada; privacidade não revela valores na prévia. Sem motor automático ou persistência nova.

**FF-P1. Atalhos de organização.** Referência: busca facetada upstream; RF-02/04/06. Tornar pendentes e operações de receita/despesa sem categoria acessíveis por ação clara sobre o filtro corrente. Aceite: atalhos mantêm conta/período e zeram filtros incompatíveis de forma explícita; transferências sem categoria não inflacionam a fila; contagens vêm do caso de uso autorizado e não de uma página já truncada; vazio diferencia “sem movimentos” de “nenhum corresponde”. Não chamar isso de conciliação completa ou fila RF-04 concluída.

**FF-P1. Contexto do recorte no detalhe.** Referência: `_from` e relatórios por conta/período; RF-06/23. Manter filtros em links de evidência, detalhe, edição e retorno; acrescentar explicação da seleção quando útil. Aceite: URL aceita somente campos conhecidos e destinos internos; abrir uma ponta de transferência mantém a operação vinculada, e retorno restaura o recorte; idioma/tema/privacidade continuam funcionando sem alterar regras.

### Próximos ciclos — requisitos existentes, sem alegar implementação

**FF-P2. Conciliação e saldo por conta (RF-01/04).** Implementar após D-28 e cálculo de saldo; datas/saldos/estado bancário rastreáveis, diferenças visíveis e ajuste justificado. Cobrir duas contas e histórico anterior à referência. Não introduzir um “saldo atual” calculado apenas pelo resultado de receitas menos despesas.

**FF-P2. Motor determinístico de regras (RF-02/18).** Contratos separados para prévia, aplicação e auditoria; ordem explícita, versão da regra, exceções manuais, rollback por revisão e limites de custo. AI pode sugerir regra/categoria, sem aplicá-la secretamente.

**FF-P2. Importação repetível (RF-12/17).** Prévia/mapeamento/lote/IDs externos/resultado por item, conflito com edições manuais e repetição após resposta perdida. Identidade de ingestão distinta de possível cobrança duplicada. Não eliminar histórico em lote vazio.

**FF-P2. Recorrências e agenda (RF-08/10).** Modelo de série, ocorrência e vínculo com efetivação; previsão separada do confirmado; políticas brasileiras de data/feriado discutidas e testadas; job tenant-scoped e repetível.

**FF-P2. Orçamento e metas (RF-07/09).** Limite/realizado/comprometido/reservado disponíveis como conceitos separados, política da sobra/déficit e base de cartões explícitas; reservar não gera despesa.

**FF-P3. Relatórios e API (RF-21/30).** Contrato de recorte compartilhado entre UI/exportação/IA, sempre autorizado; relatórios guardam base, moeda, filtro, cobertura e versão. API começa leitura com escopos revogáveis; exportação completa preserva relações e omite credenciais.

### Evitar nesta adaptação

- Trocar stack, arquitetura, paleta/identidade ou decisões criptográficas por influência de um benchmark.
- Aplicar convenções contábeis do upstream a parcelas/faturas brasileiras sem definição de consumo/compromisso/caixa.
- Duplicar o dashboard extenso, criar menus para funções vazias ou chamar planejamento de implementação concluída.
- Introduzir compartilhamento de administração, impersonação ou acesso financeiro do admin, incompatíveis com D-29/D-31.
- Copiar ações destrutivas de regras, logs financeiros, armazenamento em claro ou credenciais em URL.
- Tratar a existência de biblioteca/rota/teste como prova de funcionalidade integral ou proteção de produção.

## Conclusão para a consolidação

O Firefly III é uma boa referência para **revisão operacional e automação explicável**: livro com relações, busca rica, classificação em lote, conciliação, separação de série/ocorrência e relatórios com recorte. O Vintilha já possui boas bases nessas direções — transferência vinculada, origem/revisões, evidências e cálculo decimal — e deve completar as jornadas sobre esses contratos. A persistência, o isolamento e a proteção próprios continuam exigências do Vintilha; não são herdadas da popularidade de uma referência.
