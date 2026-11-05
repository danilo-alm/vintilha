# Análise comparativa de finanças pessoais e melhorias no Vintilha

Pesquisa e implementação local em **02/11/2026**. Pedido: analisar Maybe, Actual Budget, Firefly III e ezBookkeeping por subagentes, consultar seus códigos e aproveitar os pontos fortes relevantes. O resultado reúne este relatório, quatro estudos aprofundados e uma entrega funcional sobre o ciclo sintético existente. A popularidade indicada no pedido motivou a seleção; não foi auditado um ranking por estrelas e ela não é usada como evidência de qualidade ou segurança.

## Resultado e leitura recomendada

As quatro referências resolvem problemas distintos. **Maybe** é particularmente útil para pensar patrimônio, investimentos e proveniência por campo. **Actual** se destaca na rotina de orçamento, conciliação, importação e operação eficiente do livro. **Firefly III** oferece referências fortes de operações relacionadas, classificação, regras determinísticas, recorrências e relatórios. **ezBookkeeping** oferece jornadas distintas de desktop/celular e exploração do mesmo recorte em consulta, tabela e gráfico. Isso recomenda fortalecer a rotina verificável do Vintilha e completar os módulos já desejados, preservando sua stack e suas regras brasileiras.

A entrega local concretiza quatro melhorias:

1. **Categorização em lote com prévia:** seleção explícita de até 25 receitas/despesas, comparação da categoria anterior com a nova, contagem de alterações e itens sem mudança, cancelamento e aplicação atômica com versões esperadas. Transferências são recusadas nesse fluxo.
2. **Consultas rápidas:** pendentes e receitas/despesas sem categoria, mantendo conta, período e outros filtros compatíveis. “Sem categoria” deixa de incluir transferências próprias, cuja categoria é intencionalmente nula. A contagem representa operações, não pontas.
3. **Lista mais informativa:** favorecido/recebedor, categoria e tags aparecem junto da operação, evitando abrir detalhes apenas para identificar sua classificação. Identidade da conta, valores exatos, origem e acesso ao detalhe continuam presentes.
4. **CSV do recorte autorizado:** exporta somente as pontas dos movimentos consultados, com status, sinal, valores decimais exatos, origem, categorias/tags e metadados do recorte. Há confirmação explícita de conteúdo sensível e proteção contra fórmulas em texto. Não é exportação integral ou backup.

As funcionalidades estão em `/sandbox/transactions`, com o espaço sintético habilitado. São melhorias parciais de RF-02/03/06/12/23/24/25/28; não concluem esses requisitos nem introduzem persistência financeira real. Os [critérios e verificações](melhorias-comparativo.md) delimitam a implementação.

Para aprofundar, consulte os estudos completos:

| Estudo | Ênfase |
| --- | --- |
| [Maybe](referencias/maybe.md) | Inventário funcional, patrimônio, investimentos, busca/lote, wizard de importação, precedência por campo, sync e IA. |
| [Actual Budget](referencias/actual-budget.md) | Envelopes/tracking, conciliação, regras, importação/reconciliação, UI/teclado, sync/E2EE e CSV. |
| [Firefly III](referencias/firefly-iii.md) | Livro, divisões, regras, recorrências/assinaturas, orçamento/metas, relatórios, API e operação. |
| [ezBookkeeping](referencias/ezbookkeeping.md) | Desktop/mobile observados, consulta/tabela/gráfico, formatos de importação, multimoeda/fuso, IA/MCP e exportação. |

## Método, snapshots e limites

Cada projeto teve uma investigação dedicada de subagente. Os quatro repositórios públicos foram clonados fora do checkout do Vintilha. A investigação combinou fontes oficiais na web e leitura de rotas, entidades, serviços, UI, adaptadores, configuração e testes. Os links dos estudos usam o SHA inspecionado; páginas oficiais de documentação e a demo podem mudar. Código/testes encontrados demonstram a intenção e a implementação examinada, sem provar que uma jornada passou em execução.

| Projeto | Snapshot de código | Commit | Identificação/licença observada |
| --- | --- | --- | --- |
| Maybe | [`77b5469832758d1cbee1a940f3012a1ae1c74cd3`](https://github.com/maybe-finance/maybe/tree/77b5469832758d1cbee1a940f3012a1ae1c74cd3) | 24/07/2025 | Raiz AGPLv3; GitHub informa arquivo em 27/07/2025. Referência histórica, sem manutenção ativa anunciada. |
| Actual | [`741d1615b7a818784f7859269430a003753a40dd`](https://github.com/actualbudget/actual/tree/741d1615b7a818784f7859269430a003753a40dd) | 02/11/2026 | Release 26.11.0 identificada; raiz MIT, manifesto do core ISC. |
| Firefly III | [`d65e916130c91d8f13ca808ca088d225ddd9a939`](https://github.com/firefly-iii/firefly-iii/tree/d65e916130c91d8f13ca808ca088d225ddd9a939) | 26/10/2026 | Versão declarada 6.7.9; AGPL-3.0-or-later. Main não equivale necessariamente à imagem publicada. |
| ezBookkeeping | [`afc3cc6a67c606843c9053467c3ed31659b2a6b9`](https://github.com/mayswind/ezbookkeeping/tree/afc3cc6a67c606843c9053467c3ed31659b2a6b9) | 02/11/2026 | Manifesto 2.2.0; MIT. Demo observada identifica 2.2.0-dev, commit bed2e39, distinto do clone. |

Não foram instaladas dependências nem executados scripts/testes dos repositórios externos. No Maybe, a interface foi analisada pelo código; no Actual, também por duas imagens oficiais; no Firefly, por templates e três imagens oficiais históricas de 2020, sem apresentá-las como UI atual; no ezBookkeeping, também por navegação na demo pública em desktop e celular. Não houve auditoria completa de segurança, benchmark de recursos, validação de condições comerciais ou certificação de acessibilidade dos concorrentes. As suítes executadas nesta entrega pertencem ao Vintilha.

Não foram incorporados código, bibliotecas ou assets desses projetos. A identificação das licenças registra a fonte e não constitui autorização para transplantar implementação ou marca. Os comportamentos foram implementados originalmente com as ferramentas aprovadas no Vintilha.

## Comparação funcional

Esta matriz resume recursos observados e lacunas relevantes. A evidência detalhada está nos estudos; “não identificado” significa ausência nos caminhos inspecionados, não prova de inexistência absoluta no projeto/ecossistema.

| Área | Maybe | Actual Budget | Firefly III | ezBookkeeping | Consequência para o Vintilha |
| --- | --- | --- | --- | --- | --- |
| Orientação | Patrimônio e consolidação de ativos/passivos | Orçamento e rotina de movimentações | Controle financeiro, classificação e automação | Escrituração cotidiana e exploração | Visão geral compacta; cada área aprofunda sua própria rotina, conforme D-27. |
| Contas | Tipos de ativos/dívidas, valuations e estado de sync | On/off budget, fechamento/reabertura, saldo inicial | Ativos, passivos e contrapartes contábeis | Hierarquia em dois níveis e identidade visual | Múltiplas instituições equivalentes, arquivo preservando histórico e saldo segundo D-28. |
| Livro e classificação | Recebedor, categoria, tags, notas, lote | Livro denso, splits, filtros, lote e atalhos | Grupos/journals, splits e busca tipada | Lista, calendário, templates, lote e filtros | Enriquecer a lista; categoria, tags, contraparte e orçamento permanecem conceitos distintos. |
| Transferências | Pares e sugestões revisáveis | Vínculo entre contas e tratamento do orçamento | Duas pontas por journal | Registros relacionados | Uma operação consistente; pontas por conta/data; consolidado exclui consumo; sugestões não viram fatos. |
| Conciliação | Relações e qualidade do histórico; regras distintas de abertura | Saldo alvo, diferença, compensação e trava | Conta/período, seleção, diferença e ajuste explícito | Conferência/ajuste de saldo observados | Implementar referência de saldo e conciliação sem inventar ajuste para esconder lacunas. |
| Orçamento | Mensal, esperado/real e alocações | Envelopes e tracking, sobras e recursos futuros | Limites e modos de rollover/reset | Estatísticas de gasto; envelopes/metas/provisões equivalentes não demonstrados | RF-07 aceita limites e envelopes; disponibilidade, reserva e previsão devem ter bases explícitas. |
| Recorrências e agenda | Sem motor equivalente completo identificado no inventário | Schedules, regras e associação a movimentos | Séries, jobs, bills/subscriptions e calendário | Templates, transações agendadas e configuração de frequência | Separar série, ocorrência prevista e pagamento; associar sem duplicar. |
| Metas e reservas | Relação patrimonial; sem módulo equivalente completo identificado | Categorias e alocações planejadas | Piggy banks e eventos de reserva | Recursos de acompanhamento conforme estudo | Reservar não gera consumo; impedir alocação silenciosamente duplicada. |
| Investimentos | Holdings, trades, securities, preço e histórico | Contas off budget não equivalem à carteira por ativo | Patrimônio/passivos; não substitui carteira RF-11 | Acompanhamento de contas/valores não substitui RF-11 | Maybe inspira decomposição; quantidades/proventos brasileiros seguem D-11/19 e regras próprias. |
| Cartões | Conta de passivo com atributos de crédito | Passivo/pagamento por transferência | Tipos de conta e passivo | Tipos de conta e movimentos | Nenhum código analisado foi validado como motor brasileiro completo de fechamento/fatura/parcelas/estornos. |
| Importação | Wizard com formato, sinais, limpeza, mapeamento e confirmação | Reconciliação reutilizada na prévia/aplicação, regras e formatos | Importador é aplicativo separado do core | Muitos formatos e mapeamento/regras por fonte | CSV/OFX com prévia e resultado por linha; idempotência e sobreposição têm contratos próprios. |
| Portabilidade | Exportações assíncronas da família | CSV, backup, API e migrações | Endpoints por entidade e exportação ampla | Exportação do recorte e migração entre ferramentas | CSV filtrado entregue; exportação integral futura inclui vínculos, histórico e arquivos protegidos. |
| Relatórios | Patrimônio, fluxo e gráficos | Exploração, filtros e relatórios | Relatórios por tipo/conta/período | Consulta, tabela e gráfico no mesmo explorador | Uma base autorizada por recorte para tela, gráfico, exportação e explicação. |
| IA | Chat com ferramentas e categorização | Não identificado um núcleo equivalente de chat/insights LLM | Core declara não incorporar IA | Reconhecimento de texto/recibo, gráfico assistido, MCP | OpenAI opcional; prévia e confirmação de sugestões, números determinísticos, evidências. |
| UI e idiomas | Sidebar, drawers, navegação móvel e componentes | Densidade eficiente, teclado, filtros e formulário móvel | Navegação ampla, tabela e detalhe completo | Aplicações desktop/mobile com lógica compartilhada | Mesmas jornadas no celular/tablet/desktop e pt-BR/en; evitar duplicar dois produtos visuais. |
| Arquitetura | Rails/Hotwire, PostgreSQL, Sidekiq/Redis | Monorepo TS, SQLite/local-first/CRDT e wrappers | PHP/Laravel e importador separado | Go + Vue, desktop/mobile e múltiplos bancos | Preservar Next/React/TypeScript, PostgreSQL/Drizzle, pg-boss e portas/adaptadores. |

## Achados que justificam as mudanças locais

### Maybe: reduzir o trabalho repetitivo e preservar intenção

O livro permite seleção e edição coletiva; o backend limita IDs à família e realiza `bulk_update!` em transação. Regras mostram a quantidade afetada antes da execução. Isso motivou seleção e prévia no Vintilha. Acrescentamos checagem de versões e comparação anterior/depois; essas garantias não foram encontradas integralmente naquele caminho upstream. [Lote](https://github.com/maybe-finance/maybe/blob/77b5469832758d1cbee1a940f3012a1ae1c74cd3/app/models/entry.rb), [confirmação de regra](https://github.com/maybe-finance/maybe/blob/77b5469832758d1cbee1a940f3012a1ae1c74cd3/app/views/rules/confirm.html.erb).

`Enrichable` também fornece uma referência valiosa de prioridade por campo: editar um nome/categoria deve prevalecer sobre enriquecimento posterior. A garantia depende de cada caminho; o processador Plaid inspecionado ainda atribui valor/data diretamente. A proposta para futuras importações do Vintilha é separar original, normalização e sobreposição manual por campo, com fonte e revisão. A implementação atual preserva origem e acrescenta revisões de categoria; ainda não existe reimportação ou motor de precedência por campo. [Concern](https://github.com/maybe-finance/maybe/blob/77b5469832758d1cbee1a940f3012a1ae1c74cd3/app/models/concerns/enrichable.rb).

### Actual: uma rotina que usa o mesmo conjunto do início ao fim

Actual concentra seleção, filtros, totais e edição no livro. Sua reconciliação de importação reaproveita o matching na prévia e na publicação, preservando correções e evitando reutilizar o mesmo candidato. Isso reforça uma regra local: o plano de categorização é calculado pela mesma função na prévia e na aplicação, e o commit revalida todas as versões. Não introduzimos matching bancário, tolerância por datas ou deduplicação automática nesta entrega. O [estudo Actual](referencias/actual-budget.md) aponta os caminhos e as ressalvas da reconciliação.

A exportação de Actual neutraliza prefixos de fórmulas em texto. O CSV do Vintilha aplica proteção equivalente por implementação própria, mantém sinais numéricos autênticos e conserva vírgulas/aspas por quoting. Nunca passa um valor financeiro por `Number` para serializar. A conta, período, status e os demais filtros são os mesmos da consulta autorizada que alimenta lista e indicadores. Veja a [fonte de exportação](https://github.com/actualbudget/actual/blob/741d1615b7a818784f7859269430a003753a40dd/packages/loot-core/src/server/transactions/export/export-to-csv.ts).

### Firefly III: localizar, explicar e só então aplicar

A engine distingue `find()` de `fire()`, e os relatórios deixam conta e período explícitos. Isso motivou a prévia separada da aplicação e os atalhos operacionais da lista. O lote atual muda apenas categoria; não há motor de regras com capacidade de alterar valores, excluir lançamentos ou disparar automações. A seleção e os conflitos são tratados como uma unidade. [Engine](https://github.com/firefly-iii/firefly-iii/blob/d65e916130c91d8f13ca808ca088d225ddd9a939/app/TransactionRules/Engine/SearchRuleEngine.php).

Pendência bancária, classificação incompleta e conciliação são problemas distintos. Os atalhos locais “pendentes” e “sem categoria” não constituem fila de duplicação/conciliação RF-04. Manter esse vocabulário evita apresentar uma funcionalidade pequena como módulo completo. A coluna de categoria não sinaliza transferência como trabalho incompleto: em nosso domínio, essa ausência é a regra correta.

### ezBookkeeping: explorar e transportar um recorte compreensível

A demo observada oferece lista com categoria/conta/tags/descrição, calendário, resumos por período e exploração por consulta/tabela/gráfico. A API de exportação reutiliza filtros e UID do contexto. Isso motivou exibir a classificação na lista e exportar o recorte consultado, em vez de oferecer um download com escopo diferente. [Exportação](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/api/data_managements.go), [operações em lote](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/services/transactions.go).

O serializador textual inspecionado substitui delimitadores por espaço. A implementação local preserva o conteúdo com escape CSV e também neutraliza fórmulas, sem copiar esse mecanismo. O arquivo do Vintilha tem granularidade declarada de **ponta de movimento**: uma transferência completa gera duas linhas com o mesmo ID de operação e sinais opostos; o filtro de uma conta/data inclui apenas a ponta correspondente. Isso permite conferir caixa por conta sem transformar transferência em receita/despesa. [Serializador examinado](https://github.com/mayswind/ezbookkeeping/blob/afc3cc6a67c606843c9053467c3ed31659b2a6b9/pkg/converters/default/default_transaction_plain_text_data_table.go).

## Lições de interface a conservar no restante do produto

- **Hierarquia com continuidade:** resumo compacto → área → operação/evidência. O patrimônio do Maybe e os relatórios do Firefly ajudam a organizar a leitura; os gráficos não substituem tabelas exatas nem significam dados bancários completos.
- **Informação no lugar da tarefa:** recebedor, conta, categoria/tags e estado devem estar na lista; cobertura, atualização e origem devem acompanhar o número afetado. Um detalhe completo fica disponível sem obrigar navegação para cada conferência.
- **Densidade adaptada à tela:** Actual favorece comparação no desktop; ezBookkeeping evidencia a importância de ações centrais e navegação por toque no celular. O Vintilha mantém componentes e jornadas compartilhados, com adaptação de layout, sem duplicar regras financeiras.
- **Mudanças compreensíveis:** seleção e contagem explícitas; anterior/depois; estado de envio; conflito recuperável; foco ao cancelar, aplicar e baixar. Sugestões futuras de IA devem usar o mesmo padrão revisável.
- **Filtros que explicam o resultado:** preservar contexto no detalhe e exportação. Chips removíveis, consultas salvas e expressão AND/OR são evolução útil, a testar com o volume real; os atalhos atuais usam os filtros existentes e não introduzem linguagem de consulta.
- **Privacidade e idiomas consistentes:** mascarar também texto acessível e gráficos; não revelar em hover nem desativar no celular. Exportação exige confirmação própria. pt-BR e inglês recebem a mesma jornada; idioma não muda moeda ou sinal do valor.

As referências visuais dos estudos têm datas e níveis de evidência diferentes. Não se usa screenshot histórico como teste de responsividade atual ou aprovação de acessibilidade.

## O que não transplantar

O contrato do Vintilha prevalece. São incompatibilidades identificadas na pesquisa, sem alegar vulnerabilidade explorada ou superioridade de implementação ainda inexistente no Vintilha:

| Padrão/limite observado | Tratamento no Vintilha |
| --- | --- |
| Compartilhamento de orçamento/família ou poderes administrativos amplos | D-29/D-31: um espaço exclusivo por usuário; admin sem leitura, edição ou impersonação financeira. |
| Modelos financeiros/arquivos em claro ou cifra de disco como proteção principal | AES-256-GCM/envelope e KMS próprios, DEKs por tenant/finalidade/versão; persistência real continua bloqueada até definição e validação. Não afirmar que a criptografia já foi implementada. |
| Arquitetura E2EE/local-first do Actual | Não adotar a promessa E2EE: no Vintilha backend/worker são autorizados a decifrar. Segredos bancários não podem ser considerados protegidos só pelo arquivo E2EE de outro produto. |
| Abertura de saldo estritamente antes de todo o histórico | D-28: referência anterior aos movimentos da própria data; histórico anterior exige revisão. |
| Câmbio ausente substituído por 1 ou tolerância/float em filtros de valor | Decimal exato, taxa/data/fonte explícitas; ausência de cotação limita o cálculo, sem inventar equivalência. |
| Desaparecer com posição sem cotação | Quantidade/histórico continuam visíveis; avaliação pode estar indisponível ou desatualizada. |
| Privacidade por opacidade/hover ou desligada em telas estreitas | Substituição do conteúdo sensível exibido e acessível em todas as telas. |
| Transferência necessariamente categorizada ou contada como gasto | Transferências próprias vinculadas ficam fora de consumo e de “sem categoria” no Vintilha. |
| Token em URL, logs com descrição/valor ou busca SQL sobre conteúdo privado em claro | Credenciais de servidor, diagnóstico sanitizado, autorização e filtros após abertura dos candidatos cifrados; o schema físico deve seguir a classificação de metadados aprovada em D-34. |
| Catálogo de importadores/provedores como prova de cobertura brasileira | Pluggy/brapi/OpenAI continuam nos adaptadores aprovados; condições/capacidades precisam de validação própria quando implementados. |

Os exemplos de implementação e as evidências de cada limite estão nos quatro estudos. A análise estática é pontual, não uma auditoria exaustiva de cada sistema.

## Melhorias propostas para os próximos ciclos

São refinamentos de requisitos existentes, autorizados como planejamento pelo pedido de aproveitar os achados. Não estabelecem novas escolhas de fornecedor, licença, persistência, método obrigatório de orçamento ou regra financeira ainda pendente.

| Prioridade e melhoria | Referências | RF / dependências | Critério de aceite antes de considerar entregue |
| --- | --- | --- | --- |
| Próxima base: referência inicial e conciliação | Actual + Firefly | RF-01/04; D-28 | Saldo por conta com data/base; diferença explícita; compensado e conciliado separados; histórico anterior revisável; ajuste justificado; dois tenants e várias contas. |
| Importação por etapas com plano de aplicação | Maybe + Actual + ezBookkeeping | RF-12/17; parsing, identidade de origem, storage/proteção | Formato de data/decimal/sinais independente do idioma; prévia igual ao commit; linhas rejeitadas com motivo; idempotência por origem/lote; sobreposição manual/bancária; importação vazia não apaga histórico. |
| Precedência por campo e automação revisável | Maybe + Firefly + Actual | RF-02/17/18; modelo de origem/revisão | Original imutável; normalização separada; campo corrigido não sobrescrito; regra versionada/ordenada; prévia antes/depois; nenhum efeito fora do tenant ou seleção; cancelamento e recuperação. |
| Cartões brasileiros completos | Lições de transferência/conciliação dos quatro | RF-03/05; políticas próprias de ciclos/estornos | Separar consumo, compromisso e caixa; compra e pagamento não duplicam gasto; parcelas/juros/estornos com datas e vínculos; mudança de ciclo e pagamento parcial testados. |
| Planejamento que explica disponibilidade | Actual + Firefly | RF-07/09/10; saldos e regras de cartão | Realizado, comprometido, reservado e projetado distintos; sobras/déficits explícitos; reserva sem despesa dupla; alocação sem duplicação; receita futura não apresentada como saldo disponível. |
| Série, ocorrência e associação com pagamento | Firefly + Actual + ezBookkeeping | RF-08/10/17; regras civis e jobs | Pular/editar ocorrência ou série futura; previsão não é efetivação; correspondência revisável; reexecução não duplica; fim de mês/feriado/fuso cobertos conforme política aprovada. |
| Posições e patrimônio explicáveis | Maybe | RF-11/14; D-19, dados de mercado e precisão por campo | Histórico de quantidades/referências; aportes separados da variação; provento unitário/total com base elegível; posição continua sem preço; não inventar custo/rentabilidade. |
| Exploração com consultas salvas e gráficos do recorte | Actual + ezBookkeeping + Firefly | RF-06/21/23; filtros privados e estratégia de consulta | Mesmos IDs/totais na tabela/gráfico/exportação; consultas do próprio tenant; privacidade e teclado; tabelas exatas; sem paginar antes de filtrar conteúdo cifrado. |
| Portabilidade integral e restauração | Os quatro | RF-12/21/29; esquema versionado, objetos protegidos e backup | Categorias/regras/revisões/relações/parcelas/metas/referências a anexos; segredos excluídos do export comum; restore conserva tenant, conteúdo e vínculos; validar com banco/storage reais. |
| Assistência sobre ferramentas calculadas | Maybe + ezBookkeeping; autonomia sem IA do Firefly | RF-18 a RF-22/30; autorização, modelo/custos a definir | IA opcional, consentimento e contexto mínimo; ferramentas internas com escopo; valores/evidências do domínio; sugestões revisáveis; prompt injection e falhas sem afetar cálculo. |

A frente de identidade, cifra, RLS, armazenamento e recuperação permanece transversal. O estudo de outras aplicações não fecha os detalhes criptográficos pendentes nem aprova metadados financeiros em claro. O [plano completo](plano-implementacao.md) continua cobrindo todos os módulos; estas prioridades não retiram escopo e não substituem a discussão das decisões em aberto.

## Rastreabilidade da entrega

O contrato do produto, a arquitetura aprovada, D-01 a D-34 e o catálogo RF-01 a RF-30 permanecem como base. A aprovação D-34 da classificação de metadados ocorreu após esta análise e não altera as melhorias implementadas, que continuam sintéticas. A [matriz da melhoria local](melhorias-comparativo.md) descreve rotas, arquivos, CSV, cenários executados e limites. O [registro de decisões e fontes](decisoes-e-fontes.md) registra a autorização de pesquisa/adaptação como histórico desta entrega, sem criar outras decisões técnicas permanentes.
