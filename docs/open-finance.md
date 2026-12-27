# Open Finance

Regras e contrato de RF-16 e RF-17. O único provedor é o [Pluggy](https://pluggy.ai) (D-94). Cada pessoa usa a própria conta de lá: cola as chaves dela na tela de Conexões e informa o ID de cada banco. Nenhuma chave vem do ambiente do servidor, e as de uma pessoa nunca leem nada para outra.

A integração é só de leitura. Pagamentos, Pix e movimentação bancária estão fora do escopo.

## Ligar os bancos

1. A pessoa conecta os bancos em [passport.pluggy.ai](https://passport.pluggy.ai). A autorização acontece no Pluggy e no banco; o Vintilha não pede senha de banco nem CPF.
2. No Pluggy, em "Acesso via API", cria o acesso e cola no Vintilha o Client ID e o Client Secret, que só aparece uma vez.
3. Para cada banco, escolhe a instituição e cola o ID que o Pluggy mostra embaixo dele (`itemId`). O acesso pessoal não lista os bancos, por isso o ID é informado à mão.

O Client Secret vence 180 dias depois de gerado. ([guia do Passport](https://passport.pluggy.ai/en/api-guide), [referência](https://docs.pluggy.ai), consultados em 24/12/2026.)

## As chaves

- Ficam em `vintilha.open_finance_keys`, um par por espaço, cifradas com a DEK do tenant ([política de cifra](modulos-persistentes.md#política-de-cifra-d-36)). Em claro ficam só os 4 últimos caracteres do Client ID e as datas.
- São conferidas no Pluggy antes de salvar: um par recusado não substitui o que está guardado.
- Nenhuma resposta, log ou exportação as leva. A tela mostra só como termina o Client ID; o segredo não volta a aparecer.
- São abertas dentro da operação que consulta o banco e descartadas com ela.
- Quando o Pluggy as recusa, isso fica marcado: a leitura para, a tela pede chaves novas e nada mais é consultado com elas. Salvar um par novo faz os bancos voltarem na rodada seguinte do worker.
- Remover apaga a linha, com o envelope. Os bancos e o que já veio continuam.

## Desenvolvimento e homologação

Só entram os bancos de teste do Pluggy (D-50): o adaptador exige `connector.isSandbox` em cada consulta e recusa os outros com "Aqui só entram os bancos de teste do Pluggy". Vale sempre que `NODE_ENV` não é `production` e também na homologação; não há variável para desligar. É uma escolha provisória, de quem implementou.

## O adaptador

`OpenFinanceConnector`, em `src/modules/open-finance/ports.ts`, é a porta; `src/adapters/connectors/pluggy-open-finance.ts`, o adaptador; `src/bootstrap/open-finance.ts`, a composição. O endereço é fixo no código, com limite de 15 s e sem seguir redirecionamento.

- Números são lidos do texto do JSON, sem ponto flutuante, com até 8 casas. O valor de cada movimento é arredondado para centavos.
- A fatura de cada compra vem do banco (`/bills` e mês previsto da fatura aberta); sem essa informação, vale a data e o dia de fechamento. Fechamento, vencimento e limite do cartão também vêm do banco, e a pessoa pode corrigir no cartão.
- O adaptador diz o que cada movimento é: pagamento de fatura, transferência própria, investimento ou gasto e receita comuns. Provento e juro de investimento são receita.
- Em Pix, TED, boleto e débito, o texto do banco mistura modalidade e nome ("Transferência enviada pelo Pix|Ana"). O nome vira a descrição e o favorecido, a modalidade fica em `origin.method` e o texto do banco continua em `origin.original`, visível no detalhe e na busca. O nome sai do texto, que quase sempre o traz; o campo próprio do provedor completa quando falta. Em transferência própria o nome é da própria pessoa e não é usado.
- O Pluggy pode trocar o ID de uma transação de cartão no fechamento da fatura. A compra ainda em aberto é reconhecida por data, valor e descrição e só troca de ID.
- Endpoints usados: `/auth`, `/items/{id}`, `/accounts`, `/bills`, `/v2/transactions`, `/v2/investments` e `/v2/investments/{id}/transactions`. O guia pessoal só confirma `/accounts`; se `/items/{id}` for negado (403), poder ler as contas vale como autorizado.

## RF-17 — Sincronização e resiliência

- Buscar dados novos em segundo plano mesmo com a interface fechada. A periodicidade respeita os limites do provedor; não prometer atualização em tempo real.
- Distinguir horário da consulta à API de horário da última atualização financeira, quando conhecido. Uma consulta bem-sucedida pode retornar os mesmos dados.
- A ação de atualizar a interface pode buscar o espelho disponível na API; o texto deve esclarecer quando não é possível forçar nova coleta bancária.
- Repetir consulta ou lote sem duplicar lançamentos ou destruir correções manuais.
- Reprocessar falhas parciais e retomar paginação sem considerar uma consulta incompleta como histórico integral.
- Associar pendências que se tornaram efetivadas e preservar mudanças relevantes de origem.
- Em reconexões, oferecer vínculo com a conta anterior, revisar identificadores externos e reconciliar o histórico. Não assumir que o item conservará seu ID.
- Ausência de dados em uma resposta não autoriza apagar contas, zerar saldos ou eliminar histórico. Investigar autorização, falha, filtro, paginação e cobertura.
- Distinguir remoção confirmada pela origem de ausência temporária. Alterações relevantes devem ser revisáveis.
- Guardar proveniência, data de consulta e período importado; dados de diagnóstico devem ser minimizados e não expor segredos.

## Consentimento e desconexão

- Desconectar interrompe as consultas do Vintilha e mantém o histórico. A autorização continua no Pluggy, e é lá que termina: a tela diz isso antes de confirmar.
- Quando o banco pede nova confirmação, ela é feita no Pluggy; depois, "Verificar de novo" retoma a leitura.
- Excluir a conta do Vintilha apaga chaves, vínculos e dados em cascata, sem nada a revogar no provedor.

## Fluxo implementado

1. `GET /api/open-finance` devolve a situação das chaves (`hint` e `refusedAt`), `testOnly` e os vínculos, cada um com a instituição do catálogo (`catalogId`), o final do ID (`itemHint`), desde quando há dados (`since`), as contas e cartões que vieram dele (`links`) e as leituras, da mais nova para a mais antiga (`readings`). Não leva valores financeiros, chaves nem o ID inteiro.
2. `PUT /api/open-finance/keys` confere e guarda o par; `DELETE` o apaga. `POST /api/open-finance` recebe o banco, do catálogo ou por nome, e o `itemId`; nada é gravado antes de o Pluggy reconhecer o ID. `POST /api/open-finance/{id}/item` troca o ID de um banco e mantém o que já veio dele. ID recusado volta com o motivo: não encontrado, já em uso, fora do ambiente de teste ou chaves recusadas. O limite é de 30 bancos por espaço.
3. `POST /api/open-finance/{id}/preview` reúne páginas de recursos e movimentos, guarda um ponto de retomada por página, separa os valores cifrados e devolve só um resumo, sem criar nada. Para cada recurso, informa o registro local a que ele já esteve ligado ou os registros feitos à mão que podem ser o mesmo.
4. `POST /api/open-finance/{id}/confirm` recebe a revisão da prévia (30 minutos) e o destino de cada recurso. **Adicionar o banco já é a decisão de importar (D-74):** a tela pede a prévia e confirma tudo em seguida, em reais, sem lista para escolher. Ela só para em duas perguntas: se uma conta ou cartão feito à mão e ainda sem vínculo é o mesmo do banco, e quais são o fechamento e o vencimento de um cartão quando o provedor não informa. Destinos de outro tenant, arquivados, moedas incompatíveis e contas comuns para investimentos são recusados antes da primeira gravação financeira. Conta ou cartão que o banco passe a informar depois da primeira importação ainda não entra sozinho; investimento novo entra.
5. Após a confirmação, os casos de uso internos criam/associam contas e cartões, importam lançamentos/charges e declaram posições datadas. Movimentações de investimentos com tipo, quantidade, preço e custos conhecidos usam `Investments.importConnectedOperation`; lacunas ficam para revisão, sem inventar custos zero, compras ou rendimentos. As operações e declarações compartilham as regras existentes de posição, sem dupla contagem. A cotação de um investimento é o saldo do banco dividido pela quantidade, na data do saldo, com a origem "instituição conectada".
6. O resultado informa criados, associados, atualizados, duplicados, revisão e falhas/parcial. Quando uma conta, um cartão ou os investimentos falham, `failedNames` traz os nomes, e a tela mostra um erro com eles no lugar da mensagem de sucesso. As correções manuais e os tombstones locais prevalecem. Identidade financeira local não é substituída pelo ID externo.
7. `POST /api/open-finance/{id}/sync` e o worker usam os mesmos casos de aplicação. O worker consulta cada vínculo confirmado no máximo a cada três horas, ou mais, quando o provedor pede espera; não força coleta no banco. Ficam guardadas a última consulta, a referência do saldo e até 100 resultados por vínculo. Resposta vazia ou incompleta nunca remove registros nem vira saldo zero.
8. `POST /api/open-finance/{id}/revoke` desconecta: é uma mudança só local, sem chamada externa.

### A tela de Conexões

`/app/connections`, no site, e Mais → Conexões, no app, respondem uma pergunta: até que dia cada banco contou o que aconteceu. As regras puras ficam em `src/modules/open-finance/read-models`: `connections.ts` (estado, cobertura, próximo passo) e `connect-flow.ts` (busca do banco, perguntas e soma do que chegou). O estado de cada tela fica em hooks sem desenho (`use-connect-flow.ts`, `use-keys-form.ts`, `use-bank-update.ts`, `use-bank-contents.ts` e `use-import-question.ts`), usados pelos dois. O desenho segue o protótipo aprovado pelo Danilo em 27/12/2026.

- **Primeira vez:** três paradas numa linha: conectar no Pluggy, colar as chaves e adicionar cada banco.
- **Lista:** o bloco noite mostra quantos bancos estão em dia e uma trilha por banco nos últimos 12 meses: linha cheia até a última leitura e pontos vermelhos no que falta. Banco que ainda não trouxe nada, ou desconectado, fica só nos cartões. Quem precisa da pessoa vem primeiro, com a ação no cartão.
- **Página do banco** (`?consent=<id>`): dados até quando, o que vem dele, com ligação para cada conta e cartão, as últimas leituras e a ligação com o Pluggy, com a troca do ID e a desconexão.
- **Adicionar banco:** uma pergunta por vez: qual banco, o ID dele, a leitura e só o que o banco não informou. No fim, a soma do que chegou; se algum valor faltar, não há total. Fechar numa pergunta não importa nada.
- **Chaves:** situação, quantos bancos usam, trocar e remover. Recusadas ou ausentes, um aviso no topo diz desde quando os bancos pararam e leva a colar novas.
- **Banco parado:** cada valor da página diz de que dia é, para o saldo antigo não parecer atual.
- **O que ficou de fora** é mostrado no fim da conexão, com o motivo. Nas leituras seguintes aparece só a contagem: esses itens não foram importados e não entram na fila de revisão.

No app, cada campo é colado pelo menu do próprio sistema, e o segredo aparece enquanto é colado: em um campo de senha, o iPhone ofereceria guardá-lo como a senha do Vintilha. São escolhas provisórias.

Outras escolhas provisórias:

- Um banco está "parado" quando a autorização venceu ou quando a última leitura é de antes de ontem.
- `since` é a data mais antiga já trazida; a trilha não mostra falhas no meio do período.

### Mapeamento físico e fronteiras

`vintilha.open_finance_connections` tem `tenant_id REFERENCES vintilha.tenants ON DELETE CASCADE`, PK composta, RLS forçada e grants SELECT/INSERT/UPDATE para web e worker. `data` guarda vínculo, instituição, ID do banco, estados, datas, nomes, descrições e categorias sugeridas, referências locais, contagens e pontos de retomada. `secret` cifra os mapas de saldos, valores, preços, quantidades e custos. O mesmo ID não entra duas vezes no mesmo espaço; em espaços diferentes, sim, porque quem o digita precisa das chaves que o abrem.

`vintilha.open_finance_keys` tem a mesma cascata e RLS forçada. A web lê, grava e apaga; o worker lê e só pode marcar a recusa (`refused_at`).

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

### Cobertura conservadora

- Só BRL e pessoa física. A cobertura varia por instituição e produto: nada é prometido antes de o banco responder.
- O primeiro saldo de uma conta sem saldo inicial é o do banco menos os movimentos importados, na data do movimento mais antigo. Um saldo já registrado nunca é trocado, nem zerado, pela sincronização.
- Pendências com identidade estável são atualizadas para efetivadas pelo caso de uso. Mudanças de valor ou ciclo e candidatos a duplicata exigem revisão.
- Posições ausentes permanecem `null`. Eventos como come-cotas, custódia, proventos, impostos ou operações sem custos completos ficam para revisão; não viram compras ou vendas silenciosamente.
- Suporte visual no catálogo e suporte de conexão são informações independentes.

## Validação

- As suítes usam um Pluggy falso em loopback, sem internet: paginação, repetição, resposta vazia ou parcial, chaves recusadas, ID desconhecido ou repetido, reconexão com IDs diferentes e dois tenants.
- O Pluggy já foi usado com as contas do dono, na instalação dele. O fluxo com as chaves coladas na tela só foi exercitado com o Pluggy falso.
- Para abrir a instalação a outras pessoas, vale o [aceite](entrega-e-aceite.md).
