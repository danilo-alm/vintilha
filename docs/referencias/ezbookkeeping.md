# ezBookkeeping — análise para o Vintilha

Data de consulta: **02/11/2026**. Pesquisa de código e documentação oficial, com inspeção visual da demonstração pública desktop e mobile. Nenhum código foi incorporado ao Vintilha, nenhum script upstream foi executado e nenhuma conexão bancária, chave de IA ou dado privado foi utilizado.

## 1. Snapshot, maturidade e método

- Repositório: [mayswind/ezbookkeeping](https://github.com/mayswind/ezbookkeeping).
- Branch consultada: `main`; SHA **afc3cc6a67c606843c9053467c3ed31659b2a6b9**.
- Commit: `2026-11-02T18:25:17+08:00`, tradução de Hindi. Essa data pertence ao commit; a consulta foi em 02/11/2026.
- `package.json` declara **2.2.0**; não inferir que o HEAD corresponde à última versão estável publicada. A demonstração visitada informava **v2.2.0-dev (bed2e39)**, portanto sua interface não é prova de execução do SHA clonado.
- Licença: **MIT**, segundo [LICENSE no snapshot](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/LICENSE). Inspiração funcional nesta análise; não é parecer jurídico nem incorporação de implementação.
- Cópia somente para pesquisa: `/private/tmp/vintilha-research/ezbookkeeping`, clone raso. Não foi instalada como dependência do Vintilha.

Evidências abaixo distinguem **D** (documentação declarativa), **C** (código inspecionado) e **V** (tela realmente observada). Testes existentes foram lidos, mas **não executados**. A observação visual foi feita no browser in-app, em conta pública de demonstração, sem criar/editar/excluir movimentos. Não houve auditoria de segurança, benchmark, avaliação completa WCAG ou teste em dispositivo físico.

## 2. O que o produto oferece e a quem atende

O ponto forte é a escrituração diária multimoeda, com busca analítica configurável, múltiplos formatos de entrada e interfaces específicas para toque e desktop. Em relação ao Maybe, o foco observado recai menos sobre carteira de ativos negociados e mais sobre registrar/classificar/consultar movimentos. Em relação ao Actual, a experiência não obriga a metodologia de envelopes. Essas comparações são inferências de produto a partir dos fluxos, não classificações oficiais.

O [README](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/README.md) apresenta instalação própria, PWA, múltiplos usuários, relatórios, reconhecimento de texto/imagens e integração MCP. O [catálogo oficial](https://ezbookkeeping.mayswind.net/features/) acrescenta ferramentas de consulta, templates, agendamentos, anexos, localização, OIDC e preferências regionais. A amplitude declarada não significa cobertura automática de faturas brasileiras, parcelas, proventos por quantidade ou integração Meu Pluggy.

### Inventário funcional ancorado no código

| Área | Evidência e comportamento observado | Relevância / diferença para Vintilha |
| --- | --- | --- |
| Contas | **C** `pkg/models/account.go`: categorias de dinheiro, conta corrente, cartão, conta virtual, dívidas, recebíveis, investimento, poupança e depósito; hierarquia de dois níveis; moeda por conta; ícone, cor, ordenação, notas, estado oculto e última conciliação. | Identificação múltipla e arquivo são úteis; não substituir identidade institucional por ícone genérico nem inferir custódia de ativos a partir de conta de investimento. |
| Transações | **C** `pkg/models/transaction.go`: receita, despesa, transferência, modificação de saldo; conta, data/hora, offset, categoria, tags, descrição, imagens e localização. | O Vintilha já distingue contraparte e notas; não precisa converter esses campos para tags só porque o upstream o faz. |
| Organização | **C** modelos/casos de uso de categorias, tags e grupos de tags; categorias são separadas por natureza e têm dois níveis. | Agrupamento ajuda organização; categoria obrigatória até em transferência é incompatível com o ciclo local atual. |
| Lotes | **C** API de atualização de categoria, conta, adição/remoção de tags e exclusão; operação SQL transacional com UID e contagem afetada. | Fonte direta para categorização explícita e atômica; acrescentar versões e prévia preserva melhor o trabalho concorrente. |
| Templates/agenda | **C** `pkg/models/transaction_template.go`, `pkg/services/transaction_templates.go` e cron em `transactions.go`. Frequências e limites de série. | Adotar rascunho/template revisável como futura eficiência; agendado não deve virar pagamento bancário confirmado. |
| Consulta | **C/V** lista, calendário, galeria; filtros por período, natureza, categoria, conta, tags, valor, descrição e imagens. Explorer adiciona conjuntos e expressões. | Boa progressão da busca comum para a analítica, sem sobrecarregar o dashboard. |
| Estatísticas | **C/V** proporções, tendências, patrimônio e conciliação; gráficos do Explorer com dimensões e métricas. | Reutilizar recortes com ligação aos registros, já alinhado aos gráficos do Vintilha. |
| Importação | **C** conversores de CSV/Excel/OFX/QFX/QIF/IIF/CAMT/MT940/GnuCash/Firefly/Beancount, além de formatos regionais. Wizard permite mapear, conferir e aplicar regras. | CSV/OFX e rastreabilidade têm prioridade local; não adquirir toda a superfície de manutenção de uma vez. |
| Exportação | **C** `pkg/api/data_managements.go`: consulta autorizada com filtros e conversor CSV/TSV. | Fonte direta para exportar o mesmo recorte, com semântica de transferência e formato documentados. |
| IA | **C** providers substituíveis e reconhecimento para produzir dados importáveis; geração de código de gráfico. | Adaptador é relevante; escrita livre e execução de código gerado ampliam o escopo e não são requisito aprovado agora. |
| MCP/API | **C** ferramentas de consulta e criação; contexto do token limita quais ferramentas aparecem e executam; criação tem `dry_run`. | RF-30 começa com leitura no Vintilha; aproveitar contrato de prévia sem abrir escrita antecipadamente. |
| Segurança/operação | **C** sessões/tokens, 2FA, OAuth/OIDC, limites de IP, storage por interface e processo Docker UID 1000. | Recursos de acesso não satisfazem a exigência específica de criptografia financeira por envelope e RLS do Vintilha. |

Fontes estruturais: [conta](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/account.go), [transação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/transaction.go), [categorias](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/transaction_category.go), [templates](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/transaction_template.go).

## 3. Interface: observação direta e padrões aproveitáveis

### Desktop

Foi observado o [demo oficial](https://ezbookkeeping-demo.mayswind.net/desktop#/), no tema escuro e idioma pt-BR. O topo reúne as áreas principais; a visão geral usa cards modulares para gasto mensal, ativos/passivos/patrimônio, calendário, mapa de calor, ranking por categoria e tendências. Cards de ranking levam à lista com filtros na URL. A densidade é alta, mas cada bloco conserva uma pergunta clara.

Na lista, uma lateral concentra tipo de apresentação, natureza, tamanho da página e meses; a área principal tem busca, período com setas, totais e tabela. As colunas observadas são hora/fuso, categoria, valor, conta, tags e descrição, agrupadas por dia. Uma transferência exibe origem → destino na própria linha. Categorias e descrição fornecem contexto sem exigir abertura do detalhe.

No Explorer, foram vistas as abas **Consulta / Tabela de Dados / Gráfico**, consultas salvas e uma consulta inicial sem condições que declara corresponder a todos os movimentos. O formulário permite adicionar, duplicar e nomear consultas. Não foram salvas alterações nem avaliadas todas as opções desse editor.

Havia rótulos em inglês, categorias de exemplo em inglês e chaves como `pagination.ariaLabel.root` expostas na árvore acessível. Isso é uma observação específica da demo dev consultada, não prova de que todas as versões/traduções têm esse problema. No Vintilha, cobertura equivalente pt-BR/en e nomes acessíveis devem permanecer critérios explícitos.

### Mobile

O próprio site oferece QR code e link para trocar à versão mobile. A tela `/mobile#/` foi observada em **390×844**: cabeçalho compacto, card mensal, atalhos Hoje/Semana/Mês/Ano e barra inferior com **Detalhes / Contas / + / Estatísticas / Configurações**. O botão central dá prioridade à tarefa frequente de registrar um movimento. A interface mobile é um aplicativo de apresentação próprio, não apenas a tabela desktop estreitada.

O [FAQ](https://ezbookkeeping.mayswind.net/faq/) documenta gestos de swipe para editar/excluir, pressionar para templates e indicação de totais incompletos com `+`. Não foram exercitados esses gestos nem a instalação PWA. Para o Vintilha, gestos podem complementar ações visíveis e acessíveis; não devem ser o único caminho para editar.

### Implementação de apresentação

`src/index-main.ts` escolhe mobile/desktop por User-Agent e redireciona. Há `desktop-main.ts`, `mobile-main.ts`, routers separados e componentes base compartilhados. Desktop usa Vuetify; mobile usa Framework7; estado usa Pinia. O valor a transportar é a adaptação da jornada ao dispositivo. **Não** há razão para trocar React/Next ou manter duas aplicações no Vintilha: o custo de paridade e duplicação existe, e a stack aprovada permite componentes responsivos compartilhados.

Fontes: [seleção da interface](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/index-main.ts), [entrada desktop](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/desktop-main.ts), [entrada mobile](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/mobile-main.ts), [home desktop](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/desktop/HomePage.vue), [lista desktop](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/desktop/transactions/ListPage.vue), [home mobile](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/mobile/HomePage.vue).

## 4. Regras financeiras e diferenças que precisam ser preservadas

### Precisão e representação

O servidor Go usa inteiros `int64` para valores de transações e `big.Int` para agregações que podem exceder uma transação. A API tem vários campos monetários representados como strings e valida limites. O frontend encapsula `decimal.js` por `BigDecimal` para cálculo/formatação. Isso separa representação exata e gráfico, em vez de usar somente `Number` de JavaScript.

No Vintilha, conservar strings decimais e `decimal.js`, sem transplantar escalas, limites ou políticas de arredondamento. Quantidades de ativos e valores unitários podem exigir outras precisões. Fonte: [abstração decimal frontend](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/lib/numeral.ts), [validação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/validators/transaction_amount.go).

### Transferências

O domínio de armazenamento distingue `TRANSFER_OUT` e `TRANSFER_IN`, unidos por `RelatedId`/`RelatedAccountId` e valores recíprocos. `CreateTransaction`/`doCreateTransaction` publica as duas linhas em transação e atualiza saldos; `GetRelatedTransferTransaction` monta a contraparte. A consulta tem a opção `noDuplicated`, demonstrando a necessidade de declarar se o resultado contém **operações** ou **pontas**.

O Vintilha já modela transferência como uma operação com duas pontas e datas independentes. O CSV proposto pode conter uma linha por ponta efetivamente selecionada, mantendo ID da operação, conta, data, sinal e status. Não somar o valor absoluto das duas pontas como despesa. Tarifa pode ser despesa separada conforme política local; o fato de ezBookkeeping permitir categorias de transferência não obriga o Vintilha a fazê-lo.

Fonte: [serviço de movimentos](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions.go#L566).

### Saldo, conciliação, estorno e cartões

O upstream usa uma transação inicial `MODIFY_BALANCE`, que precisa ser cronologicamente a primeira; restrições por última conciliação podem impedir alterações anteriores. O cartão possui data de extrato e limite; isso ajuda a filtrar ciclos, mas não demonstra todo o domínio brasileiro de fechamento, vencimento, parcelamento, juros e estornos documentado no Vintilha. Não foi encontrada, na modelagem lida, uma entidade completa de fatura parcelada brasileira.

O contrato local D-28 tem outra semântica: referência anterior aos movimentos da data e revisão de histórico anterior. Não substituir isso por uma proibição importada. Também não copiar a convenção de reembolso como despesa negativa sem reconciliar as regras locais e a representação positiva de receitas/despesas do ciclo atual. A conciliação deve detectar e explicar diferença, sem fabricar movimento de ajuste silenciosamente.

Fonte: [modelos da conta e campos de cartão](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/account.go#L112), [API de conciliação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/transactions.go#L413).

### Moeda, idioma e fuso

Moeda pertence à conta, e a transferência pode ter valor distinto no destino, permitindo câmbio. Há offset de fuso por transação e escolha de usar esse fuso ou o fuso de apresentação nas consultas estatísticas. Interface e moeda são preferências independentes. O Vintilha deve transportar essa separação, preservando datas sem horário no ciclo atual e adicionando taxas/fonte/data quando houver conversão.

Na ausência de cotação para determinada moeda, a documentação admite agregados incompletos. O princípio útil é **explicar a cobertura**, com rótulo acessível e lista dos elementos excluídos; um `+` sozinho é insuficiente para o padrão de evidências do Vintilha. Fonte de implementação: [serviço de câmbio](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/stores/exchangeRates.ts), [filtros/estatísticas com fuso](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions.go#L2189).

### Escopo que não foi estabelecido

Não se deve creditar a este snapshot, com base apenas nos nomes de contas, suporte a carteira por ticker/quantidade e proventos por direito; nem assumir orçamento de envelopes, metas/provisões com sobrealocação, sincronização Meu Pluggy ou conciliação idempotente de importações sobrepostas. Isso não é afirmação de impossibilidade futura: são capacidades que não foram demonstradas pelos caminhos estudados e exigem projeto próprio no Vintilha.

## 5. Busca, gráficos e arquitetura de análise

O Explorer evolui de filtros simples para consultas nomeadas, condições AND/OR e grupos. Um mesmo conjunto produz tabela, estatísticas e gráfico; permite importar/exportar a configuração da exploração. As métricas incluem contagem, soma, mediana e outras estatísticas. `src/lib/math.ts` mantém cálculos decimais, mas retorna zero para várias entradas vazias: o Vintilha não deve herdar automaticamente esse comportamento, pois a ausência de dados tem significado próprio.

A UI base é separada da apresentação desktop/mobile em `src/views/base/explorer`, enquanto `src/models/explorer.ts` define o modelo de consulta e `src/stores/explorer.ts` executa operações/gera resultados. `pkg/services/explorer.go` gerencia explorações persistidas com UID. Gráficos customizados têm superfície de execução própria; consulta de domínio e renderização gráfica devem continuar separadas.

O incremento mais valioso agora é simples: **preservar o recorte ao abrir detalhe, categorizar e exportar**. Filtros salvos complexos exigem proteção do seu conteúdo, versão do contrato e migração. Evitar armazenar consultas privadas em claro ou permitir SQL livre porque o upstream oferece expressões.

Fontes: [modelo de exploração](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/models/explorer.ts), [store](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/stores/explorer.ts), [matemática](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/lib/math.ts), [persistência de explorações](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/explorer.go).

## 6. Importação/exportação: fluxo e armadilhas

### Entrada em etapas

O desktop usa `ImportDialog.vue` com etapas de definição de colunas, execução de script customizado, reconhecimento de imagens e conferência. Diálogos permitem substituir valores, aplicar regras e criar categorias/tags em lote. A API diferencia **parsear** de **importar**; o parser devolve dados para revisão antes de efetivar. Há limites de arquivo e contrato comum para conversores, reduzindo a mistura de parser e domínio.

No Vintilha, isso sustenta RF-12: arquivo → formato/data/moeda/decimais → prévia → mapeamento → linhas válidas/rejeitadas → efetivação rastreável. A fase de parse não cria movimentação. Reprocessar conserva correções e vínculos. Scripts arbitrários não são necessários para cumprir CSV/OFX e adicionariam superfície de execução e manutenção.

Fontes: [wizard](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/desktop/transactions/import/ImportDialog.vue), [conferência](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/desktop/transactions/import/tabs/ImportTransactionCheckDataTab.vue), [parse/commit na API](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/transactions.go#L2626), [contrato de importador](https://github.com/mayswind/ezbookkeeping/tree/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/converters/converter).

### Repetição não é automaticamente idempotência financeira

A API consulta `clientSessionId` em `duplicatechecker` e pode devolver o resultado de uma submissão anterior. A implementação inspecionada guarda marcas em cache de memória com expiração, chaveando tipo/UID/identificação. Isso resolve certas repetições de requisição, mas **não prova deduplicação de arquivos sobrepostos, identidade estável externa, proteção após reinício ou reconciliação de edições**. Vintilha deve testar separadamente cada contrato.

Fonte: [checker em memória](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/duplicatechecker/in_memory_duplicate_checker.go), [importação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/transactions.go#L2901).

### Saída com o mesmo contexto autorizado

`getExportedFileContent` obtém UID do contexto, verifica habilitação/restrições do usuário, busca contas/categorias/tags desse UID, expande filtros e chama `GetAllSpecifiedTransactions`. Depois seleciona o conversor. Esse desenho conecta o arquivo ao recorte, em vez de exportar somente o que a tabela paginou.

A implementação CSV default **não deve ser reproduzida**: `ReplaceDelimiters` substitui separadores e quebras por espaços, e o builder concatena campos por `%s`. Isso é uma transformação com perda de conteúdo, em vez de quoting reversível de CSV. Não foi identificada neutralização de fórmulas nesse caminho. No Vintilha, escapar aspas, preservar vírgulas, usar linhas/documentação coerentes e neutralizar campos textuais iniciados por operadores de fórmula; valores numéricos exatos com sinal devem continuar numéricos.

Separar **CSV do recorte** de **exportação integral/backup**. O primeiro não comprova portabilidade de categorias sem uso, regras, revisões, anexos, vínculos e configurações. Se a saída for uma ponta por linha, declarar isso e manter `entryId`, status, moeda e data efetiva de cada ponta. Testar filtro só no destino e datas diferentes.

Fontes: [exportação autorizada](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/data_managements.go#L382), [colunas exportadas](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/converters/default/default_transaction_data_plain_text_converter.go), [builder e substituição](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/converters/default/default_transaction_plain_text_data_table.go#L121).

## 7. Lotes e automação revisável

`TransactionBatchUpdateCategoriesHandler` valida o usuário/categoria, exige subcategoria da natureza correspondente, verifica editabilidade por data e inclui a ponta recíproca nas transferências. `BatchUpdateTransactionsCategory` roda em transação e restringe `uid`/`deleted`; contagem menor que a seleção provoca erro. É uma boa defesa contra alterações parciais ou IDs estrangeiros, mas o caminho lido não inclui versão otimista de cada registro na entrada.

O lote em desenvolvimento no Vintilha pode aplicar o princípio com regras próprias: seleção explícita de no máximo 25 receitas/despesas, prévia com categoria anterior e destino, exclusão de transferências, verificação de versão de **todos** os itens, commit atômico, nenhuma revisão extra para no-op e origem imutável. Cancelar a prévia não muda dados. Um conflito exige nova leitura; não atualizar silenciosamente a seleção com estado mais recente e aplicar sem revisão.

Fonte: [handler de lote](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/transactions.go#L1727), [mutação transacional](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions.go#L1461), [regras na prévia de importação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/views/desktop/transactions/import/dialogs/BatchApplyRulesDialog.vue).

O cron de agendamentos seleciona templates na janela, transforma-os em transações e registra sucessos/falhas. Isso inspira calendário e templates; não demonstra o contrato do Vintilha para previsão associada a importado sem dupla contagem. Jobs locais precisam de chaves de ocorrência, idempotência após reinício e separação entre obrigação prevista e fato efetivado.

Fonte: [agendamentos](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions.go#L766).

## 8. IA, MCP e fronteiras de acesso

`LargeLanguageModelProvider` expõe resposta JSON e separa adaptadores; storage tem interface de leitura/gravação/remoção. Essas portas confirmam o benefício de isolar fornecedores. Não transportar os tipos HTTP/SDK nem a variedade de provedores para o domínio Vintilha; OpenAI/BYOK permanece a escolha aprovada.

Reconhecimento de texto/imagem usa contexto de categorias/contas/tags e produz dados para revisão/importação. A documentação descreve envio desses nomes ao provedor. No Vintilha, IA habilitada deve receber somente o necessário, com indicação do que foi enviado; reconhecimento não valida a correção financeira.

MCP oferece consultar movimentos, contas/saldos, categorias, tags e câmbio; também criação. `mcp_container.go` checa ferramentas habilitadas no contexto do token tanto na listagem quanto na execução. `add_transaction_tool_handler.go` suporta `dry_run` e valida referências no UID do usuário. Esse padrão favorece ferramentas estreitas com preview; **não autoriza escrita MCP agora** no Vintilha, cujo RF-30 começa por leitura.

A criação usa nomes para resolver referências. No Vintilha, IDs internos estáveis e nomes apenas de apresentação evitam ambiguidade após renomear. Informações de diagnóstico desse upstream incluem nomes e IDs em logs; a política local exige sanitização e não deve ser relaxada.

Fontes: [porta de IA](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/llm/provider/large_language_model_provider.go), [API IA](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/large_language_models.go), [API MCP](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/model_context_protocols.go), [filtro de ferramentas](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/mcp/mcp_container.go#L117), [criação e dry-run](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/mcp/add_transaction_tool_handler.go).

## 9. Organização técnica e operação

O backend divide modelos, serviços, API, middlewares, conversores, storage, LLM, MCP, cron, datastore e settings em pacotes Go. Serviços financeiros chamam XORM diretamente; APIs compõem validação e acesso aos serviços. É um monólito organizado por responsabilidades técnicas com extensões por provider, diferente do monólito modular com portas de repositório por domínio adotado no Vintilha.

Pontos para aproveitar: contrato comum de importador/exportador, tarefas com progresso, configuração central, portas para storage/LLM e componentes base de UI compartilhados. Pontos para evitar: espalhar SQL/ORM nos casos de uso locais, copiar duplicação de UI e acumular dependências opcionais antes da jornada estar completa.

`Dockerfile` separa build Go, build frontend e imagem runtime, executando com UID/GID 1000. O runtime inclui binário, assets, configuração e templates; suporte a banco externo + storage externo permite processo de aplicação sem estado financeiro em disco local. Essa compatibilidade já está prevista no Vintilha; não trocar PostgreSQL/Drizzle, pg-boss, Better Auth ou RustFS por escolhas upstream.

Fonte: [Dockerfile](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/Dockerfile), [storage](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/storage/storage.go), [datastore](https://github.com/mayswind/ezbookkeeping/tree/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/datastore).

### PWA

`src/sw.ts` precacheia assets e define cache de código/fontes/imagens; há mecanismos adicionais para mapas, ícones customizados e share target. O trecho inspecionado não justifica afirmar que toda a API financeira funciona offline. Para o Vintilha, PWA pode ser evolução de apresentação; qualquer cache privado persistente exige escopo/limpeza/cifra próprios. PWA não equivale a E2EE nem a funcionamento local integral.

Fonte: [service worker](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/sw.ts).

## 10. Segurança e limites da comparação

Há controles por UID nas consultas e mutações estudadas, middleware de tokens, 2FA, restrições de recursos e allowlists de IP para API/MCP. Isso oferece exemplos de autorização contextual. Não foi realizado teste de isolamento contra o servidor público e não há alegação de ausência de vulnerabilidades.

Os modelos financeiros persistem `Amount`, `Comment`, conta, saldo e demais campos por XORM em colunas legíveis. Criptografia usada para tokens/segredos não transforma isso em proteção por envelope do livro financeiro. O Vintilha deve manter AES-256-GCM por tenant/finalidade/versão, KMS, RLS e admin sem leitura alheia. Não introduzir colunas financeiras em claro para viabilizar o mesmo SQL analítico do upstream.

A autorização de API aceita formatos distintos de token conforme rota; URLs com token, caches de objetos e logs de parâmetros demandariam análise própria. No Vintilha, credenciais de sessão não devem virar parâmetros de links/exportação. A finalidade da pesquisa é achar bons contratos e diferenças, não importar todo o modelo de ameaça do upstream.

Fontes: [autorização](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/middlewares/authorization.go), [limites de IP de API](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/middlewares/api_token_ip_limit.go), [modelo financeiro persistido](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/transaction.go#L137), [modelo da conta](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/models/account.go#L87).

## 11. Testes encontrados e aprendizado de qualidade

Existem testes Go em serviços, validadores, conversores, tokens, cron e providers, além de Vitest em regras, números, datas/fiscal year, matemática, evaluator, contas e layout da visão geral. São boas divisões: parsers com fixtures, invariantes de serviço, funções puras e contratos de fornecedor.

Não foi executada nenhuma suíte upstream, nem confirmada cobertura percentual. Não foram encontrados nesta inspeção testes de browser que permitam afirmar paridade de acessibilidade completa entre as duas aplicações. A presença de testes não prova a semântica brasileira ou o modelo criptográfico local.

Fontes: [testes financeiros](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions_test.go), [conversor OFX](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/converters/ofx/ofx_transaction_data_file_importer_test.go), [matemática](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/lib/__tests__/math.test.ts), [regras](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/lib/__tests__/rule.test.ts), [layout](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/src/lib/__tests__/overview_layout.test.ts).

## 12. Melhorias propostas para o Vintilha e aceite

| Prioridade | Melhoria e origem | Escopo / aceite concreto | Estado nesta pesquisa |
| --- | --- | --- | --- |
| P0 | Mostrar recebedor/categoria/tags na lista, inspirado na tabela informativa | Contexto legível sem abrir detalhe; transferências não aparecem como erro de categoria; identidade textual e institucional; 360/768/1440, pt-BR/en e temas | Recomendada; implementação pelo agente principal |
| P0 | Categorização em lote com conferência, inspirada no Explorer/API transacional | Apenas seleção explícita; até 25; prévia sem escrita; versão de cada item; commit tudo-ou-nada; ID estrangeiro/conflito não altera nenhum; origem e valores preservados | Recomendada; implementação pelo agente principal |
| P0 | CSV do recorte pela mesma consulta autorizada | Todas as pontas do recorte, incluindo pendentes com status; datas/sinal/IDs/moeda exatos; quoting sem perda de vírgula/aspas; proteção contra fórmulas; nenhum tenant/token; private no-store; filtro no destino e datas distintas | Candidato direto; não é backup integral |
| P1 | Importação CSV/OFX com wizard e relatório por linha | Parser independente, formato decimal/data explícitos, rascunho revisável, falhas parciais sem perder válidos, identidade por lote/origem e reimportação preservando correções | Requisito/refinamento futuro RF-12/17 |
| P1 | Consultas salvas do próprio espaço e chips removíveis | Contrato versionado; somente filtros implementados; preservar recorte/dados ao navegar/idioma; conteúdo privado cifrado quando persistido; dois tenants não compartilham consulta | Futuro RF-02/06/21/28 |
| P1 | Agenda/template com distinção prevista/efetivada | Ocorrência estável; preview e confirmação; vínculo com importação; reinício/repetição não duplica; pular/editar série sem reescrever passado | Futuro RF-08/17 |
| P1 | Conciliação por conta com cobertura e evidências | Saldo inicial D-28; diferença explicada; nenhuma correção silenciosa; período e fonte; histórico anterior revisável | Futuro RF-01/04 |
| P2 | Gráficos configuráveis e comparação de períodos | Métricas aprovadas, resultados determinísticos, ausência distinta de zero, evidência e formato acessível; sem SQL/código arbitrário | Futuro RF-06/21 |
| P2 | PWA e atalhos de captura por toque | Paridade da jornada; controles visíveis além de gestos; nenhum cache privado persistente sem desenho/validação; serviço offline declarado por capacidade | Futuro RF-23/24/28 |
| P2 | OCR/extração para rascunho e ferramentas API/MCP estreitas | OpenAI habilitada explicitamente; contexto mínimo; dados extraídos precisam de conferência; RF-30 inicia em leitura; escrita exige contrato próprio | Futuro RF-18/22/30 |

Esses incrementos usam a arquitetura já aprovada e não criam decisões técnicas permanentes novas. Nenhuma recomendação autoriza persistência real antes de fechar chaves/metadados/RLS, exclui módulos do catálogo, torna o admin leitor financeiro ou troca a identidade violeta/institucional do Vintilha.

## 13. O que transportar e o que adaptar

Transportar: contexto visível na lista, ligação gráfico→recorte, exportação do recorte completo, separação parse/conferência/commit, seleção em lote atômica, providers substituíveis e jornada de toque pensada como tarefa frequente.

Adaptar: filtros avançados à proteção criptográfica, categorias ao domínio local, moeda/fuso à precisão e datas brasileiras, agenda à proveniência bancária, API/MCP às permissões existentes, PWA ao risco de cache privado.

Não incorporar por imitação: XORM/Go/Vue, SQL financeiro em claro, duas aplicações de UI, categoria obrigatória de transferência, limitação cronológica contrária a D-28, transformação CSV com perda de conteúdo, promessas de deduplicação baseadas só em cache de submissão, scripts arbitrários ou geração/executação de código por IA.
