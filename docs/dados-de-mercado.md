# Dados de mercado (brapi)

Implementação de **05/11/2026**, a pedido do usuário (D-51). A área de Investimentos passa a consultar a brapi por um conector interno, com cache compartilhado em duas camadas: Redis e depois PostgreSQL. Continua **somente em desenvolvimento, com dados inventados**. A [avaliação do módulo](investimentos.md) segue como catálogo de requisitos. Os demais conectores continuam como descritos em [conectores externos](conectores-externos.md).

## O que muda para a pessoa

- **Detalhe do ativo.** Um painel de mercado mostra o último preço público, com o ticker, a fonte (brapi) e o aviso de atraso. Ao lado ficam a variação sobre o fechamento anterior, o instante a que o preço se refere e quando foi consultado. Abaixo, a série de fechamentos diários disponível. O painel carrega depois da página, para que um provedor lento não bloqueie o resto.
- **Registrar como cotação.** O preço de mercado só entra na carteira quando a pessoa pede. Vira uma cotação própria, com data, natureza e fonte `brapi`: `close` quando o pregão daquele dia já acabou (data anterior a hoje no calendário de São Paulo) e `delayed` quando é do pregão de hoje. Se já existe cotação naquele dia, a da pessoa é mantida e nada é sobrescrito. Repetir a ação não duplica o registro.
- **Carteira.** "Registrar cotações de mercado" faz o mesmo para todos os ativos elegíveis com posição aberta hoje (até 50 por vez) e resume quantos foram registrados, mantidos, sem dados e com falha.
- **Elegíveis:** ativos ativos, com ticker e listados, exceto cripto. Fundo não listado, ativo sem ticker e cripto mostram o próximo passo, e nada é consultado.
- **Sem acompanhamento ao vivo.** Não há polling nem atualização automática em segundo plano. Uma consulta só acontece quando alguém abre o detalhe de um ativo ou pede o registro, e o cache absorve as repetições. A interface diz "atrasado" e mostra datas, sem sugerir que substitui a corretora.

### Por que a série diária não entra nas avaliações

A brapi informa que, em intervalos diários, `open/high/low/close` "podem vir ajustados", e que `adjustedClose` "considera proventos, desdobramentos e grupamentos". Os preços originais (`raw*`) exigem o plano Pro. Uma série ajustada após um desdobramento poria preços na escala nova ao lado de quantidades declaradas na escala antiga, e a avaliação histórica sairia errada. Por isso a série é só contexto visual. A carteira continua avaliada pelas cotações da pessoa (RF-11), e a que vem do mercado é o preço da cotação, que se refere a um instante e não é ajustado.

## Arquitetura

| Parte | Onde | Papel |
| --- | --- | --- |
| Porta | `src/modules/connectors/ports.ts` | `MarketDataConnector`: `quote`, `dailyHistory`, `events`, `configured` e `source`. `MarketDataFailure` com códigos fechados |
| Adaptador | `src/adapters/connectors/brapi-market-data.ts` | REST v2 sem SDK. Só ali existem caminhos, campos e status da brapi |
| Cache compartilhado | `src/modules/market-data/application/market-data.ts` | `MarketData`: Redis → PostgreSQL → provedor, deduplicação e espera após limite |
| Camadas | `src/adapters/market-data/redis-cache.ts`, `src/adapters/postgres/market-archive.ts` | `MarketFastCache` e `MarketArchive` |
| Caso de uso | `src/modules/investments/application/market.ts` | `InvestmentMarket`: autoriza no tenant, resolve o ativo e registra cotações |
| Composição | `src/bootstrap/market-data.ts`, `src/bootstrap/application.ts` | Escolhe provedor e camadas a partir do ambiente |
| HTTP | `GET /api/investments/assets/[id]/market`, `POST /api/investments/market-quotes` | Sessão, origem e erros pelo contrato comum. A antiga `POST /api/external/quotes`, que repassava tickers sem cache, foi removida |

Domínio e casos de uso não conhecem a brapi. Trocar de provedor é escrever outro adaptador da mesma porta. `source` identifica a origem de cada número guardado, e o cache separa as fontes pela chave.

### Ordem de leitura

1. **Redis** (`market:v1:<fonte>:<tipo>:<SÍMBOLO>`, com o prefixo `vintilha:`). Uma entrada só existe enquanto está fresca, e o TTL é o que resta da validade. Um acerto devolve direto, sem tocar no banco.
2. **PostgreSQL** (`vintilha_market`). Se a última consulta ainda está na validade, o resultado vem do banco e volta ao Redis com o TTL restante.
3. **brapi.** Só quando nenhuma camada tem um dado utilizável. A resposta vai para o banco e para o Redis.

Falha do Redis (fora do ar, lento por mais de 500 ms, sem `REDIS_URL`) vale como ausência. Os comandos não ficam em fila offline: falham na hora e a leitura segue para o banco. Sem Redis, o PostgreSQL continua evitando chamadas repetidas.

### Validade por tipo de dado

| Dado | Validade | Motivo |
| --- | --- | --- |
| Cotação | 30 min (`MARKET_QUOTE_TTL_SECONDS`, de 900 a 86.400) | É o atraso do plano gratuito. Perguntar antes devolve o mesmo número. O mínimo de 15 min (atraso do Startup) evita consultas repetidas; o Pro, de 5 min, exigiria rever esse limite |
| Série diária | 12 h | Pregões encerrados não mudam. Uma requisição traz a janela inteira do plano (`BRAPI_HISTORY_RANGE`, padrão `3mo`), pois a cota conta requisições, não pontos |
| "Sem dados" | 24 h | O mesmo símbolo inexistente não é perguntado de novo antes disso |
| Espera após 429 | `Retry-After` (até 1 h) ou 60 s | Durante a espera nenhuma chamada sai para o provedor, em nenhum símbolo |

### Concorrência

- **Mesmo processo.** Pedidos simultâneos da mesma chave compartilham uma única promessa.
- **Entre processos.** Lock `SET NX PX` de 15 s no Redis, liberado só por quem o tem, com comparação de token em Lua. Quem não obtém o lock espera até 4 s pela resposta do outro, relê o banco e só então chama o provedor, caso o outro tenha falhado.
- **Provedor.** O adaptador respeita `BRAPI_MAX_CONCURRENCY` (padrão 1, o limite de requisições simultâneas do gratuito), e o registro em lote consulta um ativo por vez.

### Falhas e ausência

| Situação | Resultado |
| --- | --- |
| Provedor sem dados para o símbolo (fora de `results` ou 404) | `not-found`, lembrado por 24 h. Nada é inventado |
| Falha (401, 403/400 de plano, 429, 5xx, timeout, rede, resposta malformada) | Código fechado. Se houver dado guardado, ele volta como `stale` com o motivo. Se não houver, `unavailable` |
| Sem token ou provedor | Nenhuma chamada. O que já estava guardado aparece como desatualizado. Ações de registro respondem 503 e a tela mostra "Serviço indisponível" |
| Resposta vazia ou símbolo que some | O histórico guardado continua. Nunca se apaga dado local por resposta vazia |
| Provedor reajusta a série (desdobramento etc.) | Detectado quando um pregão sobreposto muda mais de 0,1%. Começa uma série nova (`series_from`). As sessões antigas ficam guardadas, mas não são emendadas à nova |

Mensagem do fornecedor nunca chega a tela, log, banco ou resposta. O token vai só no cabeçalho `Authorization: Bearer` (a documentação desaconselha `?token=`, que fica em logs), com `redirect: "error"` e timeout de 8 s.

Valores ausentes seguem D-37 na tela e continuam `null` no domínio: preço que falta não vale zero, e total parcial continua sinalizado como antes.

## Persistência e isolamento

A migration [0016_market_data](../migrations/0016_market_data.sql) cria o schema **`vintilha_market`**, separado do `vintilha` privado. Assim o schema privado mantém a regra de que toda tabela tem `tenant_id` com RLS forçada (verificada pelo `dev:check`).

| Tabela | Conteúdo | Chave |
| --- | --- | --- |
| `quotes` | Última cotação respondida: símbolo respondido, nome, moeda, preço, fechamento anterior, variação, instante e consulta | `(source, symbol)` |
| `daily_prices` | Pregões acumulados entre consultas, além da janela que o plano devolve | `(source, symbol, trade_date)` |
| `lookups` | Última consulta por tipo, resultado (`found`/`not-found`) e início da série atual | `(source, symbol, kind)` |

- **Sem tenant, de propósito.** O mesmo símbolo é consultado uma vez para toda a instalação. Nenhuma coluna guarda pessoa, quantidade, custo ou texto livre. Símbolo, moeda, escala e positividade são restringidos por `CHECK`. O cache revela apenas que algum participante consultou um ticker, nunca quem.
- **Preço em claro.** São cotações públicas de bolsa, não valores financeiros da pessoa (D-36). Quando registrado como cotação própria, o preço vai para `invest_quotes`, no tenant, como as cotações manuais já iam.
- **Privilégios.** A web tem `SELECT, INSERT, UPDATE`, sem `DELETE`/`TRUNCATE`, e o worker não tem acesso. Uma gravação atrasada nunca substitui outra mais nova (`WHERE fetched_at <=` / `checked_at <=`).
- **Exclusão de conta (D-49).** Não toca no cache, que não pertence a ninguém. As cotações registradas pela pessoa saem com o tenant, por cascata.
- **Redis.** Guarda só as mesmas respostas públicas, sem dado de tenant. No Compose de desenvolvimento roda como usuário `redis`, sem capabilities, com disco somente leitura, sem persistência e sem porta publicada (só a rede interna). Por isso usa `--protected-mode no` sem senha. Fora desse ambiente use `rediss://` com autenticação. A produção continua bloqueada.

## Configuração

| Variável | Processo | Padrão |
| --- | --- | --- |
| `MARKET_DATA_PROVIDER` | web | `brapi` em `.env.example`. Vazio ou `none` desliga |
| `BRAPI_API_TOKEN` | web | Vazio = não configurado. Em desenvolvimento, em `.secrets/development/market-data.env` (0600), lido só pela web |
| `BRAPI_API_BASE_URL` | web | `https://brapi.dev`. HTTP só em loopback, para dublê de teste |
| `BRAPI_HISTORY_RANGE` | web | `3mo` (`1mo`…`max`, conforme o plano) |
| `BRAPI_MAX_CONCURRENCY` | web | `1` (1 a 16) |
| `MARKET_QUOTE_TTL_SECONDS` | web | `1800` |
| `REDIS_URL` | web | `redis://redis:6379/0` no Compose de desenvolvimento. Opcional |

Configuração inválida nunca derruba a web: o painel administrativo mostra a integração como não configurada, e as telas mostram "Serviço indisponível". O painel não faz chamada ao provedor para medir disponibilidade, e o status responde sem gastar a cota.

## Limitações conhecidas

- Plano gratuito: 15.000 requisições/mês, 1 ticker por requisição, 1 simultânea, atraso de cerca de 30 min, histórico de até 3 meses e só intervalo `1d`, sem dividendos. Os quatro tickers de teste (PETR4, MGLU3, VALE3, ITUB4) funcionam sem token. O código não usa esse modo.
- Proventos e eventos do provedor não estão ligados (`events` responde indisponível). Proventos manuais não dependem disso.
- Não há busca de ativos por nome na brapi (`/api/v2/tickers`). O cadastro continua manual.
- A série acumulada pode juntar pregões de dias diferentes de consulta sem reajuste detectado se a revisão do provedor estiver abaixo de 0,1%.
- Os termos de uso da brapi (`/terms-of-use`) responderam 404 na consulta. Cache, armazenamento e exibição seguem só a orientação da FAQ: "use cache quando fizer sentido e evite repetir chamadas se o dado ainda está dentro do delay contratado". Reconfirmar antes de uso real ou redistribuição.
- O fechamento é o último preço do pregão (`regularMarketPrice` com `regularMarketTime` em dia anterior). A documentação não diz quando a barra diária fica definitiva.

## Fontes

Consultadas em **05/11/2026**: [visão geral](https://brapi.dev/docs), [autenticação](https://brapi.dev/docs/authentication), [cotação v2](https://brapi.dev/docs/acoes/cotacao), [cotação v1](https://brapi.dev/docs/acoes), [histórico v2](https://brapi.dev/docs/acoes/historico), [lista de tickers](https://brapi.dev/docs/tickers), [erros e solução de problemas](https://brapi.dev/docs/troubleshooting), [versionamento](https://brapi.dev/docs/versioning), [FIIs](https://brapi.dev/docs/fiis), [preços e planos](https://brapi.dev/pricing), [FAQ do plano gratuito](https://brapi.dev/faq/api-e-gratis-mesmo) e [FAQ de limitações](https://brapi.dev/faq/quais-as-limitacoes). `/llms.txt` e `/terms-of-use` responderam 404.

Mudanças relevantes em relação à pesquisa de 31/10/2026: a documentação recomenda `/api/v2/...` para integrações novas (`/api/quote` segue sem data de remoção). Dados ausentes ficam fora de `results` e só há 404 quando nenhum ticker tem cotação. `historicalDataPrice.date` é inteiro em segundos Unix. Os planos pagos têm 150.000 (Startup) e 500.000 (Pro) requisições/mês, 4 e 16 simultâneas, 10 e 20 tickers por requisição, atraso de 15 e 5 min e histórico de 1 e mais de 10 anos. O 429 cobre cota mensal e concorrência, com `Retry-After`. Preços anuais exibidos: R$ 1.199,90 (Startup) e R$ 1.399,90 (Pro), também cobráveis por mês. Não houve contratação.

Também consultados: [@redis/client 6.3.0](https://www.npmjs.com/package/@redis/client) (30/09/2026, sem dependências) e a imagem `redis:8.8.0-alpine` (22/06/2026), fixada por digest.

## Verificação

- **Unidade** (`tests/unit/market-data.test.ts`): contrato do adaptador com fetch dublê (endpoint, cabeçalho, decimais exatos, renomeação, 404/ausência, códigos fechados sem mensagem do fornecedor, `Retry-After`, timeout/rede, resposta malformada, data no calendário da B3, limite de simultaneidade). Também a seleção entre camadas, reaproveitamento e acúmulo do histórico, deduplicação no processo e entre processos, espera após limite, dado desatualizado preservado, provedor não configurado e o caso de uso (autorização, isolamento entre tenants, natureza `close`/`delayed`, cotação existente preservada, idempotência, elegibilidade). A configuração fica em `runtime-config.test.ts`.
- **API** (`tests/api/market-data.test.ts`, mais o contrato comum): sessão, origem, `no-store`, 503 com código fechado e erro inesperado sem detalhes.
- **Integração** (`tests/integration/postgres.test.ts`): PostgreSQL e Redis reais e descartáveis. Cobrem schema sem tenant, privilégios da web e do worker, `CHECK`, decimais, gravação atrasada, acúmulo e nova série, Redis com TTL, lock com token, compartilhamento entre processos e queda rápida para o banco.
- **Componentes e E2E:** painel de mercado e registro em lote, com o dublê de brapi em loopback (`tests/e2e/support/fake-brapi.ts`), Redis real e contagem de chamadas para provar o reaproveitamento.

### Resultado — 06/11/2026

| Verificação | Resultado |
| --- | --- |
| Unidade, API e componentes com cobertura | 2.428 testes em 59 arquivos passaram; limiares mantidos |
| Integração (PostgreSQL e Redis reais) | 86/86 |
| E2E integral | 438/441. As 3 falhas (`organization`: centralização de ícone com 4 px de diferença; `transactions`: cards com filtros abertos) se repetem no commit-base sem esta alteração e não tocam em investimentos. Os 5 cenários de mercado passaram |
| Estáticas | typecheck, lint, format:check e check:messages (3.001 chaves) |
| Inspeção visual | Painel em 360/768/1440 px, claro/escuro, pt-BR/en e nome longo; estados sem dados e com falha; resumo do registro em lote na carteira |

O e2e expôs um defeito que a unidade não pegava: o registro em lote lia o repositório com a autorização de escrita, e o repositório real exige uma autorização por operação (403). O dublê dos testes de unidade passou a impor a mesma regra; com ele, o teste falhava antes da correção.
