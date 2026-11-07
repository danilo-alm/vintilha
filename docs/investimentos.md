# Investimentos — avaliação técnica e requisitos

> **Atualização de 05/11/2026 (D-51):** a cotação de mercado da brapi está implementada em desenvolvimento, com cache compartilhado Redis → PostgreSQL; ver [dados de mercado](dados-de-mercado.md), que traz as condições atuais da brapi e substitui a linha correspondente da tabela de fontes abaixo.
>
> **Em 06/11/2026**, a página do ativo passou a destacar o preço de mercado, que também aparece como sugestão editável no registro de operação. Compras podem ser registradas pelo total negociado, com cotação manual derivada. O cadastro usa busca de tickers e um único tipo por ativo, com ON e PN na mesma classe. A natureza atrasada é atribuída pelo registro de mercado. Ver [dados de mercado](dados-de-mercado.md#ajustes-de-06112026) e RF-11.
>
> **Atualização:** as páginas preparatórias `/demo/investments` e `/sandbox/investments` foram removidas em 02/11/2026. A implementação atual está em [módulos persistentes](modulos-persistentes.md) e [pendências implementadas](modulos-pendencias.md); este documento segue como avaliação técnica e catálogo de requisitos.

Pesquisa em **31/10/2026**. Detalha RF-11 e sua relação com RF-01, RF-03, RF-04, RF-12, RF-14, RF-16, RF-17 e RF-23 a RF-29. Estado: **definição documental; nenhuma integração ou cálculo implementado/testado**.

A [navegação por área](navegacao-por-area.md) acrescenta páginas próprias `/demo/investments` e `/sandbox/investments` com estado explícito de preparação e descrição dos fluxos previstos. Isso não implementa cadastro de posições, cotações, proventos, cálculo ou integração. D-27 confirma a separação em página para aprofundar informações e insights específicos.

## Conclusão da avaliação

A aba é viável e aprofunda um módulo já previsto. O usuário quer informar quantas ações e cotas possui e acompanhar sua carteira de bolsa. O cadastro manual deve funcionar independentemente de integração com corretora; a consulta de preços pode ser automatizada separadamente.

**Decisão confirmada: brapi como provedor inicial de dados de mercado, encapsulado em conector substituível.** Plano comercial e capacidades efetivas ainda serão validados; não houve contratação nem integração. HG Finance permanece como alternativa pesquisada. Pluggy é uma origem opcional de posições conforme cobertura. A stack geral aprovada está na [arquitetura](arquitetura-tecnica.md).

Cotações e custódia usam interfaces internas distintas, MarketDataConnector e InvestmentPositionsConnector. SDKs/HTTP ficam nos adaptadores. Posições, custos, operações, relatórios e documentos privados respeitam multi-tenancy e criptografia da persistência; a representação física será definida no esquema de [segurança](seguranca-multitenant.md).

MarketDataConnector normaliza instrumentos, preços, datas, moeda, ajustes e erros; informa capacidades e cobertura, sem obrigar todo fornecedor/plano a entregar dividendos. Dados privados e regras não usam tipos da brapi. A troca de adaptador preserva ativos locais, posições, declarações de proventos e avaliações históricas, com mapeamento de códigos e origem de cada preço; eventuais revisões históricas são explícitas. O cadastro manual não depende da API.

## Fluxos da aba

### Informar o que já possuo

1. Escolher conta/corretora, instituição e moeda; permitir várias contas na mesma corretora.
2. Buscar ativo por código ou nome e conferir classe, mercado e identificação. Permitir cadastro manual se a busca externa falhar.
3. Informar quantidade e data de referência da posição. Custo total ou preço médio são opcionais; não exigir histórico de compras para começar.
4. Mostrar valor de mercado quando houver preço válido, com fonte e data. Sem custo conhecido, mostrar resultado sobre custo como indisponível.
5. Exibir visão por conta e consolidada por ativo, classe e instituição, preservando os vínculos de origem.

O foco confirmado é ações e cotas. Diferenciar ações, units, FIIs, ETFs, BDRs e outros fundos conforme seu cadastro (desde 06/11/2026 ON e PN são uma só classe, identificada pelo ticker); esses tipos complementam o módulo de investimentos existente. “FI” pode significar fundo de investimento em geral: **FII negociado na bolsa e fundo não listado precisam de identificação e avaliação distintas**. Um ticker terminado em `11` não determina sozinho a classe.

### Manter e revisar a carteira

- Permitir novas compras, vendas, transferências de custódia e correções, além de uma posição inicial declarada. Quantidades são unidades efetivas, não número de lotes.
- Diferenciar nova operação de correção da posição. Uma correção gera registro de ajuste com motivo e referência; não inventa uma compra nem altera caixa silenciosamente.
- Posição declarada em uma data é referência de abertura. Movimentos anteriores já incorporados a ela não entram outra vez. Se houver importação posterior de histórico antigo, oferecer reconciliação e revisão da referência.
- Mostrar histórico disponível, origem manual/importada/sincronizada e divergências; nunca sobrescrever correção confirmada sem revisão.
- Proventos previstos, recebidos e conciliados aparecem em estados separados, com vínculo ao crédito financeiro quando existir.
- Todas as posições, operações, custos, ajustes, preços utilizados e relações de conciliação integram a portabilidade, respeitando condições de retenção/licenciamento dos dados externos.

### Histórico de quantidades por data

- Fluxo simples aprovado: “tenho Q unidades do ativo nesta conta no dia X”. Cada declaração guarda data efetiva da posição e data de registro; informar depois não desloca o fato para o dia do cadastro.
- Nova declaração em outro dia mantém a anterior e registra a diferença, inclusive uma posição zero para encerramento. A quantidade passa a valer a partir da referência efetiva informada até a próxima alteração conhecida, como histórico declarado pelo usuário; isso não comprova operações intermediárias não registradas.
- O fluxo deve explicitar a referência da posição no dia para comparações com cotação/fechamento. Se a ordem de fatos na mesma data não estiver resolvida, não inferir sequência de compras, vendas ou direito a provento. Convenção diária/horário será detalhada na implementação.
- Ao mudar a quantidade, permitir explicar a diferença como compra/venda, transferência, evento ou correção, com os detalhes disponíveis. Não obrigar o usuário a reconstruir operações para salvar a nova posição: diferença sem causa/valor permanece identificada como tal.
- Declarar a mesma quantidade novamente não cria operação. Para a mesma conta/ativo/referência, distinguir revisão de registro anterior de nova ocorrência, sem somar duas fotografias da posição.
- Correção retroativa preserva a versão anterior na auditoria e recalcula projeções dependentes. Se invalidar quantidade usada num provento, sinalizar revisão, preservando valor informado e base original; não reescrever recebimentos silenciosamente.
- Partindo da primeira posição e de uma cotação válida de referência, mostrar variação do preço desde o acompanhamento, mesmo sem custo de compra. Se não houver preço para a data inicial, mostrar lacuna e usar apenas referência disponível explicitamente identificada; não fabricar cotação.
- Exemplo inteiramente sintético: 100 cotas a preço de referência de R$ 10 valem R$ 1.000; a R$ 11, as mesmas 100 valem R$ 1.100, valorização de R$ 100 desde a referência. Declarar 120 cotas a R$ 11 leva o valor a R$ 1.320. A diferença de R$ 220 para a avaliação anterior corresponde à quantidade adicional avaliada naquele preço; não comprova lucro nem aporte efetivo de R$ 220. Preço, data e custos da operação continuam desconhecidos se não informados.
- Com quantidade alterada sem fluxos suficientes, a curva patrimonial continua disponível, junto da variação do preço por ativo e das lacunas. Não apresentar a diferença entre avaliações como rendimento; ganho completo e rentabilidade afetados ficam parciais/indisponíveis. Detalhar operações posteriormente permite recalcular sem inventar o passado.

### Dividendos e outros proventos manuais

1. Escolher ativo de origem, tipo do provento, moeda, data de recebimento ou estado previsto, conta de destino quando conhecida e escopo das posições: uma conta ou contas explicitamente selecionadas.
2. Escolher entrada **por unidade** ou **pelo total**, conforme preferência do usuário. Guardar o modo escolhido, o número original e a natureza bruto/líquido; valor derivado tem a mesma natureza. Conversão não descobre retenção de imposto.
3. Confirmar a quantidade que deu direito ao evento, com data de direito/data-com quando conhecida. Sugerir a posição histórica pertinente quando houver base suficiente. Não usar automaticamente quantidade atual ou do dia do pagamento, nem somar todas as corretoras sem confirmar o escopo.
4. Calcular `total = valor unitário × quantidade elegível` ou `valor unitário = total ÷ quantidade elegível`. Guardar quantidade-base, referência, origem e precisão do cálculo junto ao evento.
5. Mostrar prévia e guardar o recebimento declarado, sem exigir comprovação bancária. Quando houver crédito importado, conciliar com o mesmo evento/lançamento para não criar outra receita.

Exemplo inteiramente sintético: 100 cotas elegíveis e R$ 80 totais correspondem a R$ 0,80 por cota; informar R$ 0,80 por cota com a mesma base resulta em R$ 80. Se a posição atual já for de 120 cotas, o evento continua usando as 100 que lhe deram direito.

- Se faltar histórico ou data de direito, aceitar quantidade-base informada/confirmada pelo usuário e identificá-la como declaração. Base apenas estimada aparece como estimada. Não é necessário informar data-com para guardar um total conhecido.
- Sem quantidade-base conhecida, guardar o total recebido e deixar o unitário indisponível; no modo unitário, guardar o unitário e deixar o total indisponível até confirmar a base. Quantidade zero nunca permite divisão. A declaração de quantidade-base de um provento não altera a carteira.
- Não inferir quantidade pela divisão de valores nem completar posição/custo a partir do provento. Se unitário e total forem ambos fornecidos, validar compatibilidade e arredondamento; divergência exige revisão, sem sobrescrever um deles silenciosamente.
- Total digitado permanece a referência do recebimento. Divisão pode exigir mais casas decimais: exemplo sintético de R$ 1 para 3 cotas gera unitário periódico, sem alterar o total para R$ 0,99 ao exibir duas casas. Escalas, arredondamento e resíduos devem ser explícitos e determinísticos.
- Para total envolvendo mais de um ativo, pedir discriminação por origem antes de calcular unitários por ativo; permitir manter crédito total não alocado em revisão. Pagamentos parciais compartilham evento e base pertinente, sem reaplicar o total integral em cada parcela. Distribuição entre contas preserva o vínculo e não conta as mesmas cotas duas vezes.
- Reinvestir provento representa uma compra separada vinculável; o recebimento sozinho não aumenta a quantidade de ações/cotas. Rendimento, JCP e amortização mantêm suas naturezas próprias.

### Consultar e entender

- Visão geral: valor de mercado, custo conhecido, resultado não realizado, aportes/retiradas, proventos e alocação, cada indicador com cobertura e base de cálculo.
- Carteira: quantidade, preço médio quando conhecido, última cotação, valor de mercado, instituição e atualização.
- Detalhe do ativo: operações, posições por conta, preços e eventos disponíveis, com referências de origem.
- IA pode explicar os cálculos e a concentração da carteira usando dados autorizados; não preenche quantidade, custo, provento ou cotação ausente.
- Disponibilidade para resgate e liquidez não são deduzidas do valor de mercado. Investimento não entra automaticamente em “disponível para gastar”.

## Modelo conceitual proposto

Estas responsabilidades orientam a discussão; não prescrevem tabelas nem serviços separados.

| Conceito | Dados e responsabilidade |
| --- | --- |
| Ativo | Identidade local estável, nome, classe, mercado, moeda, ISIN/CNPJ de fundo ou classe quando disponíveis e códigos externos com vigência. Ticker não é identidade permanente. |
| Conta de investimento | Titular/espaço, instituição, apelido, moeda, caixa da corretora e vínculo externo opcional. |
| Referência de posição | Conta, ativo, quantidade, data efetiva, data de cadastro, custo conhecido ou ausente, origem, diferença para a referência anterior e revisões. |
| Operação/ajuste | Tipo, quantidade, preço, custos discriminados, moeda, datas de negociação e liquidação, origem e revisão. |
| Cotação/valor de cota | Ativo, preço, moeda, data efetiva, horário de consulta, fonte e natureza do preço: fechamento, atrasado, patrimonial ou manual. |
| Evento | Dividendo/JCP/rendimento, amortização, desdobramento, grupamento, bonificação, subscrição ou reorganização; datas, fonte, versão e revisão. Provento manual preserva modo de entrada, valor original, bruto/líquido, quantidade-base, escopo de contas, valor derivado e referência de direito. |
| Conciliação | Associação com posição externa, evento, operação, lançamento de caixa e lote importado; evita aplicar a mesma informação duas vezes. |

Separar **dados públicos de mercado** de **dados privados da carteira**. A consulta de preço precisa do identificador do ativo, não das quantidades, CPF, custo de aquisição ou saldo do usuário. Chamadas e chaves ficam no servidor. Provedores de posições recebem o contexto autorizado da conexão; OpenAI só recebe contexto necessário se IA estiver habilitada.

## Regras para números confiáveis

- Quantidades, preços unitários e custos usam representação decimal exata e precisão apropriada ao produto. Preço de cota e preço médio podem exigir mais casas que os totais monetários exibidos. Política de escala/arredondamento permanece pendente de decisão técnica e validação.
- Para posições compradas à vista, `valor de mercado = quantidade × preço unitário válido`. Consolidação multimoeda usa fonte/data de câmbio e preserva os valores originais.
- `resultado não realizado = valor de mercado − custo remanescente conhecido`. Não confundir essa diferença com retorno percentual de um período. Custo zero e custo desconhecido são situações diferentes.
- Exemplo inteiramente sintético: 10 unidades a custo médio de R$ 20 e preço de avaliação de R$ 25 representam R$ 250 de valor de mercado e R$ 50 de resultado não realizado, antes de despesas de venda e tributos não computados. Nenhuma cotação real está sendo afirmada.
- Histórico começa na referência conhecida; uma posição atual não permite reconstruir automaticamente rentabilidade anterior. Aportes, retiradas e transferências de custódia não são ganhos.
- Preço de referência no início do acompanhamento não substitui custo de aquisição. Distinguir variação de preço, valorização de quantidade constante, resultado sobre custo, proventos declarados/recebidos e rentabilidade do período. Só combinar resultados e proventos com mesma moeda, escopo, período e método, sem dupla contagem.
- Rentabilidade por período exige histórico suficiente de posições, preços e fluxos. TWR e retorno ponderado pelos fluxos (MWR/XIRR) são candidatos para discussão; método, premissas e casos sem solução precisam ser definidos antes de publicar o indicador.
- Preço histórico ajustado por proventos e fluxo explícito desses mesmos proventos não podem gerar retorno contado duas vezes. Guardar a natureza da série e usar um método consistente também para benchmarks.
- Compra/venda deve separar valor da operação, encargos e movimentação de caixa, com datas de negociação e liquidação próprias; liquidação não é uma segunda operação.
- Provento público anunciado não comprova recebimento nem elegibilidade do usuário. Usar posição na data de direito e histórico suficiente para estimativa; conciliar com o crédito efetivo. Sem essa evidência, mostrar evento do ativo, sem afirmar um valor pessoal a receber.
- Separar bruto, líquido e retenções conhecidas. Amortização devolve capital e requer tratamento próprio do custo; não é dividendo comum. Não inferir tratamento tributário universal por classe.
- Desdobramento/grupamento altera quantidade/preço unitário sem criar ganho por si só. Bonificações, subscrições, frações e reorganizações requerem regras próprias e revisão; anúncio não executa subscrição. Renome de ticker preserva histórico.
- Compras no mercado fracionário podem representar o mesmo ativo do lote padrão; só associar códigos com identidade confirmada, sem criar patrimônio duplicado.
- Mesmo ativo em duas corretoras: posições separadas, total consolidado somado uma vez. Transferência de custódia não representa venda e recompra nem destrói o custo conhecido.
- Definir a composição do saldo de investimento importado: caixa, ativos ou total. Usar posição detalhada ou total de referência na consolidação, sem somar ambos. Se a composição não estiver clara, sinalizar sobreposição e exigir revisão antes de considerar o total conciliado.
- Cotação ausente não vale zero. Preservar última avaliação identificada e indicar ativos sem preço, subtotais parciais e datas diferentes. Falha ou resposta vazia não apaga posição.
- Organização para declaração fiscal continua prevista em RF-11. Motor tributário, DARF e apuração fiscal completa não estão definidos por esta avaliação; nenhum limite, alíquota ou regra fiscal foi presumido.

## APIs e fontes disponíveis

Condições abaixo foram consultadas em 31/10/2026 em fontes dos próprios fornecedores. Não houve autenticação, chamada de integração ou comparação de respostas reais. Cobertura documentada não garante cobertura de cada ativo ou conexão.

| Fonte | Dados e acesso | Adequação e limites |
| --- | --- | --- |
| **brapi** | REST com cotações brasileiras de ações, FIIs, ETFs e BDRs, histórico e recursos adicionais por plano. Documentação recomenda `/api/v2/stocks/*` para integrações novas; `/api/quote/{tickers}` permanece disponível. | Provedor inicial aprovado. Gratuito: 15.000 requisições/mês, 1 ticker/chamada, atraso aproximado de 30 min, histórico até 3 meses, sem dividendos. Cotação simples de FII é acessível em todos os planos; endpoints detalhados de FIIs exigem Pro. Não consulta a custódia do usuário. |
| **HG Finance / HG Brasil** | REST para preços de ações, FIIs, BDRs e outros ativos; também documenta proventos e histórico. Preços em `/finance/stock_price`; histórico em `/v2/finance/historical`. | Alternativa brasileira. Consulta por ativo exige Member Premium ou superior; histórico depende de plano compatível. Documenta atraso entre 15 min e 1 h e campo `updated_at`. Conferir cobertura, eventos e preço do plano aplicável na prova. |
| **Pluggy** | `GET /investments?itemId=…` e `GET /investments/{id}/transactions`, paginados. Modelo prevê código/ISIN, quantidade, preço, valor e datas, conforme produto/origem. | Candidata para posições privadas. Suporte a tipos de investimento na API geral não confirma sua presença no Meu Pluggy ou em cada instituição/corretora. Campos podem faltar, inclusive métricas de desempenho em Open Finance. Mantêm-se as condições do caminho pessoal já escolhido. |
| **B3 — Área do Investidor** | Catálogo oficial com posição, negociações, movimentações e eventos provisionados, em geral até D-1. | Portal informa expressamente acesso destinado a clientes B2B, sem acesso direto a pessoas físicas. Não é integração gratuita direta presumida para esta instalação pessoal. Dependeria de elegibilidade, contratação e autorização; não é dependência do cadastro manual. |
| **CVM — Dados Abertos** | Cadastro e documentos de fundos; Informe Diário disponibiliza valor de cota e outros dados em arquivos CSV/ZIP. | Complemento para fundos não listados abrangidos pela base. Não informa a posição privada do usuário, nem substitui cotação de negociação de FII. Exige processamento, identificação de fundo/classe, datas e reapresentações; não é feed de bolsa em tempo real. |
| **B3 — cotações históricas** | Arquivos de séries históricas com preços sem ajustes por inflação/proventos. | Referência de histórico, distinta da API de custódia. A página consultada veda coleta automatizada; não propor scraping/download periódico como integração autorizada. Qualquer uso/importação depende das condições aplicáveis. |

### Fontes e condições comerciais

- brapi: [API de ações](https://brapi.dev/docs/acoes), [FIIs](https://brapi.dev/docs/fiis), [dividendos de FIIs](https://brapi.dev/docs/fiis/dividendos), [limites gratuitos](https://brapi.dev/faq/api-e-gratis-mesmo) e [preços](https://brapi.dev/pricing).
- HG Finance: [documentação oficial](https://console.hgbrasil.com/documentation/finance).
- Pluggy: [investimentos](https://docs.pluggy.ai/en/docs/products/investments), [listagem](https://v2.docs.pluggy.ai/en/reference/investment/investments-list), [movimentações](https://v2.docs.pluggy.ai/en/reference/investment/investment-transactions-list) e [uso pessoal](https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use).
- B3: [APIs da Área do Investidor](https://developers.b3.com.br/apis/api-area-do-investidor?sort=nd) e [cotações históricas](https://www.b3.com.br/pt_br/market-data-e-indices/servicos-de-dados/market-data/historico/mercado-a-vista/cotacoes-historicas/).
- CVM: [Informe Diário](https://dados.cvm.gov.br/dataset/fi-doc-inf_diario).

A página de preços da brapi exibiu ofertas **anuais** de R$ 1.199,90 no Startup e R$ 1.399,90 no Pro, equivalentes a cerca de R$ 99,99 e R$ 116,66 por mês. Isso não é confirmação do preço da assinatura mensal. Oferta, cobrança e permissões devem ser reconfirmadas antes de qualquer contratação. Esta proposta não usa a IA do fornecedor; permanece a decisão de OpenAI com chave própria para IA do app.

Verificar separadamente termos de uso pessoal, armazenamento de histórico/cache, logos, exportação e eventual redistribuição. Cobertura e frequência de atualização variam por endpoint; frequência de consulta local não garante preço novo nem tempo real. Este levantamento prioriza o mercado brasileiro e não valida provedores internacionais ou todas as classes possíveis.

## Consulta, disponibilidade e consumo

- Proposta: atualizar avaliações em segundo plano com cadência configurável compatível com plano e necessidade. Fechamento diário pode bastar para acompanhamento patrimonial; intradiário é opção a validar.
- Reaproveitar a mesma cotação entre posições do mesmo ativo na instalação. Não repetir chamada por corretora, tela ou dispositivo.
- Separar atualização de preços de atualização das quantidades. Uma cotação nova não comprova que a posição privada continua atual.
- Respeitar limites, paginação, falhas parciais, tempo de espera e orientação de nova tentativa. Mostrar última referência válida durante indisponibilidade e registrar fonte, data e política de ajuste ao mudar de fornecedor.
- Estimativa sintética para 20 ativos, 1 por chamada e 22 pregões: 1 avaliação/dia = **440 consultas/mês**; 4/dia = **1.760**; 16/dia = **7.040**. Busca, histórico, eventos e novas tentativas somam consumo. As premissas não são calendário real nem orçamento fechado.
- O gratuito é candidato para avaliar carteira básica, não compromisso de todos os dados de proventos/histórico sem custo. Manter entrada manual e importação para lacunas sem remover funcionalidades desejadas.
- Provento informado pelo usuário não exige endpoint de dividendos nem plano pago. Seu valor não é substituído silenciosamente por evento do provedor; eventual associação é revisável. Habilitar proventos externos futuramente preserva o cadastro manual.

## Interface, acesso e localização

- Aba **Investimentos / Investments**, ligada à visão de Patrimônio. Carteira e eventos compartilham os mesmos registros usados na consolidação.
- Celular: lista legível e cadastro completo por toque, com detalhes progressivos. Tablet: adaptação a toque/teclado e comparação. Desktop: tabela e filtros por conta, classe e ativo. Preservar ações nas três telas, sem informação exclusiva de hover.
- pt-BR/inglês com cobertura equivalente, temas claro/escuro, teclado, leitor de tela, foco e modo de privacidade abrangendo quantidades, custos, valores e proventos.
- Identificar corretora por nome, logo/cor quando disponíveis e alternativa visual; emissor/ativo e custodiante são conceitos distintos.
- Idioma não muda BRL, mercado, identificação ou regras brasileiras. Números decimais, datas de negócio e fuso de negociação têm interpretação explícita.
- Restringir posições, operações, exportações e explicações de IA ao titular/espaço autorizado. Dados públicos do ativo não tornam a carteira pública.

## Complexidade e prova de viabilidade

| Parte | Avaliação relativa | Principal trabalho |
| --- | --- | --- |
| Cadastro manual e avaliação atual | Moderada | Identidade, quantidades, custos opcionais, preço e integração com patrimônio. |
| Histórico, proventos e eventos | Alta | Referência inicial, fluxos, elegibilidade, ajustes, versões e ausência de dados. |
| Sincronização de custódia | Alta | Cobertura real, múltiplas contas, importação repetida e conciliação com registros manuais. |
| Indicadores de rentabilidade | Alta | Método acordado, entradas/saídas, custos, proventos e séries de preços consistentes. |

Antes de implementar o adaptador brapi: validar contrato, plano e termos; consultar amostra de ações, FIIs, ETF/BDR e ativo sem preço; comparar referências, histórico e eventos; confirmar cotação bruta/ajustada e metadados; medir consumo. Testar troca por adaptador falso, com dados normalizados equivalentes, preservando resultados e histórico privado; testar também ausência de capacidades. Usar amostra sintética e sandbox onde disponível. Só a prova específica de custódia depende de dados próprios autorizados, em ambiente seguro, sem versionar dados pessoais.

Validar no Meu Pluggy se a instituição realmente usada entrega posições, quantidades, custos, operações e datas, sem assumir que “produto disponível” significa histórico completo. Investigar como associar conta/corretora quando faltar identificador. Importação CSV de carteira e operações deve ter mapeamento/revisão; OFX bancário não garante suporte a todos os registros de investimento. Formatos de notas de corretagem e extratos B3 exigem avaliação própria.

Permanecem abertos: plano/capacidades da brapi, atualização diária/intradiária, cobertura de eventos externos, convenção de referência no dia, política de avaliação/custos, métodos de rentabilidade, formatos de importação, escalas/arredondamentos e representação física compatível com o esquema criptográfico. Histórico de posições e proventos manuais por unidade/total são requisitos aprovados. decimal.js e PostgreSQL já foram escolhidos na arquitetura geral. A sequência proposta em [entrega e aceite](entrega-e-aceite.md) continua abrangendo todo o produto.
