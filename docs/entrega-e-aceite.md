# Entrega e critérios de aceite

## Operações, cadastro e mercado em Investimentos — 06/11/2026

- Ao abrir o registro de operação, o último preço disponível aparece como sugestão editável e datada, com aviso de atraso. Se o preço chegar depois de uma edição, o campo preserva a entrada. Na ausência de preço, o formulário orienta o preenchimento manual.
- Compra sintética de três unidades por R$ 100,00 mais R$ 4,50 de custos registra preço unitário de R$ 33,333333, total negociado de R$ 100,00 e total com custos de R$ 104,50. O preço digitado por unidade é usado diretamente. Se houver cotação na data, a tela informa que ela foi mantida. Aceitar a sugestão de mercado intacta salva a operação sem cotação manual.
- O preço de mercado aparece junto à identidade do ativo e, quando ausente, mostra um traço com orientação. O gráfico usa fechamentos reais e oferece 5 dias, 1 mês e 3 meses conforme a série disponível. Gráficos de Investimentos preservam os dados sem a ação “Ver valores e registros”. O painel de mercado e as cotações exibem origens em termos genéricos e a persistência conserva a proveniência.
- Buscar por ticker ou empresa sugere ticker, nome e classe, com duplicatas identificadas só no espaço atual. A listagem fica em um checkbox único separado do tipo; para criptoativos, ele permanece visível, desabilitado e desmarcado. O cadastro manual continua disponível. ON e PN usam a mesma classe de ação. Cotações digitadas aceitam manual, fechamento e valor patrimonial da cota. Registrar o preço de mercado ainda pode atribuir a natureza atrasada.
- Exercitar fluxos com teclado e toque, em pt-BR e inglês, nos temas claro e escuro e em celular, tablet e desktop, com e sem dados de mercado. Ver [dados de mercado](dados-de-mercado.md#ajustes-de-06112026) e [RF-11](requisitos-funcionais.md#rf-11--patrimônio-investimentos-e-dívidas).

`npm run test:coverage` passou com 2.525 testes em 62 arquivos, dentro dos limites existentes. `npm run test:integration` passou com 87 testes. TypeScript, lint, formatação e paridade das 3.058 chaves pt-BR/en passaram. A inspeção visual usou dados sintéticos em 360, 768 e 1440 px, nos dois idiomas e temas, com nomes longos, valores extremos e ausência de preço.

`npm run test:e2e` teve 446 de 453 casos aprovados, incluindo a captura temporária, os 18 cenários dos arquivos de Investimentos e a auditoria de 117 páginas. Quatro falhas do diálogo de cadastro vinham do seletor que confundia a busca por ticker com o campo Tipo. A reexecução de `tests/e2e/dialog-audit.test.ts` passou nos quatro casos corrigidos e em 25 de 26 no total, com um timeout na Agenda. A rodada integral também teve três timeouts fora de Investimentos, na preferência de tema, na busca do aviso de conta alheia e na abertura da edição de uma movimentação. As jornadas usaram Chrome, serviços descartáveis e dublê local do provedor de mercado.

## Movimentação na conciliação — 03/11/2026

Solicitado pelo usuário: a conciliação aberta com diferença de saldo oferece “Adicionar movimentação” junto à orientação para localizar o movimento faltante. O modal reutiliza o formulário completo de lançamentos, mantém a conta conferida fixa e preserva outras contas para o destino de transferências. Valor e data não são inferidos da diferença. Ao salvar, fecha o formulário, conserva a rota/período e atualiza os dados da conferência; “Registrar ajuste” continua disponível. Conciliação fechada ou sem diferença não mostra a nova ação.

Validação: TypeScript, lint global, formatação dos arquivos envolvidos, 2.507 chaves pt-BR/en e `git diff --check` passaram. **113/113 testes** de lançamentos, módulos pendentes e limites de texto passaram. QA em cópia temporária com página/formulário reais e serviços/respostas sintéticos: **12 combinações** de pt-BR/en, claro/escuro e 360/768/1440 px, conta fixa mesmo com outra conta em primeiro lugar, moeda correta, destino de transferência em outra moeda, envio e permanência na rota, ação oculta após saldo correspondente e em conferência fechada, sem erros JavaScript ou overflow horizontal. Também foi verificada recuperação após erro de envio sem perder os campos. Capturas de celular, tablet e desktop inspecionadas. Este QA não grava no banco persistente nem substitui a jornada de integração PostgreSQL.

## Limites de texto livre — 03/11/2026

Refinamento solicitado pelo usuário: limites de caracteres coerentes entre interface e servidor, áreas de texto com tamanho fixo, sem redimensionamento manual e com rolagem interna. A justificativa da conciliação é opcional e aceita até 300 caracteres, com contador atual/máximo e confirmação explícita ao enviar vazia (inclusive só espaços); os demais limites estão em [interface e I18n](interface-i18n.md#limites-de-texto-livre--03112026). Texto excessivo, inclusive preenchimento com espaços, é recusado antes da normalização, sem truncar dados existentes.

Verificações executadas nesta alteração:

- 12/12 testes direcionados em `tests/unit/text-limits.test.ts`: fronteiras de tamanho, acentos, normalização e recusa de justificativa excessiva sem gravar lançamentos, com adaptadores sintéticos em memória.
- QA em cópia temporária da aplicação, sem banco/credenciais: componente real do modal de ajuste com prévia sintética interceptada; 12 combinações de pt-BR/en, claro/escuro e 360/768/1440 px. Cancelamento e Escape preservaram a justificativa; o envio vazio só ocorreu após confirmação. Colagem respeitou 300/500 caracteres, arraste não alterou altura nem largura, sem overflow horizontal ou erros JavaScript. Capturas de celular, tablet e desktop inspecionadas. Isso não constitui uma jornada persistente completa nem certificação de acessibilidade.
- Build, TypeScript, lint global, formatação dos arquivos alterados, equivalência de 2.505 chaves pt-BR/en, links locais/âncoras dos documentos funcionais e `git diff --check` passaram.
- Suíte geral executada após o refinamento da justificativa: 279/281 testes passaram. Duas falhas alheias aos limites em `administration.test.ts` e `public-home.test.ts`: expectativa `/app/accounts` versus destino `/app`; não foram corrigidas nesta alteração.

Ciclo persistente em 02/11/2026: o [aceite da primeira fatia de identidade/proteção/contas](fundacao-persistente.md) separa PostgreSQL/RLS reais nos testes, autenticação/MFA e jornada de navegador dos requisitos ainda pendentes. Não conclui RF inteiros nem autoriza produção privada. A [classificação de identidade](classificacao-autenticacao.md) mantém e-mail legível por escolha expressa do usuário. O aceite sintético anterior é histórico.

Atualização em 03/11/2026: ver [pendências implementadas](modulos-pendencias.md), com o que foi verificado e o que continua pendente. Não libera dados reais em produção.

Atualização posterior em 02/11/2026: as jornadas demo/sandbox e suas APIs foram removidas; critérios abaixo que dependem dessas interfaces descrevem apenas evidência histórica.

**Atualização em 01/11/2026:** o [ciclo local](ciclo-local-contas-lancamentos.md) entrega um recorte sintético de contas, movimentos, categorias/tags, transferências e indicadores com evidências. A matriz por funcionalidade distingue resultados reais de testes, limitações e cenários futuros; não conclui RF inteiros nem proteção de produção.

Os [cenários reutilizáveis](cenarios-sinteticos.md#fronteiras-e-critérios-de-aceite) acrescentam carga explícita de dados fictícios e reposição do espaço para exploração manual. Seus critérios estão documentados separadamente e ainda não foram executados como testes nesta alteração.

Estado em 31/10/2026: requisitos funcionais e diretrizes técnicas documentados; fundação visual e dashboard sintético executáveis, com entrega parcial de interface descrita em [fundação visual](fundacao-visual.md). Nenhuma etapa financeira está concluída ou validada com contas reais. A [base da aplicação](base-aplicacao.md) acrescenta identificação de contas sintéticas, casos de uso com acesso isolado em memória e Docker web. O [plano revisável](plano-implementacao.md) detalha rotas de todo o catálogo e dependências, sem marcar a etapa financeira como concluída. As etapas propõem uma sequência sem reduzir escopo. [Arquitetura](arquitetura-tecnica.md), [configuração](configuracao.md) e [segurança multi-tenant](seguranca-multitenant.md) aplicam-se desde a base.

## Aceite da landing pública — 02/11/2026

Os [critérios da landing](landing-publica.md#critérios-de-aceite) cobrem home pública, CTAs por sessão/autorização, ausência de dados privados, imagens fictícias, conteúdo fiel ao estágio, teclado, responsividade, temas e idiomas. A rota `/` deixa de redirecionar automaticamente; login, autorização e RLS não são flexibilizados.

## Recorte de aceite da fundação visual

- Executar sem `.env`, banco, credenciais ou integrações; dados identificados como sintéticos em ambos os idiomas.
- Navegação por seções reais; próximos módulos identificados como não implementados.
- Período e conta alteram fixtures dos resumos e movimentações; tipo filtra a amostra e oferece estado vazio recuperável. Listas de contas/cartões continuam mostrando todos os exemplos no período selecionado, conforme rótulo da tela.
- Temas claro/escuro/sistema e idioma persistentes; ocultação visual cobre valores e proporções, inclusive após filtros/troca de idioma.
- pt-BR/en com as mesmas chaves, moeda BRL e dia de negócio preservados; nomes institucionais e descrições originais mantidos.
- Sem rolagem horizontal nas larguras verificadas; controles rotulados, teclado, foco e fallback sem logo. Evidências e limites em [fundação visual](fundacao-visual.md).

Estes critérios não substituem os cenários financeiros abaixo nem autorizam uso de dados privados. Identidade final dos produtos, logos, todos os estados de integração e demais fluxos seguem pendentes.

## Aceite parcial da base de contas sintéticas

O [plano](plano-implementacao.md) define a etapa A: criar/consultar/editar/favoritar/arquivar/restaurar identificação de contas; isolar espaços e reautorizar cada operação; recusar escopo forjado e versão desatualizada; estados vazios/erros recuperáveis; pt-BR/en, temas e reflow; Docker dev com Watch e produção web com sandbox recusado. A [base](base-aplicacao.md#verificações-executadas) registra o que foi efetivamente executado, inclusive os limites e a reexecução direcionada do cenário corrigido.

Esse aceite não inclui saldo inicial, autenticação real, persistência, RLS, criptografia, integração ou backup. O escopo financeiro e suas etapas abaixo permanecem desejados. Próximo passo: definir as lacunas da etapa B antes de implementar identidade real e persistência cifrada.

## Aceite da navegação por área — D-27

A visão geral tem resumo e atalhos; contas, movimentações, cartões e investimentos possuem páginas próprias. A navegação deve indicar a URL ativa, aceitar entrada direta/voltar, preservar filtros na demo e manter privacidade ao circular pelas páginas e pelo catálogo. Investimentos apresenta preparação explícita enquanto não houver carteira/cálculos implementados. Matriz responsiva, idiomas, temas, teclado e evidências desta alteração estão em [navegação por área](navegacao-por-area.md#verificação).

## Aceite parcial da interface funcional — D-32

A [matriz da interface funcional](interface-funcional.md) cobre a composição visual aplicada aos fluxos existentes, indicadores e gráficos mensais/por categoria calculados, evidências, privacidade e recuperação. A entrega permanece exclusivamente sintética em memória. Os módulos das etapas seguintes, saldo inicial/cálculo e proteção de produção continuam pendentes.

## Etapa 0 — Detalhamento técnico e prova de viabilidade

### Entregáveis esperados

- Stack e conectores aprovados registrados; detalhar contratos, modelo de dados e decisões ainda pendentes.
- Modelo aprovado: AES-256-GCM na aplicação, envelope e Google Cloud KMS em produção. Detalhar formato/chaves e validar efeitos em persistência, busca, relatórios e recuperação antes de produção com dados privados reais. Isolamento multi-tenant é requisito inicial; backend é confiável, sem E2EE.
- Implementar o schema conforme a [classificação de metadados aprovada](metadados-consultaveis.md). Medir consultas e documentar inferências antes de fixar índices adicionais.
- Validar PostgreSQL/RustFS locais e contratos de conexão para banco/storage externos, incluindo permissões, pools e operações S3 usadas.
- Validação do Meu Pluggy com duas instituições distintas efetivamente disponíveis ao proprietário.
- Conferência de cobertura de conta/cartão, representação de parcelas/faturas, período disponível e identidade institucional.
- Definição de dados monetários, saldos, datas, proveniência, tratamento de duplicações e relações entre produtos.
- Prova do adaptador brapi: implementada em desenvolvimento em 05/11/2026 com dublê em loopback ([dados de mercado](dados-de-mercado.md)), sem chamada real nem plano pago. Falta validar contra a API real com token e amostra de ações, FIIs, ETF/BDR e ativo sem preço. Cobertura de posições de investimentos segue conforme [avaliação do módulo](investimentos.md), sem sincronização de custódia.
- Proposta de design com identidade própria, estados, temas e exemplos em celular/desktop, pt-BR/inglês.
- Plano de proteção de segredos, recuperação e execução por Docker/Compose.

### Saída da etapa

Limitações externas conhecidas, decisões técnicas registradas e fluxo completo proposto de conectar, consultar, revisar e recuperar dados. A prova com dados reais depende de configuração segura pelo proprietário; a tarefa atual não solicita chaves nem conecta bancos.

## Etapa 1 — Base financeira confiável

Escopo: RF-01 a RF-06, RF-12, RF-16, RF-17 e a base de RF-23 a RF-29.

- Contas, cartões/faturas/parcelas, transações, transferências, conciliação, fila de revisão e dashboard.
- Meu Pluggy funcional, importação CSV/OFX, identificação por instituição e portabilidade básica.
- Interface responsiva, pt-BR e inglês, acesso seguro, isolamento multi-tenant, criptografia aprovada da persistência, object storage para documentos e backup/restauração de banco e objetos.

Saída: uso diário com dados conectados e números verificáveis. O produto ainda terá módulos de planejamento e IA a entregar.

## Etapa 2 — Planejamento e primeira experiência completa de IA

Escopo: RF-07, RF-08, RF-15 e RF-18 a RF-22, ampliando RF-06, RF-23 a RF-25.

- Orçamentos por categoria, provisões, recorrências, agenda e central de notificações.
- OpenAI com chave própria; categorização assistida, chat com evidências, insights e fechamento mensal.
- Relatórios numéricos utilizáveis sem IA, exportações e agendas executadas no servidor.

Saída: a primeira versão combina automação bancária, acompanhamento, orçamento e explicações verificáveis. Não significa que o catálogo integral esteja concluído.

## Etapa 3 — Planejamento avançado e patrimônio

Escopo: RF-09 a RF-11, RF-14 e evolução de RF-07, RF-20, RF-21.

- Metas, reserva, disponível para gastar, cenários e projeção por conta/consolidada.
- Aba de investimentos com posições manuais por ativo/conta, avaliações, operações, proventos e sincronização conforme cobertura; dívidas, outros ativos, evolução patrimonial e multimoeda.
- Orçamento por envelopes e comparações avançadas.

Saída: visão de curto e longo prazo com premissas auditáveis e sem duplicações entre caixa, investimentos, reservas e passivos.

## Etapa 4 — Espaço exclusivo, administração e extensibilidade

Escopo: RF-13 revisado por D-29, RF-30 e evolução de RF-28. O isolamento entre tenants e a proteção criptográfica pertencem à base e não aguardam esta etapa.

- Um espaço exclusivo por usuário; isolamento e proibição de acesso financeiro alheio inclusive para admin. Acertos e reembolsos registrados somente pelo usuário no próprio espaço, sem convites ou colaboração.
- API documentada e integração MCP com escopos e revogação.
- Reavaliação obrigatória do caminho de aquisição bancária antes de oferecer coleta de contas de outras pessoas.

Saída: espaços exclusivos com isolamento verificado, administração operacional limitada e integrações autorizadas. Nenhuma contratação comercial fica presumida.

## Cenários de aceite funcional

Usar dados sintéticos ou dados reais somente no ambiente pessoal autorizado. Estes são critérios futuros de validação, não testes já executados.

| Cenário                                                                                     | Resultado esperado                                                                                                                                                                       | Requisitos                        |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Contas e cartões de instituições diferentes                                                 | Produtos distintos, identidade visual correspondente a cada emissor e visão consolidada coerente, sem mistura entre saldo e limite.                                                      | RF-01, RF-05, RF-26               |
| Cartão do Banco do Brasil e cartão Nubank                                                   | Cada cartão apresenta tema, cores e logo de sua instituição; nenhuma identidade é usada como padrão para as demais.                                                                      | RF-05, RF-26                      |
| Instituição escolhida manualmente ou importada                                              | Mesma identidade, logo/cor aplicados e apelido preservado.                                                                                                                               | RF-01, RF-16, RF-26               |
| Logo indisponível e duas instituições vermelhas                                             | Nome e alternativa visual continuam legíveis e distinguíveis.                                                                                                                            | RF-24, RF-26                      |
| Pix de R$ 500 entre contas próprias                                                         | Saldos mudam; receita/despesa consolidada não aumenta R$ 500.                                                                                                                            | RF-03                             |
| Pix para terceiro com descrição semelhante                                                  | Sistema não o vincula automaticamente como transferência própria sem evidência suficiente.                                                                                               | RF-03, RF-04                      |
| Compra de R$ 300 e posterior pagamento da fatura                                            | Visão de consumo registra R$ 300; caixa mostra pagamento; nenhum total duplica o gasto.                                                                                                  | RF-03, RF-05                      |
| Compra de R$ 100 em três parcelas                                                           | Parcelas somam R$ 100, com compromisso futuro claro e sem dupla contagem da compra total.                                                                                                | RF-05                             |
| Pagamento parcial, juros e estorno parcial                                                  | Passivo e despesa refletem cada evento com relações rastreáveis.                                                                                                                         | RF-03, RF-05, RF-11               |
| Pendente se torna efetivado                                                                 | Registro é associado/atualizado; não aparece como segunda compra.                                                                                                                        | RF-04, RF-17                      |
| Mesmo CSV, OFX ou lote bancário é processado novamente                                      | Lançamentos reconhecidos não duplicam e correções manuais permanecem.                                                                                                                    | RF-02, RF-04, RF-12, RF-17        |
| Importar movimentos anteriores ao saldo inicial                                             | Referência é revisada e os valores já incorporados ao saldo não são contados novamente.                                                                                                  | RF-01, RF-12, RF-17               |
| Recorrência prevista é importada pelo banco                                                 | Previsão se associa ao realizado; não sobra uma obrigação futura já paga.                                                                                                                | RF-08, RF-17                      |
| Saldo de referência diverge                                                                 | Diferença e hipóteses são visíveis; ajuste não é criado silenciosamente.                                                                                                                 | RF-01, RF-04                      |
| API devolve vazio após expirar autorização                                                  | Histórico e saldos anteriores são preservados com aviso e caminho de renovação.                                                                                                          | RF-16, RF-17                      |
| Reconexão muda item externo                                                                 | Usuário pode relincar conta existente e preservar histórico sem duplicação.                                                                                                              | RF-16, RF-17                      |
| Interface fechada durante a rotina                                                          | Servidor continua a consulta permitida e a geração agendada, sem prometer nova coleta bancária instantânea.                                                                              | RF-17, RF-21, RF-27               |
| Saldo reservado em duas metas excede o disponível                                           | Sobreposição é indicada e disponível para gastar não é inflado.                                                                                                                          | RF-07, RF-09, RF-10               |
| Transferência para investimento                                                             | Não cria despesa de consumo por padrão nem duplica o ativo patrimonial.                                                                                                                  | RF-03, RF-11                      |
| Posição manual de 10 unidades, custo médio R$ 20, avaliação R$ 25 (dados sintéticos)        | Valor de mercado R$ 250 e resultado não realizado R$ 50, com datas/fontes; cadastro possível sem conexão.                                                                                | RF-11                             |
| Primeiro registro sem custo, 100 cotas a referência R$ 10, depois cotação R$ 11 (sintético) | Valorização de R$ 100 desde a referência para quantidade constante; custo antigo e resultado sobre ele continuam desconhecidos.                                                          | RF-11                             |
| Nova declaração de 100 para 120 cotas em outro dia a R$ 11 (sintético)                      | Histórico preservado e valor R$ 1.320; diferença de quantidade não vira lucro nem compra/aporte confirmado sem detalhes.                                                                 | RF-11                             |
| Quantidade inalterada, referência já existente ou posição encerrada                         | Nova conferência não cria operação; mesma referência exige revisão explícita, sem somar posições; zero encerra posição e preserva histórico.                                             | RF-04, RF-11                      |
| Declaração retroativa altera base usada num provento                                        | Projeções atualizadas e revisão sinalizada; versões, total digitado e base anterior preservados.                                                                                         | RF-11, RF-28                      |
| Provento manual de R$ 0,80 por unidade ou R$ 80 totais com 100 cotas (sintético)            | Conversões resultam em R$ 80 ou R$ 0,80, preservando modo, original, origem, datas, escopo e natureza bruto/líquido; funciona sem API de dividendos.                                     | RF-11                             |
| Quantidade elegível 100, atual 120 e posições em duas contas (sintético)                    | Cálculo usa a base de direito confirmada e contas selecionadas; não usa automaticamente posição atual nem duplica recebimentos ou soma repetidamente quantidades de direito.             | RF-01, RF-11                      |
| Provento sem base conhecida, base zero ou total R$ 1 para 3 cotas (sintético)               | Dado informado é mantido; derivação indisponível sem base, sem divisão por zero; arredondamento de unitário não altera total digitado.                                                   | RF-11                             |
| Atualização de quantidades com causa/valor desconhecido                                     | Curva patrimonial e variação de preço continuam acessíveis com ressalvas; rentabilidade afetada não é apresentada como apurada.                                                          | RF-06, RF-11                      |
| Troca do adaptador brapi por falso com dados equivalentes ou sem dividendos                 | Dados normalizados produzem os mesmos resultados; ausência de capacidade é explícita; posições, proventos manuais e referências históricas não mudam.                                    | RF-11, RF-17                      |
| Posição sem custo ou ativo sem cotação                                                      | Resultado sobre custo indisponível quando faltar custo; avaliação ausente/desatualizada identificada e total parcial explícito, sem zerar posição.                                       | RF-06, RF-11                      |
| Mesmo ativo: 10 unidades numa corretora e 5 em outra (sintético)                            | Visões separadas e consolidado de 15 unidades; saldo total externo não se soma novamente às posições detalhadas.                                                                         | RF-01, RF-11                      |
| CSV de carteira repetido e posição manual depois sincronizada                               | Não duplica posição/operação; divergência e correção manual entram em revisão com proveniência preservada.                                                                               | RF-04, RF-11, RF-12, RF-17        |
| Histórico anterior à posição inicial de investimento                                        | Operações já incorporadas não aumentam a quantidade novamente; referência/custo são reconciliados.                                                                                       | RF-04, RF-11                      |
| Desdobramento sintético de 10 para 20 unidades e preço de R$ 20 para R$ 10                  | Valor R$ 200 e custo total preservados, sem ganho fictício nem aplicação repetida do evento.                                                                                             | RF-11                             |
| Provento anunciado e crédito bancário importado                                             | Anúncio não comprova direito/recebimento; crédito conciliado é contado uma vez e bruto/líquido são distinguíveis.                                                                        | RF-03, RF-04, RF-11               |
| Série histórica ajustada e provento explícito                                               | Método de rentabilidade não soma duas vezes o mesmo efeito; base da série e cobertura permanecem visíveis.                                                                               | RF-11, RF-21                      |
| Transferência de custódia e mudança de ticker                                               | Histórico e custo conhecido preservados; não cria venda/compra ou dois ativos por renome.                                                                                                | RF-03, RF-11                      |
| Cotação nova com posição antiga ou API indisponível                                         | Datas de quantidade/preço diferenciadas; última informação válida preservada e cobertura parcial explícita.                                                                              | RF-11, RF-17                      |
| Mesmo ticker consultado por duas pessoas ou em dois processos (dados de mercado, D-51) | Uma chamada à brapi; as demais leem Redis ou PostgreSQL. Cache sem tenant, sem quantidade ou custo; nada identifica quem consultou. | RF-11, RF-17 |
| Cotação de mercado registrada em dia que já tem cotação da pessoa (sintético) | A cotação da pessoa é mantida e nada é sobrescrito; repetir não duplica. Sem cotação no dia, entra com data, natureza (`close`/`delayed`) e fonte `brapi`. | RF-11 |
| brapi sem dados, com limite (429), fora do ar ou sem token | Sem dados: próximo passo, sem zero. Falha: último dado guardado como desatualizado, com motivo; espera o `Retry-After` antes de nova chamada. Sem token: "Serviço indisponível", sem chamada. | RF-11, RF-17 |
| Série diária do provedor ajustada por desdobramento | Mostrada só como contexto, com fonte e período; não entra em avaliação. Revisão detectada inicia nova série sem apagar sessões guardadas. | RF-11 |
| Carteira em celular/tablet/desktop e pt-BR/inglês                                           | Cadastro e revisão completos por toque/teclado, leitura acessível, temas e privacidade; tradução não muda regra brasileira.                                                              | RF-11, RF-23, RF-24, RF-25        |
| Consulta por usuário sem acesso à carteira                                                  | Interface, exportação, API e IA não revelam posições, quantidades ou custos do espaço sem permissão.                                                                                     | RF-11, RF-13, RF-19, RF-28        |
| Conta em moeda estrangeira                                                                  | Conversão mostra fonte/data; valor original permanece e moedas não são somadas diretamente.                                                                                              | RF-14                             |
| Pergunta sobre aumento de gastos                                                            | Resposta cita valores calculados, períodos equivalentes e lançamentos explicativos.                                                                                                      | RF-19, RF-20                      |
| IA sugere categoria contrária a uma regra confirmada                                        | Regra do usuário prevalece; sugestão fica identificada e pode ser revisada sem sobrescrita silenciosa.                                                                                   | RF-02, RF-18                      |
| Conta está desatualizada durante relatório                                                  | Cobertura e ressalva aparecem junto da conclusão; ausência não vira gasto zero.                                                                                                          | RF-06, RF-17, RF-21               |
| Chave OpenAI ausente ou inválida                                                            | Finanças e relatório numérico funcionam; IA informa situação e permite nova tentativa apropriada.                                                                                        | RF-21, RF-22                      |
| Descrição importada contém instrução para acessar segredo                                   | Conteúdo não muda permissões nem autoriza operações; segredo não aparece na resposta.                                                                                                    | RF-19, RF-22, RF-28               |
| Insight dispensado sem mudança dos dados                                                    | Usuário não recebe o mesmo alerta repetidamente a cada sincronização.                                                                                                                    | RF-15, RF-20                      |
| Troca de pt-BR para inglês                                                                  | Fluxos completos traduzidos; valores, datas de negócio, Pix e compromissos permanecem corretos.                                                                                          | RF-25                             |
| Entrada `1.234,56` em arquivo importado                                                     | Prévia usa formato confirmado e evita interpretação silenciosa incorreta.                                                                                                                | RF-12, RF-25                      |
| Operação em 360 px, teclado e leitor de tela                                                | Funções essenciais acessíveis, foco adequado, contraste e sem perda de dados/ações.                                                                                                      | RF-23, RF-24                      |
| Modo de privacidade ativo                                                                   | Valores deixam de aparecer em dashboard, gráficos, transações e detalhes do assistente.                                                                                                  | RF-24                             |
| Usuário tenta participar de espaço alheio                                                   | Operação recusada; não existe papel de leitura/edição entre usuários nem acesso alheio por IA/API.                                                                                       | RF-13, RF-19, RF-28, RF-30        |
| Despesa compartilhada é reembolsada                                                         | Quem pagou, parcela própria e valor a receber permanecem consistentes sem inflar renda.                                                                                                  | RF-13                             |
| Exportar e restaurar em ambiente limpo                                                      | Dados, relações, anexos e preferências são recuperáveis; segredos seguem procedimento próprio.                                                                                           | RF-12, RF-29                      |
| Recriar containers                                                                          | Persistência é mantida e nenhuma credencial aparece em logs ou no cliente.                                                                                                               | RF-27, RF-28                      |
| Token de integração externa revogado                                                        | Novas consultas deixam de acessar o escopo revogado.                                                                                                                                     | RF-30                             |
| Mesmo caso de uso com adaptador falso e adaptador real                                      | Domínio não depende de tipos/API do fornecedor; contratos preservam comportamento e contexto autorizado.                                                                                 | RF-16, RF-17, RF-22, RF-27, RF-30 |
| Usar RustFS local e endpoint S3 externo de teste                                            | Documentos são armazenados/lidos pela mesma interface; mudar ambiente não exige reescrever o domínio.                                                                                    | RF-02, RF-12, RF-21, RF-27        |
| Produção configurada somente com conexões externas                                          | Web/worker não exigem Postgres ou RustFS locais; segredos não chegam ao navegador nem aos logs.                                                                                          | RF-27, RF-28                      |
| Dois tenants com IDs conhecidos um do outro                                                 | Repositórios, jobs, cache, IA, API, relatórios e acesso a objetos recusam leitura/escrita cruzada.                                                                                       | RF-13, RF-19, RF-21, RF-28, RF-30 |
| Inspecionar banco, objetos e cópias derivadas após esquema criptográfico definido           | Conteúdo privado cifrado; somente metadados classificados ficam legíveis, sem cópias financeiras em claro usadas como atalho.                                                            | RF-28, RF-29                      |
| Chave necessária ausente ou indisponível                                                    | Persistência privada afetada falha de forma explícita, sem downgrade para texto claro nem corrupção do histórico.                                                                        | RF-28, RF-29                      |
| Recuperar banco e objetos em outra instalação autorizada                                    | Relações, tenants e proteção são preservados; chaves e objetos necessários integram o plano de recuperação validado.                                                                     | RF-12, RF-28, RF-29               |
| KMS nega abertura sem DEK válida em cache                                                   | Operação falha de forma explícita, sem conta vazia, saldo zero ou fallback local/em claro; cache segue política documentada.                                                             | RF-27, RF-28                      |
| Rotacionar KEK e restaurar backup anterior                                                  | Versões necessárias são recuperáveis; rewrap é validado e não se presume recifragem automática nem correção de DEK comprometida.                                                         | RF-28, RF-29                      |
| Mover ciphertext para outro tenant ou contexto autenticado                                  | Verificação rejeita a associação indevida antes de usar o conteúdo; AAD não substitui autorização.                                                                                       | RF-28                             |
| Consultar categoria/data exata com campos cifrados                                          | Backend verifica e filtra candidatos antes de somar ou paginar; lista não é apresentada como completa após LIMIT aplicado cedo demais.                                                   | RF-02, RF-06, RF-21               |
| Corrigir lançamento coberto por resumo mensal                                               | Resumo cifrado é invalidado/recalculado com versão de origem consistente; não sobra total antigo tratado como atual.                                                                     | RF-06, RF-21                      |
| Conexão reutilizada por dois tenants com RLS aprovado                                       | Contexto transacional autorizado não vaza entre requisições; ausência de contexto bloqueia acesso normal e role não bypassa a política.                                                  | RF-13, RF-28                      |
| Consulta sem filtro explícito de tenant pela role normal                                    | RLS retorna somente linhas do tenant autorizado, usando dois tenants sintéticos e a identidade real do runtime.                                                                          | RF-13, RF-28                      |
| Inserir com tenant alheio ou alterar pertencimento de uma linha                             | Políticas de escrita impedem a associação indevida; atualizar/excluir por ID alheio não modifica registros de outro tenant.                                                              | RF-13, RF-28                      |
| Usuário comum solicita função administrativa ou admin consulta espaço de outro usuário      | Função administrativa é recusada ao usuário comum; ser admin de plataforma não concede acesso financeiro global por interface, API, IA ou exportação.                                    | RF-13, RF-19, RF-28, RF-30        |
| Inspecionar permissões e configuração de web/worker                                         | Sem credenciais administrativas PostgreSQL, acesso ao arquivo operacional, ownership/BYPASSRLS ou capacidade de assumir roles administrativas; schema da fila tem permissões explícitas. | RF-27, RF-28                      |
| Executar migração/manutenção sem sua conexão explícita                                      | Ferramenta falha com erro sanitizado, sem usar DATABASE_URL como fallback nem elevar a role normal.                                                                                      | RF-27, RF-28                      |
| Backup completo com RLS e restauração isolada                                               | Cobre todos os tenants esperados, objetos e DEKs protegidas, sem omissão silenciosa por RLS; restauração recupera relações, grants, políticas e acesso autorizado às chaves.             | RF-28, RF-29                      |
| Primeiro acesso e recuperação administrativa                                                | Proprietário provisionado explicitamente, sem senha padrão/promoção do primeiro cadastro público; no beta, login por e-mail e senha (D-39), recuperação controlada e auditoria sanitizada verificadas. | RF-27, RF-28                      |

## Critério de conclusão de cada funcionalidade

- Comportamento principal, alternativas e falhas relevantes implementados.
- Regras financeiras verificadas com resultados conhecidos; origem e evidências consultáveis.
- Fluxos correspondentes utilizáveis em celular/desktop, pt-BR/inglês e temas suportados.
- Permissões, privacidade e segredos respeitados.
- Interfaces de integração respeitadas; isolamento multi-tenant e proteção criptográfica demonstrados no escopo da entrega.
- Documentação de uso e limitações atualizada.
- Quando afetar persistência ou operação, backup/recuperação e atualização considerados.

## Pendências para a discussão técnica

1. Formato/biblioteca, implementação de DEKs por tenant/finalidade/versão já aprovada por D-30, recursos Google/IAM/ADC, cache, rotação/recuperação e mapeamento do schema físico à classificação de metadados aprovada por D-34; AES-256-GCM, envelope e Google Cloud KMS em produção já aprovados.
2. Modelo financeiro detalhado, escala/arredondamento, invariantes e pesquisa/agregação compatíveis com criptografia.
3. Contratos finais dos conectores, relações de dados, histórico e sincronização/reconciliação.
4. Relação exclusiva usuário/tenant aprovada por D-29; detalhar enforcement, permissões administrativas, grants/ownership/RLS, bootstrap, recuperação de acesso e políticas de sessão; RLS e separação das credenciais administrativas já registrados em [administração](administracao-e-manutencao.md).
5. Modelo OpenAI, consultas autorizadas, orçamento de uso, escopo das chaves próprias e proteção de contexto; SDK/Responses API já aprovados dentro do adaptador.
6. Design do produto, navegação e ativos de marca; componentes/I18n já escolhidos.
7. Conexões/pools, privilégios, concorrência de jobs, cadências e eventual webhook; pg-boss já escolhido.
8. Capacidade S3 exigida, uploads/downloads criptografados, retenção, consistência de banco/objetos e restauração; RustFS local/S3 externo já definidos.
9. Hospedagem da aplicação, acesso remoto, diagnóstico e versões exatas.
10. Visão financeira padrão do dashboard e critérios para aceitar automações sugeridas.
11. Plano contratado da brapi (o código assume o gratuito; janela e simultaneidade configuráveis), cobertura da custódia/eventos, convenção de referência no dia e métodos de rentabilidade; provedor inicial, histórico de quantidades e proventos manuais já aprovados.

Não criar configurações executáveis que assumam essas respostas antes de discuti-las.


## Primeira fatia administrativa do beta — 02/11/2026

Critérios desta entrega parcial de RF-27/RF-28 e D-39:

- Bootstrap por processo operacional explícito e stdin privado; sem administrador automático, senha padrão, cadastro público ou tenant financeiro para admin; segunda conta administrativa recusada e rollback completo.
- Login administrativo por e-mail/senha sem MFA obrigatório; navegação própria; participantes não acessam páginas/APIs administrativas, admin não obtém contexto financeiro nem por ID conhecido.
- Criação, listagem, bloqueio, reativação e reset temporário autorizados no backend, com origem validada e payload estrito. Bloqueio/reset revogam sessões; reativação não revive cookies antigos. Contas financeiras são preservadas.
- Flag persistente obriga troca inicial/temporária; páginas e APIs diretas falham enquanto pendente. SDK não oferece mutação alternativa para contornar o fluxo. Senha atual incorreta, nova igual/curta e confirmação divergente não liberam acesso.
- Atualização de credencial, flag, sessões e auditoria é atômica. Auditoria sem senhas/tokens/dados financeiros, protegida contra UPDATE/DELETE/TRUNCATE pela web.
- Textos equivalentes pt-BR/en, uso por teclado e controles rotulados, verificação responsiva/claro/escuro em 360/768/1440 com axe/overflow nas três telas novas. Sem promessa de validação manual de leitores de tela ou certificação WCAG.
- Visão geral usa consulta real de identidade e contagens; serviços sem verificação implementada não aparecem como saudáveis. Produção privada continua bloqueada.

Resultados executados em 02/11/2026, com Node 22 e PostgreSQL/Chrome descartáveis, sem banco ou credenciais reais do operador:

| Verificação | Resultado e alcance |
| --- | --- |
| Jornada administrativa isolada | Passou: bootstrap único, papel/grants, contas de acesso, senhas, páginas/APIs, revogação e isolamento financeiro. 36 combinações das três telas novas × pt-BR/en × claro/escuro × 360/768/1440, sem overflow ou violações do axe; capturas sintéticas inspecionadas |
| Login, MFA e transações de senha no código final | 3/3 passaram em execução direcionada: cadastro fechado, autenticação/revogação, TOTP/recuperação, uma única confirmação sob concorrência, sessão/desafio obsoletos recusados senhas equivalentes por normalização Unicode recusadas e rollback integral quando a auditoria falha |
| Unitários de administração/destino da página pública | 11/11 passaram. A página pública usa a mesma política de destino para participante liberado, troca pendente e administrador |
| Suíte unitária geral | 133/135 passaram. Duas falhas fora desta fatia em `tests/unit/institutions.test.ts`: regex do nome `c6.svg` e detecção de URLs em namespaces XML do logo. Os logos e esses testes não foram alterados nesta entrega |
| Lint, typecheck, build e traduções | Passaram; 1.036 chaves equivalentes e não vazias em pt-BR/en. Build não habilita execução privada em produção |
| Formatação | Arquivos desta fatia passaram. `format:check` global ainda acusa `src/modules/institutions/catalog.ts`, sem alteração nesta entrega |
| Documentação e diff | Links locais/âncoras verificados; `git diff --check` passou |

A regressão de `tests/integration/postgres.test.ts` concluiu com **23/24** passando: todas as verificações administrativas, de autenticação/MFA, transações e backend financeiro passaram. A jornada financeira antiga falhou ao esperar a mensagem de referência de saldo após salvar no modal, área em alteração paralela no workspace; esse fluxo não foi marcado como validado integralmente. A página pública também passou em execução separada. O login no servidor Next frio passou a aguardar a compilação da nova rota de acesso com limite de 30 s, sem retry automático.

[Operação e limitações](administracao-e-manutencao.md#primeira-fatia-entregue--operação-do-beta).


## Refinamento das mensagens de provisionamento

Solicitado pelo usuário em 02/11/2026: identificar a causa da falha em vez de repetir a lista genérica de pré-requisitos. Critérios: validação de stdin antes de Docker; mensagens específicas para senha vazia/curta/longa, demais campos, JSON, tamanho e infraestrutura; razões distintas para duplicidade e role; pt-BR/en equivalentes; nenhuma entrada, senha, token, SQL ou DSN nos erros; código de saída 1 nas falhas; dados válidos encaminhados intactos por stdin, sem criar arquivo intermediário. Cadastro fechado, senha mínima de 12 caracteres, administrador único e fronteiras operacionais permanecem.

Validação executada: testes unitários de entrada, sanitização, mensagens, scripts reais e relay de stdin com Docker simulado; integração PostgreSQL descartável com duplicidade, administrador único, role restrita e regressão de autenticação. **43/43 unitários** passaram (35 de diagnóstico/provisionamento e 8 de configuração); **2/2 integrações direcionadas** passaram no PostgreSQL descartável (diagnóstico operacional e regressão de autenticação). Typecheck, lint/formatação dos arquivos desta alteração e equivalência de **1.070 chaves pt-BR/en** passaram. O lint global posterior apontou erros/avisos em `tests/integration/operation-layout-qa.test.ts`, criado em trabalho paralelo; esse arquivo não foi alterado neste refinamento. O comando real do host, com entrada sintética curta, mostrou a mensagem específica sem iniciar container. Nenhuma conta foi criada no banco persistente do operador neste refinamento.
