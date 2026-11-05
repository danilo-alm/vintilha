# Análise técnica e funcional — Actual Budget

**Data da pesquisa:** 02/11/2026. **Snapshot:** `master`, commit `741d1615b7a818784f7859269430a003753a40dd` de 02/11/2026, mensagem de release `26.11.0`. Versão confirmada no pacote web. Licença raiz MIT; o manifesto de `loot-core` declara ISC, portanto uma eventual redistribuição deve conferir também os avisos dos componentes usados. Esta pesquisa e as recomendações não incorporam código upstream ao Vintilha. [README][A01], [licença][A02], [web][A03], [core][A37].

## Método e alcance

Consultei o repositório e a documentação oficial na web; clonei a revisão acima e li código, modelos, testes, documentação e manifests. Inspecionei visualmente `demo.png` e um snapshot oficial do formulário móvel presente nos testes. Não instalei dependências, executei servidor, sincronizei bancos, executei testes upstream nem validei interações em navegador ao vivo. Assim, “implementado” abaixo significa **observado no código da revisão**, e “documentado” significa comportamento descrito pelos mantenedores. Um screenshot de referência não comprova o estado de toda a interface atual.

A leitura foi orientada pelo `agent.md`, pela arquitetura, pelos requisitos financeiros, pela segurança multi-tenant e pela interface funcional do Vintilha. Não usei número de estrelas como evidência de qualidade, cobertura funcional ou segurança. O projeto está ativo no snapshot e tem release identificada; isso não é SLA de manutenção.

## Síntese para o Vintilha

O maior valor de Actual é tornar a rotina contábil rápida e verificável: localizar movimentos, revisar importações antes de publicar, conciliar com extrato, manter pares de transferência e voltar de um gráfico aos movimentos. O orçamento por envelopes é uma referência rica, mas não deve ser imposto ao Vintilha sem definir suas regras de disponibilidade e de reserva. A arquitetura local-first/E2EE de Actual diverge das decisões D-12, D-16 e D-21/D-22 de Vintilha: aproveitar comportamentos e invariantes, preservando Next.js, PostgreSQL, adaptadores internos e envelope com KMS.

## Inventário funcional

| Área | O que foi encontrado | Implicação para Vintilha |
| --- | --- | --- |
| Contas | Contas ilimitadas segundo a documentação, separação on/off budget, contas locais ou conectadas, notas, fechamento/reabertura e saldo inicial. [A06] | Diferenciar inclusão em planejamento e inclusão no patrimônio; arquivo não deve apagar histórico. |
| Lançamentos | Data, valor, conta, recebedor, categoria, notas, origem importada, pendência/compensação, reconciliação, vínculos a agenda/transferência e pai/filhos de divisão. [A07] | Estados bancários, revisão, origem e natureza financeira são dimensões distintas. |
| Organização | Categorias agrupadas, recebedores com normalização/regras, tags extraídas de notas e filtros salvos. [A17][A22][A64] | Manter tags estruturadas do Vintilha; busca e atalhos podem reduzir trabalho sem criar nova taxonomia. |
| Orçamento | Envelopes com recursos existentes, alocações, sobras, reservas para mês futuro e cobertura de excessos; alternativa tracking com projetado versus realizado. [A08][A09] | Não chamar receita futura de dinheiro já disponível. Explicitar regra de virada e sobras. |
| Cartões | Cartões tratados como contas de passivo, com pagamento por transferência e estratégias para dívida anterior. [A65] | A regra brasileira de fatura, fechamento, vencimento, parcelas, juros e estorno exige modelagem própria; esta abordagem não demonstra cobertura equivalente. |
| Conciliação | Saldo externo alvo, diferença, marcação de compensados, trava de conciliados e ajuste explícito. [A12][A13] | Confiança deve vir antes de insights; ajustes não podem ocultar diferenças automaticamente. |
| Importação | CSV/TSV, QIF, OFX/QFX e CAMT XML, mapeamento/prévia, codificação, cabeçalho/delimitador, inversão de sinal, débito/crédito separados. [A19][A20] | Pipeline revisável por etapas e mapeamentos reaproveitáveis para CSV/OFX brasileiros. |
| Sincronização bancária | Código de GoCardless, SimpleFIN, Pluggy, Akahu e Enable Banking; Pluggy é descrito como experimental na documentação. [A14][A48][A62] | Bom material de normalização e falhas parciais; não valida oferta/preços/limites de fornecedor. |
| Regras | Condições AND/OR, estágios, ações, expressões e regras sobre splits; engine calcula alterações separadamente. [A17][A18] | Automação determinística com preview e proveniência, antes de aplicar IA. |
| Recorrências | Agenda manual ou descoberta, frequência, valor exato/aproximado, criação automática ou aprovação e ligação ao movimento realizado. [A27][A28] | Planejado e realizado vinculados para impedir dupla contagem. |
| Relatórios | Fluxo, patrimônio, gastos comparativos, cartões-resumo, calendário, tabelas/gráficos customizados, dashboards salvos. [A29][A30] | Valores calculados devem levar à consulta exata que os produziu. |
| Simulações | Forecast, Sankey, automação de orçamento, fórmulas e Monte Carlo aparecem entre recursos experimentais/documentação própria. [A57][A58][A59] | Registrar premissas, incerteza e maturidade; não apresentá-los como confirmação bancária. |
| Portabilidade | API, CLI, migração de outros orçamentos, exportação CSV, backup e restauração. [A37][A45][A46] | Exportação precisa preservar vínculos/origem sem duplicar totais e ter escopo autorizado. |
| Plataformas | Web/PWA, Electron e wrapper móvel Capacitor no monorepo. [A03][A63] | Reutilização de regras/componentes; não há motivo para adicionar Electron/Capacitor ao Vintilha nesta entrega. |

A auditoria não identificou, nos caminhos funcionais revisados, um módulo central de chat/insights por LLM ou uma carteira completa de ativos por ticker, custódia e proventos. Isso é limite da pesquisa, não uma afirmação de inexistência absoluta no ecossistema de plugins. “Off budget” acompanha saldo de ativos, o que não equivale à RF-11 de Vintilha.

## Interface gráfica e organização da rotina

### Hierarquia visual observada

A captura `demo.png` mostra sidebar escura com navegação e contas, área principal clara e densa, dois meses lado a lado, grupos de categorias recolhíveis e colunas de alocado/gasto/disponível. O violeta destaca seleção e alocação; valores alinhados favorecem comparação. É uma interface centrada no trabalho recorrente. A captura é uma referência visual histórica do repositório, não prova de que todas as telas atuais têm exatamente aquele layout. [A60]

O contrato de design explicita números tabulares, tokens semânticos, uma cor principal de ação, estados acompanhados de sinais/texto e profundidade progressiva. Há três temas descritos: claro, escuro e midnight. Isso reforça a direção já aprovada de Vintilha, sem demandar copiar a paleta ou abandonar a identidade das instituições. [A04][A05]

### Desktop e teclado

A superfície principal de transações concentra busca, filtros, seleção, soma e ações contextuais. `AppliedFilters` materializa as condições em expressões removíveis e um operador AND/OR. `useTransactionFilters` consulta filtros nomeados e os ordena para recuperação. Esse padrão ajuda a entender por que o usuário está vendo aquele conjunto, especialmente quando o resultado é vazio. [A21][A22]

Existe paleta de comandos, ajuda pesquisável de atalhos e atalhos específicos para filtrar, adicionar, reconciliar e operar seleções. O ganho é acelerar rotinas frequentes, mantendo os mesmos botões visíveis para descoberta e toque. Para Vintilha, atalhos devem ignorar campos editáveis e não colidir com tecnologia assistiva ou navegador. Não validei conflitos ou navegação efetiva em Actual. [A32][A33][A67][A69]

Edição em lote usa IDs selecionados e uma mudança de campo, em vez de exigir reabrir cada registro. A implementação consulta as estruturas de split e evita alterar irmãos que não foram selecionados; ao mudar conta remove a condição de conciliado. O fluxo é potente e também ilustra como seleção, pai/filhos e travas tornam esse recurso mais complexo do que um formulário coletivo. [A24]

### Celular

O snapshot oficial de 350 px mostra formulário em coluna, valor com destaque, recebedor/categoria/conta/data, estado de compensação e ação fixa inferior. Os testes de conta móvel abrangem navegação, busca vazia, limpeza da busca, conciliação, diferença e trava. É evidência de jornadas móveis projetadas e automatizadas, sem atestar que passaram nesta análise. [A50][A56][A61]

A recomendação é priorizar uma ação principal por contexto e filtros recolhíveis com resumo do que está ativo. Não replicar uma tabela desktop reduzida. Os alvos de toque e os seletores móveis precisam ter a mesma cobertura funcional; um atalho desktop não substitui uma ação acessível no celular.

### Privacidade e localização: observar também as limitações

`PrivacyFilter` depende de `opacity`, sobreposição tipográfica e revelação por hover; o próprio código desativa o filtro em largura estreita. Portanto não é uma boa base para o modo de privacidade de Vintilha, que deve substituir o texto exibido e seu equivalente acessível, em todos os tamanhos. Não fiz teste de exploração de acessibilidade/DOM; esta conclusão vem da implementação lida. [A34]

A inicialização de i18n carrega recursos sob demanda, resolve variantes e fallback para inglês. Não mede equivalência de tradução nem garante que todas as strings estejam localizadas. O projeto também separa formatação de apresentação da estrutura financeira; Vintilha deve preservar sua verificação própria de paridade pt-BR/en e separar idioma de moeda/regra brasileira. [A35]

## Regras financeiras examinadas no código

### Precisão e representação

`IntegerAmount` é `number` representando unidades menores, com `safeNumber` rejeitando frações e valores fora de uma faixa deliberadamente menor que MAX_SAFE_INTEGER. A limitação deixa margem para divisão por 100 na apresentação. As conversões recebem número de casas, com arredondamento explícito. O princípio transferível é validar representação, limite e arredondamento na fronteira; **não** trocar `decimal.js` já aprovado por esta implementação, especialmente para cotas, preços e proventos que demandam mais casas. [A44]

### Transferências

`addTransfer` cria a contraparte com valor de sinal oposto e vínculo recíproco; `updateTransfer` propaga valor, conta/recebedor, notas e agenda. Pais de splits não geram por si uma contraparte financeira: a regra atua nos filhos. `clearCategory` distingue participação das contas no orçamento. [A10]

A documentação distingue campos sincronizados de campos independentes: compensação e conciliação por conta; datas independentes por padrão, com opção de sincronizar. Isso é especialmente útil para saídas e entradas em dias distintos. [A11]

Para Vintilha: manter a operação vinculada atômica que já existe, datas de cada perna e resultado sem dupla contagem. A distinção “transferência cruza o orçamento” não pode transformar uma transferência própria em receita/despesa consolidada; deve afetar apenas a visão de planejamento definida, e não a natureza econômica do movimento.

### Envelopes e dinheiro disponível

O grafo de células de `envelope.ts` calcula recursos do mês com renda atual, sobra anterior, montante já alocado, excessos anteriores e parcela reservada para o próximo período. A sobra positiva pode transitar; a negativa segue a opção de carregar ou impactar o valor a alocar. [A08]

`tracking.ts` é um caminho separado para comparação com renda/despesa projetadas; a documentação informa que não há transporte automático como nos envelopes. Isto evita confundir dois modelos contábeis sob um mesmo rótulo. Não importar fórmulas do orçamento para definir “disponível para gastar” de Vintilha sem reservas, faturas e compromissos aprovados. [A68][A09]

### Conciliação

`ReconcilingMessage` calcula diferença entre saldo alvo e saldo de movimentos compensados, muda a ação para travar quando a diferença zera e oferece criação explícita de ajuste quando não zera. `ReconcileMenu` permite usar último saldo bancário sincronizado e mostra última conciliação. [A12]

Ajuste facilita regularização, mas pode mascarar uma duplicação ou erro de saldo inicial. Em Vintilha, mostrar origem, data de referência e diferença antes/depois; ajuste não deve ser o caminho automático nem uma inferência de IA. Saldo inicial deve seguir D-28, já aprovada, sem adotar semântica distinta de outro produto. A trava de conciliados exige revisão explícita ao editar e comportamento testado para desfazer/reconciliar novamente. [A13]

## Importação, correspondência e respeito a edições

O código mais instrutivo é `reconcileTransactions`/`matchTransactions`:

1. Normaliza movimentos e recebedores, executa regras e separa busca de correspondência da publicação.
2. Tenta ID externo combinado com conta primeiro.
3. Sem ID correspondente, consulta mesma conta/valor e janela de sete dias antes/depois.
4. Com verificação estrita, não funde movimentos com IDs externos distintos; permite casar importado com manual sem ID.
5. Ordena candidatos por distância de data; no empate favorece candidato sem outro ID externo, protegendo importações anteriores.
6. Primeiro tenta compatibilidade de recebedor, depois usa candidato restante de menor fidelidade; um conjunto de IDs evita usar o mesmo movimento duas vezes.
7. O modo preview passa pelo mesmo matching, mas não cria recebedores nem publica o lote.
8. Confirmação preserva recebedor, categoria e notas existentes quando preenchidos; conciliados são ignorados. Datas só mudam conforme opção.
9. Exclusão anterior e “reimportar excluídos” são política explícita; skip ainda participa do matching para manter resultado estável entre prévia e commit. [A14][A15]

Isto é uma boa arquitetura de fluxo, mas a heurística final é permissiva: mesmo valor/data pode não significar o mesmo gasto. Para Vintilha, uma correspondência de baixa confiança deve virar sugestão revisável; não adotar automaticamente a janela de sete dias como regra de domínio. IDs externos precisam ser escopados também por tenant e conexão/provedor, além da conta.

`mergeTransactions` tem lógica específica para dois movimentos distintos, preserva a referência importada, lida com contrapartes e pode transferir subtransações para o registro mantido. É um aviso de modelagem: fundir duplicatas não pode quebrar transferências ou apagar divisões/correções. Em Vintilha, prévia deve mostrar qual registro sobreviverá, quais campos serão preservados e como desfazer. [A16]

A importação CSV contém tratamento de BOM, UTF-16 LE/BE, UTF-8 e seleção manual de codificação. CSV pode ignorar linhas no início/fim; a interface oferece mapeamento e prévia. Isto é relevante para arquivos brasileiros com delimitador ponto e vírgula, vírgula decimal e textos acentuados. A presença dessas opções não prova que todo formato brasileiro funciona; criar fixtures sintéticas próprias. [A19][A20]

Um cuidado encontrado em `parseOFX`: valor inválido gera erro, mas o objeto intermediário usa zero como fallback. Isso não é recomendação para Vintilha. Uma linha inválida deve ficar em quarentena e exigir revisão; nunca virar movimento de valor zero sem decisão explícita. [A19]

## Divisões, lote e exportação

O modelo pai/filhos e `execSplitActions` calculam o remanescente e distribuem percentuais/resíduos; a última parcela de remanescente absorve o ajuste de arredondamento. A regra que interessa é conservação exata do total e identificação explícita do resíduo. A política de distribuição deve ser determinística e auditável. [A25][A26]

A documentação contém advertências sobre filtros e lote em splits; por poderem divergir da implementação recente, não usei essas advertências como prova de defeito atual. Elas justificam critérios de aceite próprios para impedir que soma inclua pai mais filhos ou que ação na seleção atinja irmãos não selecionados. [A23][A24]

`export-to-csv.ts` aplica proteção contra interpretação de fórmulas em strings iniciadas por `=`, `+`, `-`, `@`, tabulação ou retorno de carro. Na exportação da consulta de splits, o pai fica com Amount zero e valor em Split_Amount, evitando somá-lo de novo com filhos. Vintilha deve tratar segurança de CSV e semântica de exportação como parte de RF-12, sem copiar a implementação nem assumir que esta regex cobre qualquer consumidor. [A45]

## Agenda e automação

A agenda suporta ocorrências, valores aproximados, criação automática ou aprovação e ligação com movimentos. O cálculo de datas considera deslocamento de fim de semana e deduplicação de ocorrências que caem no mesmo dia no intervalo consultado. Isso ajuda a separar previsão, ocorrência e movimento realizado. Feriados brasileiros e contratos específicos não foram validados. [A27][A28]

A engine `Rule` avalia condições sem modificar o objeto de entrada, calcula mudanças e permite aplicar o resultado depois. A ação de regra e a regra em si são separadas. É um bom desenho para prévia determinística e trilha de “qual regra mudou qual campo”. Templating e fórmulas são mais poderosos e exigem limites de execução; sua existência não justifica aceitar expressões arbitrárias no Vintilha nesta etapa. [A17][A18]

A automação visual de orçamento é documentada como experimental: prioridades, economizar até uma data, cobrir agenda e usar histórico. Esse padrão pode orientar RF-07/08/09 no futuro, identificando insuficiência de recursos em vez de inventar valores disponíveis. [A58]

## Relatórios com evidências

`showActivity` reconstrói filtros ao sair de um gráfico para a lista: período, categoria/grupo/conta, transferências, itens off budget e conjunto exato de tags. Sem essa tradução, um gráfico pode parecer correto mas apontar para registros diferentes ao detalhar. [A31]

A lição para Vintilha é testar igualdade entre valor agregado e soma da consulta de evidências para todo drill-down. Conservar período, conta/instituição e privacidade ao navegar. Não exigir designer de dashboards nesta etapa: relatórios focados por área, como D-27, já resolvem o problema com menos configuração.

Dashboards múltiplos, widgets, intervalos relativos/estáticos e relatórios salvos aumentam flexibilidade; eles também criam estado que deve ser cifrado se contiver dados privados ou premissas financeiras. Simulação Monte Carlo é opt-in/experimental, com parâmetros próprios; não deve aparecer como patrimônio confirmado nem recomendação automática. [A29][A30][A59]

## Organização de código e arquitetura

O monorepo separa `desktop-client`, `loot-core`, `sync-server`, componentes, CRDT, API, CLI, Electron, mobile e docs. O core executa no worker do browser ou processo Node do Electron; módulos de plataforma têm resolução por exports condicionais. SQLite local, mensagens CRDT, relógio e estrutura Merkle atendem sincronização entre dispositivos. [A36][A37][A38][A39]

O bom princípio transferível é separar regra de negócio de superfície/plataforma e ter contratos de fronteira. Não transplantar o grafo inteiro: Vintilha já tem aplicação/domínio/adaptadores/bootstrap e acesso por tenant no servidor. CRDT e SQL local mudariam decisões de persistência, segurança e resolução de conflitos; a pesquisa não autoriza essa migração.

O código contém usos de `@ts-strict-ignore`; logo a formulação da documentação de “strict” não deve ser interpretada como ausência de exceções de tipos. Organização em pacotes e quantidade de testes não provam ausência de dívida técnica ou isolamento perfeito.

## Segurança, privacidade e operação

A E2EE opcional de Actual protege dados do orçamento sincronizados com chave derivada de senha; o código navegador usa AES-GCM com IV aleatório e metadados de chave. A documentação declara dados locais sem essa criptografia e tokens bancários fora de sua cobertura. O serviço de segredos lido insere valores no SQLite de contas sem envelope de aplicação nessa camada. Não fiz auditoria integral do ambiente/deploy; a afirmação é limitada ao caminho de armazenamento inspecionado. [A40][A41][A42]

Há usuários e permissões por arquivo; admin pode administrar concessões e propriedade. Isso diverge do espaço pessoal exclusivo e admin sem acesso financeiro de D-29/D-31. Não aproveitar esse modelo de compartilhamento, nem confundir E2EE de Actual com envelope/KMS de Vintilha. [A43]

Encontrei logs de resposta e de estruturas intermediárias de reconciliação em `accounts/sync.ts`. Não reproduzir esse padrão com dados reais: os logs do Vintilha precisam continuar sanitizados. O valor dessa observação é revisar os pontos de log de integração, sem afirmar uma exploração ou falha comprovada de produção. [A14]

Backups locais têm política de retenção e restauração; `makeBackup` copia banco temporário, remove mensagens CRDT da cópia, compacta e limpa o temporário em `finally`. O padrão útil é backup verificável com limpeza e restauração controlada. Os arquivos financeiros persistidos de Vintilha continuam exigindo criptografia e object storage aprovados. [A46]

A documentação de Pluggy descreve credenciais, Item IDs, vínculo e limites, mas não é fonte contratual do provedor. Nenhuma condição de trial, gratuidade ou cobertura relatada ali foi promovida a requisito do Vintilha; validar na fonte Pluggy ao implementar. [A48][A62]

## Testes e evidências de qualidade

O snapshot contém testes de domínio/integração Vitest, property tests de sincronização, jornadas Playwright desktop/mobile e capturas visuais por tema. Identifiquei testes de importação repetida, transferências, fusão e conciliação móvel. Não os executei; não há “testes passaram” nesta pesquisa. [A49][A50][A51][A52][A53][A54][A55]

Aproveitar casos de invariantes: soma exata de split, contraparte simétrica, reimportação estável, preservação de edição, preview igual à publicação, busca vazia reversível e seleção em lote sem irmãos implícitos. Em Vintilha, acrescentar dois tenants, sessão expirada, capacidade insuficiente, conflito de versão e proteção da persistência; a suíte upstream não demonstra esses requisitos específicos.

## Recomendações priorizadas e critérios de aceite

| Prioridade | Melhoria | Requisitos Vintilha | Critérios de aceite e restrições |
| --- | --- | --- | --- |
| Agora | Atalhos de revisão para movimentos sem categoria e pendentes, com contagem e retorno ao contexto | RF-02/04/06/23 | Transferências próprias não entram como “sem categoria”; pendentes não viram resultado realizado; mesmos filtros em lista/indicador; pt-BR/en, teclado e 360 px; nenhum armazenamento real novo. |
| Agora | Filtros ativos legíveis e removíveis, com quantidade e limpar/recuperar busca vazia | RF-02/06/23/24 | Remover uma condição preserva as outras e privacidade; filtro inválido tem recuperação; valores são calculados após filtro completo, sem paginação prematura. |
| Próximo ciclo | Operação em lote limitada a categoria/tags/status | RF-02/04 | Todos os IDs autorizados; versões por registro; commit atômico; prévia clara; transferências e conciliados com política própria; trilha de revisão e desfazer seguro. |
| Próximo ciclo | Conciliação com alvo/data e diferença explícita | RF-01/04 | D-28 implementada antes; origem do saldo; ajuste revisável; trava não deve ser desfeita por sync; zero exato e conciliação por perna de transferência. |
| Próximo ciclo | Pipeline de importação com prévia reutilizando o mesmo plano de mudanças | RF-12/16/17 | Reimportar arquivo idêntico não duplica; ID externo escopado; pares/edições preservados; arquivos vazios não apagam histórico; conflito após prévia exige revisão; inválidos ficam em quarentena. |
| Próximo ciclo | Regras determinísticas antes da IA | RF-02/18 | Listar regra, prioridade e alterações; prévia/desfazer; regra não cruza tenant; não substitui campo corrigido sem política explícita. |
| Planejamento | Envelopes/provisionamento com realizado e reservado separados | RF-07/08/09/10 | Definir fonte de recursos, virada, déficits, faturas/parcelas, anualidades e liquidez; explicar por que dinheiro não está disponível. Modelo detalhado exige discussão. |
| Planejamento | Exportação fiel e segura | RF-12/21/29 | CSV literal protegido contra fórmulas, decimais/data inequívocos, nenhuma dupla soma pai/filho; escopo autorizado; backup restaurável inclui proteção e chaves conforme política. |
| Planejamento | Relatórios por área com drill-down igual ao agregado | RF-06/11/21 | Mesma consulta/escopo de evidência; filtros relativos/estáticos explícitos; simulação identificada; persistência de configurações privadas cifrada. |

As duas primeiras melhorias cabem na base em memória existente; as demais são requisitos/aceites propostos, e não implementações ou novas escolhas técnicas aprovadas. O usuário autorizou usar a pesquisa para melhorar o projeto, preservando decisões explícitas e pendências de segurança.

## O que não transpor

- Arquitetura local-first, SQLite, CRDT, chave derivada de senha e E2EE opcional como substitutos do monólito modular e do envelope/KMS aprovados.
- Compartilhamento de arquivos/orçamentos, transferência de propriedade e admin com concessão ampla de acesso financeiro.
- Conversão multimoeda por alteração do valor do movimento e anotação em texto: a documentação oferece workaround, não o modelo nativo auditável exigido por RF-14. Preservar valor/moeda originais e taxa/fonte/data. [A47]
- Transformar contas off budget em substituto de carteira por ativo, proventos e regras brasileiras de investimentos.
- Tratar pagamento de cartão/transferência própria como nova despesa consolidada porque cruza uma fronteira de orçamento.
- Modo de privacidade por efeito visual que deixa o valor real na superfície e exclui telas móveis.
- Heurísticas permissivas de deduplicação, fallback de zero em valor inválido ou logs com payload financeiro.
- Copiar conjunto visual, marca, instituições estrangeiras prioritárias ou código upstream para nossa stack.

## Fontes primárias por revisão

Todos os links abaixo fixam a revisão analisada. As páginas do site oficial também foram consultadas em 02/11/2026 (`https://actualbudget.org/docs/`, orçamento e sync); o snapshot versionado permite reproduzir a leitura. Caminhos indicados no texto são evidência estática; testes listados não foram executados.

[A01]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/README.md
[A02]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/LICENSE.txt
[A03]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/package.json
[A04]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/PRODUCT.md
[A05]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/DESIGN.md
[A06]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/accounts/index.md
[A07]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/types/models/transaction.ts
[A08]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/budget/envelope.ts#L98
[A09]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/getting-started/tracking-budget.md
[A10]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/transfer.ts#L47
[A11]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/transactions/transfers.md
[A12]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/accounts/Reconcile.tsx
[A13]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/accounts/reconciliation.md
[A14]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/accounts/sync.ts#L639
[A15]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/accounts/sync.ts#L835
[A16]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/merge.ts#L13
[A17]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/rules/rule.ts#L126
[A18]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/transaction-rules.ts
[A19]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/import/parse-file.ts
[A20]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/modals/ImportTransactionsModal/ImportTransactionsModal.tsx
[A21]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/filters/AppliedFilters.tsx
[A22]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/hooks/useTransactionFilters.ts
[A23]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/transactions/filters.md
[A24]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/hooks/useTransactionBatchActions.ts
[A25]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/transactions/split-transactions.md
[A26]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/rules/rule.ts#L26
[A27]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/schedules.md
[A28]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/schedules/occurrences.ts
[A29]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/reports/index.md
[A30]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/reports/custom-reports.md
[A31]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/reports/graphs/showActivity.ts#L35
[A32]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/CommandBar.tsx
[A33]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/modals/KeyboardShortcutModal.tsx
[A34]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/PrivacyFilter.tsx#L44
[A35]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/i18n.ts
[A36]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/contributing/project-details/architecture.md
[A37]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/package.json
[A38]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/crdt/package.json
[A39]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/sync/index.ts
[A40]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/getting-started/sync.md
[A41]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/encryption/encryption-internals.ts
[A42]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/sync-server/src/services/secrets-service.js
[A43]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/config/multi-user.md
[A44]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/shared/util.ts#L418
[A45]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/export/export-to-csv.ts
[A46]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/budgetfiles/backups.ts#L106
[A47]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/budgeting/multi-currency.md
[A48]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/advanced/bank-sync/pluggyai.md
[A49]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/contributing/testing.md
[A50]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/e2e/accounts.mobile.test.ts
[A51]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/accounts/sync.test.ts
[A52]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/transfer.test.ts
[A53]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/merge.test.ts
[A54]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/sync/sync.property.test.ts
[A55]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/e2e/accounts.test.ts
[A56]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/e2e/transactions.mobile.test.ts
[A57]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/experimental/index.md
[A58]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/experimental/budget-automation.md
[A59]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/experimental/monte-carlo-analysis.md
[A60]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/demo.png
[A61]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/e2e/transactions.mobile.test.ts-snapshots/Mobile-Transactions-creates-a-transaction-via-footer-button-1-chromium-linux.png
[A62]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/sync-server/src/app-pluggyai/pluggyai-service.js
[A63]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/mobile-client/package.json
[A64]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/transactions/tags.md
[A65]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/budgeting/credit-cards/index.md
[A66]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/docs/docs/transactions/payee-locations.md
[A67]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/accounts/Header.tsx
[A68]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/budget/tracking.ts
[A69]: https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/desktop-client/src/components/filters/FiltersMenu.tsx
