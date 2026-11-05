# Open Finance e Meu Pluggy

Detalha RF-16 e RF-17. Decisão confirmada: **Meu Pluggy + API para uso pessoal**, aceitando as condições gratuitas atuais. Consulta das fontes em 31/10/2026.

A integração usa BankDataConnector e adaptador Pluggy com SDK oficial Node; domínio, web e worker não acessam a API do provedor diretamente. Cada vínculo, importação e tarefa preserva contexto de tenant e proteção dos dados. Multi-tenancy do produto não altera a restrição de aquisição de dados próprios no caminho gratuito. Ver [arquitetura](arquitetura-tecnica.md) e [segurança](seguranca-multitenant.md).

## Condições externas verificadas

Revalidação em **02/11/2026**, na [mesma fonte oficial](https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use): o uso gratuito permanece pessoal, até cinco conexões, sem uso comercial; produtos para usuários seguem a integração regular e contato comercial. A intenção futura de planos pagos do Vintilha não amplia essa permissão. O guia também informa que `GET /v2/items` não está disponível para Meu Pluggy: o operador fornece o itemId do Dashboard, sem descobrir todos os itens por esse endpoint. Nenhum vínculo real foi criado; a contratação/cobertura comercial continua pendente.

- O guia da Pluggy descreve uso gratuito dos próprios dados, limitado a cinco conexões e sem uso comercial. O caminho passa pelo Meu Pluggy e pelo conector MeuPluggy no Dashboard.
- Cada banco conectado é representado por um item; conexão, instituição e conta financeira precisam ser distinguidas.
- A atualização do Meu Pluggy ocorre a cada 24 horas. Os itens espelham essas atualizações, aceitam webhooks e não podem ser atualizados manualmente pela API.
- A autorização para o aplicativo ler as conexões dura um ano e é separada dos consentimentos de cada banco. Renovação exige autenticação do usuário; sincronização não renova essa autorização.
- Uma autorização vencida pode produzir respostas vazias antes de o erro aparecer no estado do item. Após renovar, o identificador do item pode mudar.

Fonte: [guia oficial de uso pessoal](https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use).

O [guia Meu Pluggy](https://meu.pluggy.ai/api-guide) também descreve o fluxo de acesso próprio e a atualização diária. As condições devem ser reconfirmadas antes de implementar. Não confundir o fluxo gratuito com trial empresarial ou com contratação comercial de conectores.

## RF-16 — Configurar e vincular

1. Explicar o que ficará armazenado na instalação e quais serviços externos participarão.
2. Orientar a criação da conta pessoal e autorização dos bancos no Meu Pluggy.
3. Orientar a configuração do conector MeuPluggy e obtenção das credenciais e identificadores necessários no Dashboard. O onboarding inicial pode usar esse fluxo assistido, sem prometer conexão bancária inteiramente embutida no tracker.
4. Permitir registrar credenciais no ambiente seguro do servidor; apresentar somente situação e identificação mascarada na interface.
5. Exibir as contas e cartões efetivamente disponíveis e permitir escolher quais acompanhar.
6. Vincular conta local existente ou criar uma nova, com instituição, moeda, apelido, período disponível e saldo inicial revisados.
7. Mostrar resultado da primeira importação e encaminhar inconsistências à fila de revisão.

A experiência deve informar o limite de conexões, sem tratá-lo como limite de contas locais. Contas manuais não devem ser limitadas artificialmente a cinco.

## Identidade e cobertura

- Manter vínculo entre instituição real, conexão externa, conta local, cartão e produto. O conector proxy não pode fazer todas as contas aparecerem com marca Pluggy.
- Confirmar de quais campos virão a instituição de origem e os metadados visuais no fluxo MeuPluggy; se faltarem, permitir associação manual ao catálogo local.
- Selecionar produtos e registros realmente disponíveis; não prometer investimentos, limites, faturas ou parcelas para todas as instituições.
- A API geral documenta posições e movimentações de investimento; validar esses endpoints no caminho Meu Pluggy e na instituição usada antes de prometer sincronização da carteira. Cadastro manual e cotação de mercado são independentes dessa cobertura; ver [avaliação de investimentos](investimentos.md).
- Mostrar a primeira e a última data de dados obtidos; preservar histórico anterior importado manualmente.
- Suporte visual no catálogo e suporte de conexão são informações independentes.
- O tracker não deve solicitar nem armazenar a senha de acesso ao banco. As autorizações são feitas nos fluxos do provedor/banco.

## RF-17 — Sincronização e resiliência

- Buscar dados novos em segundo plano mesmo com a interface fechada. A periodicidade local respeita limites do serviço e não altera a cadência de atualização bancária do Meu Pluggy.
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
| Não configurado | Orientação e limite do plano pessoal. | Configurar integração. |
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
- Restringir integração ao próprio titular no caminho pessoal. Gestão de dados bancários de terceiros exige reavaliar condições do provedor.

## Validação obrigatória antes da implementação completa

- Testar ao menos duas instituições realmente utilizadas pelo proprietário, com os produtos e campos que o conector disponibilizar.
- Confirmar conta e cartão, diferenças de produtos, histórico, faturas e representação das parcelas.
- Verificar identificação da instituição através do proxy e os campos de logo/cor disponíveis.
- Exercitar consulta repetida, resposta vazia, autorização vencida, importação parcial e reconexão com ID diferente.
- Registrar limitações reais em vez de completar dados ausentes com inferências silenciosas.

A proposta é somente de leitura. Iniciação de pagamentos, Pix e movimentação bancária estão fora deste escopo.
