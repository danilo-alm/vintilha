# Open Finance

Regras e contrato de RF-16 e RF-17, com dois conectores: Pluggy, para os bancos do próprio dono, e Polp (API v2, baseada em Celcoin), para clientes. Consentimento, prévia, associação, confirmação e sincronização são os mesmos casos de uso nos dois. O Pluggy já foi usado com as contas do dono; a Polp, só no sandbox.

A integração usa a porta interna `OpenFinanceConnector` de `src/modules/open-finance/ports.ts`; chamadas Polp ficam no adaptador. Domínio, web e worker não acessam API externa diretamente. Cada vínculo, importação e tarefa preserva contexto de tenant e proteção dos dados. A seleção `sandbox`/`production` ocorre no bootstrap por configuração fechada do servidor, com credenciais distintas e sem opção controlável pelo cliente ou fallback silencioso. Testes automatizados usam servidor falso em loopback, não a internet. Ver [arquitetura](arquitetura-tecnica.md) e [segurança](seguranca-multitenant.md).

## Escolha do provedor

`OPEN_FINANCE_PROVIDER` escolhe um provedor por vez, no servidor (D-70):

| Valor | Uso | Custo |
| --- | --- | --- |
| vazio | Desligado: a tela sugere importar extrato e nada é consultado. | Nenhum |
| `pluggy` | Só os bancos do dono da instalação. | Grátis para dados próprios e uso pessoal |
| `polp` | Clientes, com autorização no banco dentro do Vintilha. | Plano mensal mais consentimento ativo |

Cada vínculo guarda o provedor que o criou. Trocar ou desligar preserva o histórico importado e esconde os vínculos do outro provedor, que voltam se ele for escolhido de novo. **Desligar não revoga consentimentos da Polp nem encerra a cobrança deles:** revogue antes de trocar; a fila de revogações também só anda com `polp` ligado.

### Pluggy (Passport)

- O dono conecta os bancos em [passport.pluggy.ai](https://passport.pluggy.ai), cria o acesso à API e copia o Client ID, o Client Secret (mostrado uma vez) e o `itemId` de cada banco para o arquivo de configuração. O acesso pessoal não lista itens, por isso eles são informados à mão.
- As credenciais são de uma pessoa e o serviço tem várias contas. Só a conta de `PLUGGY_OWNER_EMAIL` vê, vincula e sincroniza esses bancos; para as outras, Open Finance aparece desligado. O worker continua somente o que essa conta já vinculou.
- Não há CPF nem tela de banco no Vintilha. Desconectar só interrompe a leitura: a autorização termina no Pluggy.
- Números são lidos do texto do JSON, sem ponto flutuante, com até 8 casas. O valor de cada movimento é arredondado para centavos.
- A fatura de cada compra vem do banco (`/bills` e mês previsto da fatura aberta); sem essa informação, vale a data e o dia de fechamento. Fechamento, vencimento e limite do cartão também vêm do banco, e a pessoa pode corrigir no cartão.
- O adaptador diz o que cada movimento é: pagamento de fatura, transferência própria, investimento ou gasto e receita comuns. Provento e juro de investimento são receita.
- Em Pix, TED, boleto e débito, o texto do banco mistura modalidade e nome ("Transferência enviada pelo Pix|Ana"). O nome vira a descrição e o favorecido, a modalidade fica em `origin.method` e o texto do banco continua em `origin.original`, visível no detalhe e na busca. O nome sai do texto, que quase sempre o traz; o campo próprio do provedor completa quando falta. Em transferência própria o nome é da própria pessoa e não é usado.
- O Pluggy pode trocar o ID de uma transação de cartão no fechamento da fatura. A compra ainda em aberto é reconhecida por data, valor e descrição e só troca de ID.
- Endpoints usados: `/auth`, `/items/{id}`, `/accounts`, `/bills`, `/v2/transactions`, `/v2/investments` e `/v2/investments/{id}/transactions`. O guia pessoal só confirma `/accounts`; se `/items/{id}` for negado (403), poder ler as contas vale como autorizado.
- O Client Secret vence 180 dias depois de gerado. ([guia do Passport](https://passport.pluggy.ai/en/api-guide), [referência](https://docs.pluggy.ai), consultados em 24/12/2026.)

### Polp em produção

`POLP_MODE=production` usa `POLP_PRODUCTION_*` e o endpoint real. A criação envia `x-consent-version: 3` e devolve `url_to_authenticate`, que a tela abre na hora: o banco aceita o link por cerca de um minuto e ele só abre uma vez. O endereço precisa ser o link curto da própria Polp, não é gravado e não aparece na resposta de outras rotas. Só entram na lista instituições `OPERATIONAL`.

- Link vencido: autorizar a mesma instituição de novo gera outro no mesmo vínculo. Enquanto o anterior vale, a Polp responde 409 e a tela explica.
- `redirectUrl` leva de volta a `/app/connections` e só tem efeito nos planos Pro e Ultra. Nos outros, a pessoa volta sozinha e usa "Continuar" na página do banco.
- Exige plano ativo e conta aprovada; não há conexão real gratuita. ([consentimento](https://polp.com.br/docs/open-finance/v3/consents/create), [estados](https://polp.com.br/docs/open-finance/consent-status), consultados em 24/12/2026.)

## Provedor e sandbox

Conforme a [API v2/Celcoin](https://polp.com.br/docs/celcoin), consultada em 07/11/2026, o sandbox em `/api/v2/sandbox` gera dados fictícios sem plano ativo ou cobrança, já autoriza consentimentos de teste e simula recursos e webhooks; ele não autentica usuário em banco nem valida cobertura real. Sandbox e produção são isolados e um ID de um ambiente responde 404 no outro. A v2 é descrita pela documentação como recém-liberada, com possibilidade de erros pontuais. A [API legada baseada em Pluggy](https://polp.com.br/docs) está marcada como descontinuada em 28/11/2026; não iniciar integração nova nela.

As fontes comerciais publicam plano Starter de R$ 159/mês mais consentimentos ativos. Faixas e regras podem mudar; confirmar custo com a Polp para a frequência de sincronização pretendida antes de ativar produção. Os termos informam uso de parceiros regulados, incluindo Celcoin; revisar contrato, DPA, SLA e subprocessadores antes de processar dados reais.

`POLP_MODE` escolhe `sandbox` (padrão) ou `production` só no servidor, com credenciais separadas por modo ([configuração](configuracao.md)). Não há troca pela interface nem fallback de um modo para o outro.

## RF-16 — Configurar e vincular

1. Explicar o que o Vintilha guardará e quais serviços externos participarão.
2. No desenvolvimento, criar consentimentos de teste pela rota sandbox com dados fictícios; não pedir conta bancária real para validar a integração.
3. Em uma futura ativação real, orientar conexão pelo fluxo regulado hospedado pelo provedor/banco. Exibir e versionar os termos, finalidades, produtos e informações do consentimento conforme os requisitos atuais de Polp/Celcoin.
4. Permitir registrar credenciais no ambiente seguro do servidor; apresentar somente situação e identificação mascarada na interface.
5. Trazer de uma vez tudo o que a instituição informar, sem escolha item por item (D-74).
6. Vincular à conta local quando a pessoa disser que já a tem; sem resposta, criar uma nova.
7. Mostrar resultado da primeira importação e encaminhar inconsistências à fila de revisão.

Contas manuais não devem ser limitadas pelo número de consentimentos externos.

## Identidade e cobertura

- Manter vínculo entre instituição real, consentimento externo, conta local, cartão e produto. O provedor não substitui a identidade da instituição financeira.
- Confirmar os campos de instituição de origem e metadados visuais retornados pela API Polp; se faltarem, permitir associação manual ao catálogo local.
- Selecionar produtos e registros realmente disponíveis; não prometer investimentos, limites, faturas ou parcelas para todas as instituições.
- A documentação Polp v2 inclui endpoints de posições e transações de investimentos; validar disponibilidade por conector/instituição no runtime antes de prometer cobertura. Cadastro manual e cotação de mercado são independentes dessa cobertura; ver [avaliação de investimentos](investimentos.md).
- Mostrar a primeira e a última data de dados obtidos; preservar histórico anterior importado manualmente.
- Suporte visual no catálogo e suporte de conexão são informações independentes.
- O Vintilha não deve solicitar nem armazenar a senha de acesso ao banco. As autorizações são feitas nos fluxos do provedor/banco.

## RF-17 — Sincronização e resiliência

- Buscar dados novos em segundo plano mesmo com a interface fechada. A periodicidade respeita limites e plano contratado; não prometer atualização em tempo real.
- Webhook é uma opção de aviso externo; o que existe hoje é a consulta periódica.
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
- Distinguir desconectar no Vintilha, revogar acesso no provedor/banco e apagar dados locais. Não afirmar que uma operação executa as demais sem confirmação da API.
- Desconectar interrompe futuras consultas e mantém histórico até escolha explícita de exclusão.
- A autorização do Open Finance é por titular, instituição e escopos aprovados. Atender revogação no Vintilha e no provedor.

## Validação

- Testar no sandbox os produtos, paginação, repetição, respostas parciais, webhooks, revogação e reconciliação, sem rede externa nas suítes automatizadas.
- Antes de produção, confirmar com Polp/Celcoin cobertura por instituição e produto, frequência/limites de sincronização, campos, histórico, faturas, investimentos, custos e suporte contratual. Conectar bancos de outras pessoas depende do [aceite](entrega-e-aceite.md).
- Exercitar resposta vazia, autorização vencida, importação parcial e reconexão com IDs diferentes usando fixtures de teste.
- Registrar limitações reais em vez de completar dados ausentes com inferências silenciosas.

A integração é somente de leitura. Iniciação de pagamentos, Pix e movimentação bancária estão fora deste escopo.

## Fluxo implementado

1. `GET /api/open-finance` retorna instituições pessoais, produtos solicitáveis e os vínculos locais, cada um com a instituição do catálogo (`catalogId`), desde quando há dados (`since`), as contas e cartões que vieram dele (`links`) e as leituras, da mais nova para a mais antiga (`readings`: lançamentos novos, itens deixados de fora e falhas). Não leva valores financeiros nem referência externa. As categorias da API não provam cobertura da instituição; a prévia mostra o que foi efetivamente retornado.
2. `POST /api/open-finance` exige aceite explícito, instituição, produtos e CPF efêmero (só na Polp; no Pluggy ele é recusado). O registro local guarda referência opaca própria, modo, produtos, versão dos termos e instante do aceite; não guarda CPF ou URL/token bancário. Há um vínculo por instituição: um consentimento ativo só é reutilizado se o conjunto de produtos for igual, e um pendente, vencido ou revogado é renovado no mesmo registro, com nova prévia, sem duplicar o que já foi importado.
3. `POST /api/open-finance/{id}/refresh` consulta estado. `preview` reúne páginas de recursos e movimentos, guarda checkpoint por página, separa dados financeiros cifrados e devolve somente resumo autorizado, sem criar nada. Para cada recurso, informa o registro local a que ele já esteve ligado ou os registros feitos à mão que podem ser o mesmo.
4. `confirm` recebe a revisão da prévia (30 minutos) e o destino de cada recurso. **Adicionar o banco já é a decisão de importar (D-74):** a tela pede a prévia e confirma tudo em seguida, em reais, sem lista para escolher. Ela só para em duas perguntas: se uma conta ou cartão feito à mão e ainda sem vínculo é o mesmo do banco, e quais são o fechamento e o vencimento de um cartão quando o provedor não informa. Destinos de outro tenant, arquivados, moedas incompatíveis e contas comuns para investimentos são recusados antes da primeira gravação financeira. Conta ou cartão que o banco passe a informar depois da primeira importação ainda não entra sozinho; investimento novo entra.
5. Após a confirmação, os casos de uso internos criam/associam contas e cartões, importam lançamentos/charges e declaram posições datadas. Movimentações de investimentos com tipo, quantidade, preço e custos conhecidos usam `Investments.importConnectedOperation`; lacunas ficam para revisão, sem inventar custos zero, compras ou rendimentos. As operações e declarações compartilham as regras existentes de posição, sem dupla contagem. A cotação de um investimento é o saldo do banco dividido pela quantidade, na data do saldo, com a origem "instituição conectada".
6. O resultado informa criados, associados, atualizados, duplicados, revisão e falhas/parcial. Quando uma conta, um cartão ou os investimentos falham, `failedNames` traz os nomes, e a tela mostra um erro com eles no lugar da mensagem de sucesso. As correções manuais e os tombstones locais prevalecem. Identidade financeira local não é substituída pelo ID externo.
7. `sync` e o worker usam os mesmos casos de aplicação. O worker consulta o espelho no máximo a cada três horas por vínculo confirmado (backoff maior quando informado pelo provedor); não força coleta no banco. Persistem última consulta, referência do saldo, atualização do recurso e até 100 resultados operacionais por vínculo. Resposta vazia/incompleta jamais remove registros ou transforma ausência em saldo zero.
8. `revoke` marca pendência antes da chamada e só conclui após validar a resposta de confirmação do DELETE documentada pelo provedor. O histórico local permanece. Exclusão do tenant copia, só para consentimentos da Polp, ID do consentimento/modo para `vintilha_jobs.finance_revocations`; o worker tenta revogar sem ler dados financeiros e mantém retry horário sanitizado até confirmar. A fila sobrevive ao tenant; confirmações são removidas após sete dias.

### A tela de Conexões

`/app/connections` responde uma pergunta: até que dia cada banco contou o que aconteceu. As regras puras ficam em `src/modules/open-finance/read-models`: `connections.ts` (estado, cobertura, próximo passo) e `connect-flow.ts` (busca do banco, perguntas e soma do que chegou). O desenho segue o protótipo aprovado pelo Danilo em 26/12/2026.

- **Lista:** o bloco noite mostra quantos bancos estão em dia e uma trilha por banco nos últimos 12 meses: linha cheia até a última leitura e pontos vermelhos no que falta. Banco que ainda não trouxe nada, ou desconectado, fica só nos cartões. Quem precisa da pessoa vem primeiro, com a ação no cartão.
- **Página do banco** (`?consent=<id>`): dados até quando, o que vem dele, com ligação para cada conta e cartão, as cinco últimas leituras e a autorização, com a desconexão.
- **Conectar:** um diálogo com uma pergunta por vez: qual banco, o que ele envia (com CPF e aceite), a leitura e só o que o banco não informou. No fim, a soma do que chegou; se algum valor faltar, não há total. O CPF vive só no diálogo e é apagado ao enviar. Fechar numa pergunta não importa nada.
- **Banco parado:** cada valor da página diz de que dia é, para o saldo antigo não parecer atual.
- **O que ficou de fora** é mostrado no fim da conexão, com o motivo. Nas leituras seguintes aparece só a contagem: esses itens não foram importados e não entram na fila de revisão.

Escolhas provisórias:

- Um banco está "parado" quando a autorização venceu ou quando a última leitura é de antes de ontem.
- `since` é a data mais antiga já trazida, ou o dia da confirmação se nenhuma tiver data; a trilha não mostra falhas no meio do período.
- Conexões feitas antes de `since` e da contagem por leitura usam o que ainda estiver na última prévia e o total de registros criados.

### Mapeamento físico e fronteiras

`vintilha.open_finance_connections` tem `tenant_id REFERENCES vintilha.tenants ON DELETE CASCADE`, PK composta, RLS forçada e grants SELECT/INSERT/UPDATE para web/worker. `data` guarda vínculo, instituição, produtos, consentimento, modo, estados, datas, nomes/descrições/categorias sugeridas, referências locais, contagens, seleção, metadados do snapshot e cursores de retomada. `secret` cifra os mapas de saldos, valores, preços, quantidades e custos de prévia/checkpoint pelo envelope existente. Não há coluna CPF, documento de contraparte, número integral de conta, senha bancária ou credencial Polp. Unicidade de modo/referência externa impede apropriação do mesmo consentimento por outro tenant.

Criação grava a intenção antes do POST externo. Se houver resposta perdida, conserva `pending:<referência-local>` e recupera pela listagem de consentimentos comparando apenas `cliente_user_id` opaco. Se a pessoa autorizar de novo e nada for encontrado, a criação é repetida: a versão 3 devolve o mesmo consentimento em vez de criar outro. Exclusão durante esse estado conserva a mesma referência para recuperação/revogação pelo worker.

A tabela operacional de revogação guarda somente `id`, `external_id`, `mode`, `attempts`, `next_attempt_at`, `confirmed_at`; não tem relação com tenant vivo, dados pessoais ou financeiros. Um trigger de cascata a alimenta sem expor o conteúdo financeiro ao administrador. Não declarar revogação concluída enquanto `confirmed_at` estiver ausente.

### Como a importação é organizada

Escolhas provisórias, feitas depois da primeira importação real, em 24/12/2026:

- **Investimentos:** as posições abertas entram em uma conta só, "`<instituição>` · Investimentos". Posição nova entra sozinha nessa conta; posição zerada não é importada. Sem data informada pelo banco, a posição vale para o dia da última atualização do produto ou, na falta dela, o da consulta; só a falta de quantidade manda para revisão.
- **Banco:** contas e cartões criados pela importação recebem a instituição do catálogo reconhecida no nome que o banco envia (`institutionNamed`), inclusive a razão social. Nome que não identifica uma só instituição fica sem banco. A sincronização seguinte preenche o banco do que foi importado sem ele, desde que a pessoa nunca o tenha editado.
- **Aplicação e resgate** viram transferência entre a conta do banco e a de investimentos. Transferência própria sem par vira ajuste, que não conta como gasto nem receita; quando a outra ponta aparece em outro banco conectado, as duas viram uma transferência.
- **Pagamento de fatura:** a saída da conta quita a fatura, inclusive quando é um Pix feito de outro banco conectado, com mesmo valor e data e um único candidato. Se o pagamento só aparece no extrato do cartão, ele quita a fatura sem criar lançamento.
- **Fatura paga:** vale o total oficial do banco. Uma fatura coberta pelos pagamentos não deve nada, mesmo que a soma das compras listadas difira.
- **Compra em aberto** acompanha o banco até a fatura fechar: muda de ID ou de fatura e sai se o banco a cancelar em uma resposta completa. Compra de fatura fechada nunca sai por ausência.
- **Categoria:** a regra da pessoa vem primeiro, na conta e no cartão, depois a sugestão da conexão, só quando o assunto é claro. Quem não tem categorias recebe as iniciais. Movimento importado sem categoria não entra na fila de revisão.
- **Quem sugere é a Pluggy, não o banco:** um modelo dela classifica cada movimento, e ela avisa que erra ([categorização](https://docs.pluggy.ai/en/docs/products/transaction-categorization.md), consultada em 26/12/2026). O código recebido fica em `origin.bankCategory` do lançamento e em `connectionImports` do cartão, para saber de quem foi a escolha.
- **Código para categoria:** `spending` e `income`, em `pluggy-open-finance.ts`, ligam cada código a uma categoria de `starter-labels.ts`, reconhecida pelo ícone. Código novo cai no grupo dele. A árvore com nomes está na página acima; os códigos vêm de uma cópia pública de `GET /categories` ([cata-centavo](https://github.com/MarcusXavierr/cata-centavo/blob/main/src/core/taxonomy-tree.ts), consultada em 26/12/2026) e ainda não foram conferidos com a API.
- **Categoria renomeada ou apagada:** a associação é pelo nome inicial; sem ele, o movimento vai para o grupo.
- **Reclassificação:** quando o código muda, ou chega pela primeira vez a um movimento já importado, a categoria acompanha, desde que a pessoa ou uma regra não a tenha mudado.
- **Conjunto antigo:** quem ainda tem "Roupas e compras" recebe as subcategorias uma vez, na importação seguinte, e essa categoria passa a se chamar "Compras".
- **Cobrado duas vezes:** só é perguntado com a mesma descrição ou o mesmo favorecido preenchido. Entre linhas com IDs próprios do banco, só para gastos do mesmo dia.

### Cobertura conservadora e pendências de produção

- Integração pessoal BRL. Instituições exclusivamente empresariais ficam fora do seletor; não coletar CNPJ do titular por inferência.
- O primeiro saldo de uma conta sem saldo inicial é o do banco menos os movimentos importados, na data do movimento mais antigo. Um saldo já registrado nunca é trocado, nem zerado, pela sincronização.
- Pendências de conta com identidade estável são atualizadas para efetivadas pelo caso de uso. A API v2 documenta ID estável do cartão; transações de cartão com sentinela de lançamento futuro aguardam efetivação e permanecem para revisão, sem projetar parcelas inexistentes. Mudanças de valor/ciclo e candidatos a duplicata exigem revisão.
- Posições ausentes permanecem `null`. Eventos como come-cotas, custódia, proventos, impostos ou operações sem custos completos ficam para revisão; não são convertidos em compras/vendas silenciosamente. A cobertura das cinco famílias de investimentos é consultada apenas quando o produto foi consentido.
- Quando o provedor não diz o que é um movimento reconhecível como transferência ou pagamento de fatura (Polp), ele fica para revisão, para não gerar consumo duplicado.
- O adaptador espaça chamadas em 600 ms por processo (web/worker atuais), com timeout de 15 s, sem seguir redirects. Escala horizontal exige limitador compartilhado antes de produção; 429/Retry-After ficam sanitizados e adiam a próxima sync. Não há retry automático do POST de criação.
- Webhooks foram pesquisados, mas o receptor público não é habilitado. Validar autenticação de entrega/replay com o provedor antes de expor esse receptor. As URLs e query strings de webhook nunca são seguidas como destino remoto.
- Reautorização real, aprovação da jornada regulatória e os disclaimers literais completos do manual são gates de produção. No sandbox a autorização já nasce concedida e não há autenticação bancária. Não usar `recreate` automaticamente: no sandbox ele gera novos IDs.
- Confirmar contrato, preços, DPA, cobertura por instituição/produto, frequência do plano, limites regulatórios, histórico, SLA e Celcoin como destinatária regulada antes de liberar dados de outras pessoas. Concluir também guarda da chave, backup/restauração e aceite operacional/recuperação do Vintilha. Nenhum desses gates foi validado.

### Fontes oficiais consultadas em 07/11/2026

- [API v2](https://polp.com.br/docs/celcoin), [autenticação](https://polp.com.br/docs/celcoin/authentication), [sandbox](https://polp.com.br/docs/celcoin/sandbox) e [instituições](https://polp.com.br/docs/celcoin/institutions).
- [Listar consentimentos](https://polp.com.br/docs/celcoin/consents), [criar consentimento](https://polp.com.br/docs/celcoin/consents/create), [revogar](https://polp.com.br/docs/celcoin/consents/destroy), [cronograma](https://polp.com.br/docs/celcoin/consents/sync-schedules), [recursos](https://polp.com.br/docs/celcoin/consents/resources), [limites HTTP](https://polp.com.br/docs/celcoin/rate-limits) e [limites operacionais](https://polp.com.br/docs/celcoin/operational-limits).
- [Contas](https://polp.com.br/docs/celcoin/consents/accounts), [transações de conta](https://polp.com.br/docs/celcoin/accounts/transactions), [cartões](https://polp.com.br/docs/celcoin/consents/credit-cards) e [transações de cartão](https://polp.com.br/docs/celcoin/credit-cards/transactions).
- [Renda fixa bancária](https://polp.com.br/docs/celcoin/consents/bank-fixed-incomes), [renda fixa crédito](https://polp.com.br/docs/celcoin/consents/credit-fixed-incomes), [fundos](https://polp.com.br/docs/celcoin/consents/funds), [Tesouro](https://polp.com.br/docs/celcoin/consents/treasure-titles) e [renda variável](https://polp.com.br/docs/celcoin/consents/variable-incomes).
- [Movimentações de renda fixa](https://polp.com.br/docs/celcoin/bank-fixed-incomes/transactions), [fundos](https://polp.com.br/docs/celcoin/funds/transactions), [renda variável](https://polp.com.br/docs/celcoin/variable-incomes/transactions), [webhooks](https://polp.com.br/docs/celcoin/webhooks), [eventos](https://polp.com.br/docs/celcoin/webhooks/events) e [manual da jornada](https://polp.com.br/docs/celcoin/termos).
