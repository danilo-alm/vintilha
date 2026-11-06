# Conectores externos

Decisão do usuário em 02/11/2026: IA (OpenAI), preços de mercado (brapi) e Open Finance (Meu Pluggy) entram agora **apenas como interfaces**. Nenhuma chamada a provedor foi escrita. As ações que dependem deles aparecem na interface, desabilitadas, com o aviso "Serviço indisponível". Esse aviso é sobre ações; a regra de zero neutro para valores (D-37) continua igual.

Atualização em 05/11/2026: o [e-mail transacional](email-transacional.md) é o primeiro conector com adaptador real, o Brevo. Ele fica só no worker e nenhum fluxo do produto o usa.

Atualização em 05/11/2026 (D-51): os **dados de mercado** ganharam o adaptador brapi, lido por um cache compartilhado Redis → PostgreSQL. Ver [dados de mercado](dados-de-mercado.md). Somente desenvolvimento com dados inventados. IA e Open Finance continuam sem chamada a provedor.

## Como está montado

| Parte | Onde | Papel |
| --- | --- | --- |
| Portas | `src/modules/connectors/ports.ts` | `OpenFinanceConnector`, `MarketDataConnector`, `AiConnector`: contratos sem nenhum tipo de fornecedor |
| Adaptador indisponível | `src/adapters/connectors/unavailable.ts` | Responde `status() = { available: false }` e falha com `serviceUnavailable` em tudo. Nunca inventa resposta. Atende IA e Open Finance, e o mercado quando não há token |
| Adaptador de mercado | `src/adapters/connectors/brapi-market-data.ts` | brapi REST v2, composto em `src/bootstrap/market-data.ts` |
| Casos de uso | `src/modules/connectors/application.ts` | `ExternalServices`: autoriza e só então chama a porta |
| Composição | `src/bootstrap/application.ts` | Único lugar a mudar para ligar um adaptador real |
| HTTP | `/api/external/*` | `status` e ações de IA/Open Finance, que hoje respondem 503. Mercado: `/api/investments/assets/[id]/market` e `/api/investments/market-quotes` |

## Para implementar um provedor

1. Criar o adaptador em `src/adapters/connectors/`, com SDK e tipos do fornecedor só ali.
2. Trocar a entrada correspondente de `unavailableConnectors` na composição.
3. Verificar as condições atuais do provedor e registrar fonte e data, como pede o `AGENTS.md`.
4. Ler a credencial de variável de ambiente (`PLUGGY_*`, `BRAPI_API_TOKEN`, `OPENAI_*` já constam em `.env.example`), sem nunca enviá-la ao navegador.

As regras que cada contrato já impõe:

- **Open Finance.** `SyncPage` deixa claro que uma página vazia não prova que o histórico sumiu. `ExternalTransaction.externalId` é estável, para que sincronizar de novo atualize o mesmo registro. `categoryHint` é só sugestão: escolha manual e regra confirmada vencem. `disconnect` só remove o vínculo; o histórico local fica. A lógica de sincronização que preserva edições do usuário ainda precisa ser escrita junto com o adaptador.
- **Mercado.** `MarketQuote` traz o instante do preço, e o cache acrescenta fonte e hora da consulta, porque o valor na tela sempre mostra esses dados. Falhas usam códigos fechados (`MarketDataFailure`). A série diária pode vir ajustada pelo provedor e nunca entra nas avaliações. Eventos corporativos chegam como `MarketEvent`, ainda indisponíveis no adaptador.
- **IA.** `answer` e `insights` recebem fatos já calculados pela aplicação, cada um com o link da evidência. O modelo explica; não calcula. `suggestCategories` só sugere, e regra confirmada tem precedência. Hipóteses vêm separadas de dados.

## Ainda por escrever com cada adaptador

A configuração de IA (ligar e desligar cada uso, limite e consumo estimado, RF-22) não foi criada: sem provedor, não haveria o que medir. `AiConnector.usage` já prevê o consumo.

## Painel administrativo — 04/11/2026

A porta ganhou a razão `not-implemented`, que o adaptador atual passa a responder no lugar de `not-configured`, pois nenhuma credencial mudaria o resultado. O [painel](painel-administrativo.md#integrações) mostra essa razão e quais variáveis estão definidas, sem valores. Ao escrever um adaptador, responda `not-configured` quando faltar credencial. O adaptador do Pluggy também precisa desconectar os itens da pessoa quando a conta for excluída; hoje a exclusão só alcança o banco e o bucket.

## Interface de conversa — 04/11/2026

O Assistente tem uma [interface de conversa](ia-insights-relatorios.md#interface-de-conversa--04112026), com mensagens acima do campo de escrita. Ela consulta `/api/external/status` e mantém o envio bloqueado quando `ai` é falso ou quando a disponibilidade não pôde ser confirmada. O aviso operacional permanece visível. O endpoint `/api/external/ask` e suas verificações de autorização/origem continuam os mesmos; o adaptador atual segue respondendo 503 e nenhuma chamada a provedor foi acrescentada. Os estados de resposta e falha são verificáveis com doubles de teste, sem expor uma demonstração na aplicação.
