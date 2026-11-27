# Sincronização por entidades e app local-first

Plano de refatoração aprovado em 12/11/2026 ([D-54 e D-55](decisoes-e-fontes.md)). Agentes que trabalharem nesta mudança seguem este documento, uma fase por vez, na ordem indicada. O estado de cada fase fica registrado na tabela [Andamento](#andamento); atualize-a na mesma alteração que concluir uma etapa.

## Objetivo

1. **Web:** a tela não volta a carregar um módulo inteiro porque outro módulo mudou. Uma escrita devolve as entidades alteradas com seus valores. O cliente as aplica no cache em memória e recalcula os valores derivados (saldo, fatura, orçamento, patrimônio) sem nova requisição. Mudanças feitas fora da aba, pelo worker, por outra aba ou por outro dispositivo, chegam por um feed de mudanças.
2. **App Expo (futuro):** funciona offline com o mesmo modelo. Guarda as entidades num banco local cifrado, calcula os derivados e aplica as escritas com o mesmo código do servidor, enfileira as escritas e sincroniza quando a conexão volta.
3. **Servidor:** continua sendo a autoridade. Ele valida, grava, recalcula para relatórios, PDF, API, MCP e IA, e resolve conflitos.

O website não guarda dados financeiros de forma permanente: o cache continua só em memória, por aba, escopado ao tenant. A persistência local cifrada vale apenas para o app.

## Código único (regra obrigatória)

Cada regra de negócio existe **em um único lugar**. Servidor, worker, web e app importam o mesmo código; nenhum deles reimplementa uma regra. Esta seção vale para todas as fases e prevalece sobre qualquer atalho de implementação.

**Copiar dados não é duplicação.** O servidor é o original e a web ou o app guardam uma cópia de trabalho, controlada por `version` e cursor. Duplicação proibida é ter **duas implementações da mesma regra**: dois cálculos de saldo, duas divisões de parcelas, dois esquemas de validação do mesmo comando.

### O que é compartilhado

| Camada             | Diretório                           | Conteúdo                                                                                                                                 | Quem usa            |
| ------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Domínio            | `src/modules/<módulo>/domain/`      | Tipos, valores e funções de cálculo (`Money`, `buildInvoice`, `budgetMonth`…)                                                            | Todos               |
| Contratos          | `src/modules/<módulo>/contracts/`   | Esquemas `zod` de entrada, tipos de visão e de comando, códigos de falha, nomes lógicos de coleção e tipos do protocolo de sincronização | Todos               |
| Comandos           | `src/modules/<módulo>/commands/`    | Regras de escrita: o que uma ação provoca no estado (ver [seção 3](#3-regras-compartilhadas))                                            | Servidor e app      |
| Modelos de leitura | `src/modules/<módulo>/read-models/` | Regras de leitura: a visão de cada tela a partir do estado                                                                               | Servidor, web e app |

### O que nunca é compartilhado (e por isso não é duplicado)

Autorização e tenant, cifra e chaves, persistência e RLS, idempotência gravada, registro de mudanças, conectores (Open Finance, mercado, e-mail, IA), relatórios e PDFs, worker e administração. Isso fica só no servidor e não tem equivalente no cliente.

### Regras para quem implementa

1. **Código compartilhado é puro:** sem I/O, sem `async`, sem `Date.now()`, `new Date()`, `Math.random()` ou `crypto.randomUUID()`. A data de hoje, o instante e os IDs novos chegam por parâmetro. Também não importa Next, React, Node, adaptadores, `server-only` nem SDKs.
2. **Antes de escrever uma regra, procure a existente** em `domain/`, `contracts/`, `commands/` e `read-models/`, e estenda-a. Não copie trechos para adaptar.
3. **Componentes não calculam valores financeiros.** Somas, saldos restantes, totais, percentuais exibidos e proporções de progresso vêm prontos do modelo de leitura. O componente só formata. A única exceção é escala puramente gráfica (largura de uma barra a partir de números já calculados).
4. **Casos de uso do servidor são cascas:** autorizar, validar com o esquema de `contracts/`, chamar o comando dentro de `store.change`, devolver o resultado. A função passada a `store.change` contém apenas a chamada ao comando.
5. **Rotas de projeção e telas chamam o modelo de leitura**; não montam a visão por conta própria.

### Quando a duplicação parecer inevitável

O agente **não duplica em silêncio**. Ele interrompe, explica ao usuário o motivo, as alternativas consideradas e o custo de manter as duas cópias, e só segue com a aprovação dele. Aprovada, a duplicação entra na tabela [Duplicações justificadas](#duplicações-justificadas) com:

- o motivo;
- onde ficam as duas cópias;
- o teste de paridade que falha se elas divergirem.

### Como isso é verificado

- **Lint (fase 3):**
  - `no-restricted-imports` e `no-restricted-globals` em `domain/`, `contracts/`, `commands/` e `read-models/`.
  - `no-restricted-imports` de `decimal.js` em `components/` e `src/app/`.
- **Testes de paridade:** o mesmo estado sintético produz o mesmo resultado na rota do servidor e no modelo de leitura, e as mesmas entidades gravadas pelo servidor e pelo comando aplicado a uma cópia do estado.
- **Revisão:** toda alteração destas fases confere os itens 3 e 4 acima e relata na entrega qualquer cálculo fora das camadas compartilhadas.

## Estado atual (base desta análise)

| Ponto                        | Situação                                                                                                                                                                                                                                                               | Onde                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cache web                    | TanStack Query só em memória, `staleTime` de 60 s, `gcTime` de 15 min, limpo no logout, em sessão expirada e na troca de tenant                                                                                                                                        | [private-query-client.tsx](../src/lib/private-query-client.tsx)                                                                                                                                                                                                                                                                                                                                                                                               |
| Leitura                      | Uma consulta por tela: cerca de 22 rotas de projeção (`/api/*/page`, `/api/overview/page`, `/api/planning/pages/*`, `/api/cards/collection` etc.) que devolvem a página pronta                                                                                         | `src/lib/private-query.ts` (removido na fase 4), [private-page-query.ts](../src/lib/private-page-query.ts)                                                                                                                                                                                                                                                                                                                                                    |
| Escrita                      | Chamadas a `useMutation().send` e, em seguida, `invalidatePrivateMutation`. O cliente deduz os recursos afetados por regex sobre a URL; as telas abertas são relidas e as fechadas **apagadas**, o que traz o skeleton de volta                                        | `src/lib/private-query-keys.ts` (removido na fase 4), [mutation.tsx](../src/modules/transactions/components/mutation.tsx)                                                                                                                                                                                                                                                                                                                                     |
| Lacunas do mapa              | Corrigidas na fase 0. Antes: `POST/DELETE /api/ledger/views` e `DELETE /api/attachments/:id` não invalidavam nada; [archive-button.tsx](../src/modules/accounts/components/archive-button.tsx) usava `fetch` direto e `window.location.reload()`                       | —                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Telas ainda no servidor      | Listas de conciliação, partilhas, relatórios, revisão, organização, notificações, câmbio e evidências; formulários de criação e edição                                                                                                                                 | `src/app/app/**/page.tsx` com `privatePage()`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Persistência                 | Quase tudo passa por `PostgresStateStore.changeIn`: carrega as coleções do tenant, aplica a mudança em memória e grava apenas as linhas com impressão digital diferente, incrementando `version`; remoções viram tombstone (`deletedAt`)                               | [state-store.ts](../src/adapters/postgres/state-store.ts)                                                                                                                                                                                                                                                                                                                                                                                                     |
| Escritas fora do state store | Contas ([accounts.ts](../src/adapters/postgres/accounts.ts)), arquivos de relatório ([report-files.ts](../src/adapters/postgres/report-files.ts)), `lastUsedAt` de tokens e identidade                                                                                 | —                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Transação                    | `TenantDatabase.run` abre toda transação privada, revalida a role e aplica `SET LOCAL` de RLS                                                                                                                                                                          | [tenant-database.ts](../src/adapters/postgres/tenant-database.ts)                                                                                                                                                                                                                                                                                                                                                                                             |
| HTTP                         | `privateHttp` envolve todas as rotas privadas e é o ponto único da resposta das escritas                                                                                                                                                                               | [application.ts](../src/entrypoints/application.ts)                                                                                                                                                                                                                                                                                                                                                                                                           |
| Domínio                      | 22 arquivos em `src/modules/*/domain`, cerca de 4.500 linhas, só com `decimal.js` e `zod`. Já contém os cálculos centrais: `summarizeBalance`, `balanceAt`, `buildInvoice`, `invoicesOf`, `budgetMonth`, `goalProgress` etc.                                           | `src/modules/*/domain`                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Casos de uso                 | Cerca de 10.800 linhas em `src/modules/*/application`, misturando orquestração (repositório, autorização) e composição de telas (`overview.page`, `planning.*Page`, `investments.home`)                                                                                | `src/modules/*/application`                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Regras de escrita            | 56 chamadas a `store.change` em `src/modules/*/application`, com a regra de negócio escrita dentro da função passada. Todas são síncronas e já recebem o estado em memória, então podem ser extraídas como comandos puros. Relógio e IDs já vêm de `runtime`, injetado | `src/modules/*/application`                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cálculo em componentes       | 14 arquivos de interface fazem aritmética de dinheiro: somas de saldos e faturas, valor restante de estorno, base e percentual de envelopes, divisão de partilhas. Isso duplica regra de leitura e passa para modelos de leitura na fase 3                             | Por exemplo [accounts-page-client.tsx](../src/modules/accounts/components/accounts-page-client.tsx), [invoice-card.tsx](../src/modules/cards/components/invoice-card.tsx), `refundable-purchases.ts` (movido para [read-models/cards.ts](../src/modules/cards/read-models/cards.ts) na fase 3), [envelopes-page-client.tsx](../src/modules/planning/components/envelopes-page-client.tsx), [split-form.tsx](../src/modules/sharing/components/split-form.tsx) |
| Validação                    | Esquemas `zod` ficam em `application/validation.ts`, misturados à camada de servidor                                                                                                                                                                                   | `src/modules/*/application/validation.ts`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| IDs e idempotência           | O servidor gera os IDs (`runtime.id()`). `requestId` existe em contas, cartões, importações, investimentos, planejamento, conciliação, partilhas e lançamentos, mas não em todas as escritas                                                                           | `src/modules/*/application/validation.ts`                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Arquitetura-alvo

```text
                ┌──────────────── servidor (autoridade) ────────────────┐
 escrita ──────▶│ privateHttp → caso de uso → TenantDatabase.run        │
                │   state store grava linhas  ─┐                         │
                │   coletor da transação ◀─────┘ (coleção, id, versão)   │
                │   no commit: cursor do tenant + vintilha.sync_changes  │
 resposta ◀─────│ { resultado, sync: { cursor, changes[com entidade] } } │
                │                                                        │
 GET /api/sync/snapshot  → coleções + cursor (leitura consistente)       │
 GET /api/sync/changes?since=cursor → mudanças paginadas ou reset        │
 GET /api/sync/events (SSE) ◀── NOTIFY no commit: só o novo cursor       │
                └────────────────────────────────────────────────────────┘
        │                                         │
        ▼                                         ▼
  web: store em memória                   app: SQLite cifrado
  (entidades por coleção)                 (mesmas coleções)
        │                                         │
        └──── modelos de leitura puros compartilhados ────┘
              (estado base + parâmetros + data → tela)
```

### 1. Registro de mudanças no servidor

- Tabela `vintilha.sync_changes (tenant_id, seq bigint, collection text, entity_id uuid, version int, op text, changed_at timestamptz)`, com chave `(tenant_id, seq)`. Ela guarda **somente metadados**, sem valores financeiros, e mantém o D-36 sem cifra adicional.
- Tabela `vintilha.sync_cursors (tenant_id primary key, seq bigint)`, com o contador por tenant.
- Ambas declaram `REFERENCES vintilha.tenants(id) ON DELETE CASCADE` (D-49), política RLS, grants mínimos às roles de runtime (INSERT e SELECT; UPDATE só no cursor) e testes de integração ([RLS](rls.md)).
- **Coletor por transação:** `TenantDatabase.run` cria um coletor. `PostgresStateStore.changeIn` registra cada linha inserida, atualizada ou com tombstone (coleção lógica, id, nova versão, `upsert` ou `delete`). Os adaptadores fora do state store (contas, arquivos de relatório) registram explicitamente. Coleções internas ficam fora: `ledger_requests`, `api_tokens` e `lastUsedAt`.
- **Cursor alocado uma única vez, no fim da transação:** antes do commit, `UPDATE sync_cursors SET seq = seq + n ... RETURNING seq`, seguido da inserção das linhas. Alocar no fim, depois de todos os advisory locks de módulo, evita deadlock em transações compostas. O lock de linha do cursor serializa os commits do mesmo tenant, e assim um leitor nunca vê `seq` maior antes de um menor ainda não confirmado. A contenção por tenant é aceitável num produto pessoal.
- Na mesma transação, depois de alocar o cursor, o servidor executa `pg_notify('vintilha_sync', '<tenant_id>:<cursor>')`. O PostgreSQL só entrega o aviso depois do commit e descarta os avisos de transações desfeitas. O payload não leva valores, nomes nem coleções (ver [Eventos em tempo real](#eventos-em-tempo-real)).
- A remoção é ordenável por versão: o tombstone entra no registro como `delete` com a versão seguinte à da linha. A linha mantém a sua `version`, porque o envelope `secret` usa a versão no AAD; incrementá-la tornaria o valor selado ilegível para auditoria. Como um tombstone nunca volta a ser carregado nem reescrito, a versão do registro não colide com outra.
- O worker (Open Finance, agendas, notificações, PDF) usa o mesmo caminho, e suas mudanças entram no feed sem código extra.
- Retenção: o worker compacta, a cada rodada, as mudanças mais antigas que `SYNC_CHANGE_RETENTION_DAYS` (padrão 90 dias, decisão de 12/11/2026), pela função `vintilha_jobs.compact_sync_changes` (`SECURITY DEFINER`, executável só pelo worker; as roles de runtime continuam sem `DELETE`). Um cliente com cursor anterior ao mais antigo retido, ou atrás do cursor do tenant quando nada restou no registro, recebe `reset` e volta ao snapshot.

### 2. Protocolo de sincronização

Os nomes de coleção são lógicos e estáveis (`ledger.entries`, `cards.charges`, `planning.budgets`…), mapeados a partir das especificações de coleção. O cliente nunca vê o nome físico da tabela.

| Rota                                             | Função                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/sync/snapshot?collections=a,b`         | Lê o cursor e as coleções pedidas na mesma transação `REPEATABLE READ`. Devolve `{ cursor, collections: { nome: Entidade[] } }`. Cada coleção exige a capacidade de leitura do módulo correspondente.                                                                                                                                             |
| `GET /api/sync/changes?since=<cursor>&limit=<n>` | Devolve `{ cursor, hasMore, changes: [{ collection, id, version, op, entity? }] }`, com o corpo atual da entidade em cada `upsert`. Devolve `{ reset: true }` quando o cursor saiu da retenção.                                                                                                                                                   |
| Toda escrita via `privateHttp`                   | Acrescenta `sync: { cursor, changes }` à resposta JSON, com as mudanças da própria transação já com as entidades. As respostas atuais continuam iguais (o campo é aditivo).                                                                                                                                                                       |
| Cabeçalho `X-Entity-Ids` nas escritas            | Lista ordenada de UUIDs que o cliente gerou ao rodar o mesmo comando localmente. O servidor os entrega, na ordem, às chamadas de `newId()` do comando e gera os próprios quando acabam. Id malformado ou repetido na lista dá `400`; id que já existe na coleção, inclusive removido, dá `409` com o `subject`. Decisão do usuário de 12/11/2026. |
| `GET /api/sync/events`                           | Stream SSE (`text/event-stream`) do tenant da sessão. Envia só `{ cursor }` quando há mudanças e um comentário de batimento a cada ~25 s. Nunca envia entidades.                                                                                                                                                                                  |

Regras do cliente:

- Uma entidade só é aplicada se `version` for maior que a local. `delete` remove. Isso torna a aplicação idempotente e independente de ordem.
- O cursor local só avança até o maior valor contíguo recebido pelo feed. As mudanças de uma resposta de escrita são aplicadas na hora, e uma leitura de `changes` cobre qualquer lacuna.
- Gatilhos de leitura na web: a resposta da própria escrita, o evento SSE com cursor maior que o local, o foco da janela e a volta da rede. Antes da fase 5, ou com o stream desconectado, vale um intervalo curto enquanto a aba está visível.
- Escopo, autorização, `Cache-Control: private, no-store`, verificação de origem nas escritas e rejeição de `401`/`403 passwordChangeRequired` seguem as regras atuais ([segurança multi-tenant](seguranca-multitenant.md)). Tokens de API e MCP não ganham acesso a `/api/sync` sem decisão própria.

### Eventos em tempo real

Decidido em D-56: a web recebe avisos de mudança por **SSE**, alimentado por **PostgreSQL `LISTEN/NOTIFY`**, dentro do container `web` existente. Não há container, Redis nem serviço de tempo real externo para isso. WebSocket está fora do escopo: exigiria um servidor customizado, porque Route Handlers do Next não aceitam o upgrade.

- **Produção do aviso:** o `pg_notify` da transação de escrita (seção 1), feito pela web ou pelo worker. Payload: só `tenant_id:cursor`.
- **Escuta:** cada processo web mantém **uma** conexão dedicada com `LISTEN vintilha_sync`, aberta pelo bootstrap a partir de variável de ambiente própria. Ela não pode passar pelo pooler em modo transação: no Supabase, usar a conexão direta ou o pooler em modo sessão. A conexão usa a mesma role restrita de runtime, sem privilégio adicional. Se ela cair, o processo reconecta com backoff e envia a todos os streams um evento de ressincronização, para que cada aba leia `changes` desde o seu cursor.
- **Distribuição:** um registro em memória no processo web associa tenant a conexões SSE abertas. O aviso vai só às conexões daquele tenant. O conteúdo continua vindo de `GET /api/sync/changes`, com autorização normal.
- **Rota SSE:** Route Handler com `ReadableStream`, autenticação pela sessão (como `privateHttp`, sem exigir origem de escrita), `Cache-Control: no-store`, `X-Accel-Buffering: no` e batimento periódico. A sessão é revalidada periodicamente e no aviso de logout entre abas; sessão inválida encerra o stream. O cliente usa `EventSource`, que reconecta sozinho. A cada reconexão, ele lê `changes` desde o seu cursor, porque avisos perdidos durante a queda não são reenviados.
- **Limites:** uma conexão SSE por aba, encerrada quando a aba fica oculta por mais de alguns minutos e reaberta ao voltar. Limite de conexões por sessão, para não esgotar recursos.
- **Proxy reverso no host:** HTTP/2 (em HTTP/1.1, o limite de 6 conexões por domínio esgota com várias abas), buffering desligado e timeout de leitura acima do intervalo de batimento. Documentar em [homologação](ambiente-homologacao.md) e [operação self-hosted](operacao-self-hosted.md).
- **Polling continua como reserva:** sem stream ativo, o cliente volta ao intervalo da fase 4. A ausência de eventos nunca impede a sincronização.
- **App (fase 6):** SSE não é usado em segundo plano. O app lê `changes` ao voltar ao primeiro plano; push silencioso (APNs/FCM) exige decisão própria.

Fora da sincronização (sob demanda e só online): conteúdo de versões de relatório, PDFs, binários de anexos (os metadados sincronizam), dados públicos de mercado (`vintilha_market`), Open Finance, IA, administração e exportação integral.

### 3. Regras compartilhadas

Aplicação direta de [Código único](#código-único-regra-obrigatória).

**Contratos** (`contracts/`):

- Os esquemas `zod` saem de `application/validation.ts`, junto com os tipos de entrada e de visão.
- Os códigos de falha (`invalid`, `conflict`, `notFound`…) passam a ser um tipo compartilhado. A classe de erro HTTP continua no servidor.
- Os nomes lógicos de coleção e os tipos do protocolo de sincronização ficam num módulo `sync` de contratos.

**Comandos** (`commands/`): cada ação de escrita é uma função pura.

```ts
type CommandContext = {
  today: string; // dia de negócio em America/Sao_Paulo
  now: string; // instante ISO, só para carimbos
  newId: () => string; // IDs fornecidos pelo chamador
};
type Command<State, Input, Result> = (
  draft: State, // cópia mutável do estado das coleções envolvidas
  input: Input, // já validado pelo esquema de contracts/
  context: CommandContext,
) => Result;
```

- **Servidor:** autoriza, valida, então `store.change(draft => command(draft, input, context))`. O `context` usa o `runtime` atual (relógio e IDs) ou os IDs enviados pelo cliente.
- **Comandos que envolvem vários módulos:** recebem num único rascunho as coleções envolvidas. É o caso de pagar fatura, que cria o lançamento, pagar uma recorrência, fazer uma transferência ou liquidar uma partilha. A orquestração não fica na casca.
- **Falhas:** o comando lança o código de falha compartilhado e não grava nada. O servidor traduz para HTTP; o app mostra na tela.
- **Web:** não executa comandos, porque confirma no servidor e aplica a resposta.
- **App:** executa o mesmo comando no estado local, marca o resultado como pendente e enfileira o comando. Quando o servidor responde, o app descarta o resultado provisório, aplica as entidades devolvidas e reaplica por cima os comandos ainda pendentes.

**Modelos de leitura** (`read-models/`):

- Cada tela é uma **função pura** `(estado base, parâmetros, hoje, câmbio) → visão`, que reaproveita as funções de domínio.
- A visão devolvida é a mesma que a rota de projeção devolve hoje. A rota passa a chamar o modelo de leitura e continua existindo para servidor, API e testes de paridade.
- Inclui os cálculos hoje feitos em componentes (ver [Estado atual](#estado-atual-base-desta-análise)).
- Valores com `decimal.js`. D-37 continua só de apresentação: o modelo devolve `null` para valor ausente.

### 4. Cliente web

- Store em memória por coleção, indexado por id, com a versão de cada coleção para memorizar os seletores. As regras de limpeza atuais continuam valendo: logout, troca de tenant, sessão expirada e aviso entre abas.
- Hidratação por rota: cada tela declara as coleções de que precisa e o snapshot busca apenas as que faltam. Coleções grandes (`ledger.entries`) podem ser hidratadas por janela de datas, desde que o modelo de leitura declare a janela necessária. Um saldo precisa de todo o histórico da conta: quando ele não estiver hidratado, use o derivado do servidor e não um cálculo parcial.
- As telas leem via seletores sobre os modelos de leitura e não fazem aritmética de valores. O skeleton aparece só enquanto as coleções exigidas ainda não foram hidratadas.
- Escritas: a web confirma no servidor e aplica a resposta, sem atualização otimista nesta refatoração (ver [Questões em aberto](#questões-em-aberto)).
- No fim da migração, `privateMutationResources`, `invalidatePrivateMutation` e as rotas de projeção usadas só pelo navegador são removidos.

### 5. App Expo (fase futura)

- Banco local SQLite cifrado (SQLCipher), com a chave no Keychain/Keystore, com as mesmas coleções lógicas e o mesmo protocolo de sincronização. Sair da conta apaga o banco e a chave.
- Fila de escritas (outbox) persistida e cifrada. Cada escrita leva `requestId`, `version` esperada, a versão do app e, nas criações, o `id` gerado no aparelho. A escrita é aplicada localmente pelo **mesmo comando** do servidor, marcada como pendente e confirmada ou revertida pela resposta do servidor.
- O app **não contém regra de negócio própria**: importa `domain/`, `contracts/`, `commands/` e `read-models/`. O código exclusivo do app é interface, armazenamento local, fila e transporte.
- Versão das regras: o servidor sempre reexecuta o comando, então uma regra desatualizada no aparelho gera no máximo uma prévia corrigida na sincronização. Quando uma regra mudar de forma incompatível, o servidor responde que o app precisa ser atualizado e recusa o comando.
- Conflitos (`409`): o servidor devolve a entidade atual e o app mostra as duas versões para a pessoa escolher. A regra existente vale também aqui: edições da pessoa prevalecem sobre reimportação e sincronização externa.
- Online apenas: Open Finance, cotações de mercado, PDFs, IA, conteúdo de relatórios e binários de anexos. Aparecem como "disponível ao reconectar", com aviso visível (o D-42 não se aplica a avisos operacionais).
- Autenticação por bearer (plugin Expo do Better Auth), a validar antes da implementação.
- Empacotamento: quando o app começar, as quatro camadas compartilhadas viram pacotes do monorepo (por exemplo `packages/core`, com domínio, contratos, comandos e modelos de leitura) importados pela web, pelo worker e pelo app. As fases 1 a 4 deixam esse código sem dependências que impeçam a mudança. A mudança de diretório não pode criar cópias.

## Fases

Cada fase entra em commits próprios (Conventional Commits), com testes na mesma alteração ([estratégia de testes](estrategia-de-testes.md)). Não comece uma fase sem a anterior concluída, exceto onde indicado.

### Fase 0 — Correções do modelo atual

Mantém a web correta durante a transição. Pode correr em paralelo à fase 1.

- Invalidar `ledger/views` em `POST /api/ledger/views` e `DELETE /api/ledger/views/:id`.
- Invalidar `ledger/detail` no envio e na exclusão de anexos. O painel de anexos passa a chamar a invalidação, e o envio deixa de invalidar saldos, cartões e relatórios.
- [archive-button.tsx](../src/modules/accounts/components/archive-button.tsx) usa `useMutation`, sem `window.location.reload()`.
- Teste unitário que percorre todas as rotas de escrita em `src/app/api` e exige um mapeamento não vazio ou uma isenção listada com motivo (prévias, cenários, IA, regras não aplicadas, Open Finance sem efeito em telas em cache).

Aceite: testes unitários e de componente que falham sem a correção; E2E da visão salva e do anexo removido.

### Fase 1 — Registro de mudanças

- Migração das tabelas `sync_changes` e `sync_cursors`, RLS, grants e cascade.
- Coletor em `TenantDatabase.run`, registro em `PostgresStateStore.changeIn` e nos adaptadores fora dele, cursor alocado no fim da transação, `version` no tombstone.
- Mapa de coleções lógicas em um único módulo, sem SDK.

Aceite (`tests/integration`):

- Toda escrita de cada repositório gera exatamente as linhas esperadas.
- Transação que falha não gera nada.
- `seq` é crescente e visível em ordem de commit sob escritas concorrentes de módulos diferentes.
- Transação composta não trava.
- Isolamento entre tenants pela RLS.
- Exclusão da conta apaga o registro.
- Nenhum valor financeiro aparece nas linhas.

### Fase 2 — API de sincronização

- `GET /api/sync/snapshot` e `GET /api/sync/changes`, com autorização por coleção, paginação e `reset`.
- `privateHttp` acrescenta `sync` à resposta das escritas.
- ~~Criações aceitam `id` gerado pelo cliente, `requestId` em todas as escritas e `409` com a entidade atual.~~ Movido para a fase 3 por decisão do usuário (12/11/2026): cada comando extraído recebe `newId` e `requestId` pelo contexto, e o conflito informa a entidade, sem tocar duas vezes os casos de uso.

Aceite: as rotas entram no contrato de `tests/api/route-contract.test.ts`. Testes próprios cobrem paginação, `reset`, permissão por coleção, idempotência por `requestId`, `id` do cliente repetido e o formato de `sync` em escritas de cada módulo.

### Fase 3 — Regras compartilhadas

Sem mudar o comportamento. Primeiro as regras de lint de [Código único](#código-único-regra-obrigatória) (com as violações atuais listadas como pendências da própria fase), depois, por módulo:

1. **Contratos:** mover esquemas, tipos e códigos de falha para `contracts/`.
2. **Comandos:** extrair cada função passada a `store.change` para `commands/`. O caso de uso fica só com a casca. Herdado da fase 2: as criações aceitam `id` gerado pelo cliente (UUID validado, recusado se já existir), toda escrita aceita `requestId` idempotente por tenant, e o `409` devolve a entidade atual.
3. **Modelos de leitura:** extrair cada projeção para `read-models/` e trazer para eles os cálculos hoje feitos em componentes desse módulo.

Ordem dos módulos:

1. Contas e saldos
2. Movimentações
3. Cartões
4. Planejamento
5. Visão geral
6. Investimentos e patrimônio
7. Importações
8. Conciliação
9. Partilhas

Relatórios continuam no servidor, mas usam os mesmos modelos de leitura onde mostram os mesmos números.

Aceite:

- Os testes unitários, de API e de componente existentes continuam passando sem alteração de expectativa.
- Cada comando tem teste unitário próprio com valores monetários exatos e casos de borda (centavos de parcelas, fechamento de fatura, transferência entre moedas).
- Teste de paridade por comando: aplicado a uma cópia do estado sintético, produz as mesmas entidades que o servidor grava.
- Teste de paridade por modelo de leitura: mesma saída que a rota.
- Lint sem violações nas camadas compartilhadas, em `components/` e em `src/app/` ao fim da fase.
- Nenhuma função passada a `store.change` contém algo além da chamada ao comando (verificado na revisão).

### Fase 4 — Cliente web por entidades

- Store em memória, snapshot por rota, aplicação das respostas de escrita, leitura do feed por foco, rede e intervalo, e limpeza de sessão preservada.
- Migrar as telas na mesma ordem da fase 3. Depois, as telas ainda renderizadas no servidor (listas de conciliação, partilhas, relatórios, revisão, organização, notificações, câmbio).
- Remover o mapa de invalidação e as projeções usadas só pelo navegador quando a última tela migrar.

Aceite:

- `tests/components` por tela migrada, com modo privado e D-37.
- `tests/e2e`: lançar uma movimentação e navegar para Contas, Cartões e Visão geral mostra os valores novos **sem skeleton e sem requisição a rota de projeção**.
- Uma mudança feita por outro contexto (API em outra aba) aparece após o foco.
- Logout limpa o store.
- Inspeção visual em celular, tablet e desktop.

### Fase 5 — Eventos em tempo real (SSE)

Implementar [Eventos em tempo real](#eventos-em-tempo-real): `pg_notify` na alocação do cursor, conexão de escuta no bootstrap da web, registro de streams por tenant, rota `GET /api/sync/events` e cliente `EventSource` com o polling como reserva. Atualizar a documentação de configuração, homologação, operação e [worker](worker.md), além da [segurança multi-tenant](seguranca-multitenant.md).

Aceite:

- `tests/integration`: o aviso só é entregue após o commit; transação desfeita não avisa; o payload contém apenas tenant e cursor; uma escrita do worker gera aviso.
- `tests/api`: a rota entra no contrato de `route-contract.test.ts`; sem sessão, `401`; o stream de um tenant não recebe aviso de outro; sessão revogada encerra o stream.
- `tests/unit`: o registro de streams distribui por tenant, a queda da escuta gera ressincronização e o limite por sessão é respeitado.
- `tests/e2e`: uma escrita feita por outro contexto (API) aparece na tela aberta sem foco nem recarga, em poucos segundos; com o stream bloqueado, aparece pelo polling.

### Fase 6 — App Expo local-first

Depende das fases 1 a 4 e de nova autorização para o início do app. Inclui:

- pacotes compartilhados (movendo, não copiando, as camadas da fase 3);
- banco SQLCipher;
- outbox que executa os comandos compartilhados;
- resolução de conflitos;
- autenticação bearer;
- avisos de recursos online;
- atualização da documentação de segurança e criptografia.

Uma regra de negócio que o app precise e que ainda não esteja numa camada compartilhada é extraída para ela antes de ser usada. Nunca é escrita no app.

## Invariantes

- Toda operação exige tenant e autorização; o feed e o snapshot não expõem coleções sem a capacidade de leitura correspondente.
- Nenhum valor financeiro em claro no banco, em logs, no registro de mudanças ou em armazenamento persistente da web. Na rede, apenas sobre TLS e com `no-store`.
- O servidor recalcula e valida tudo. Um valor calculado no cliente nunca é enviado como verdade: escritas enviam fatos (lançamento, pagamento), não saldos.
- Uma resposta externa vazia nunca apaga histórico local. `delete` vem só do registro de mudanças.
- Transferências próprias, parcelas, faturas, pendências e estornos continuam calculados pelas mesmas funções de domínio, comandos e modelos de leitura, no servidor e no cliente ([Código único](#código-único-regra-obrigatória)).
- Idioma, moeda e fuso continuam separados. Os modelos de leitura recebem o fuso e a data por injeção.

## Questões em aberto

Decididas pelo usuário em 12/11/2026: store próprio sobre `useSyncExternalStore` (TanStack DB reavaliado após o 1.0 estável, antes da fase 6), sem atualização otimista na web, retenção de 90 dias no registro de mudanças, e conclusão das pendências da fase 3 antes da fase 4. O histórico da análise segue abaixo.

1. **Biblioteca do store (fase 4):** TanStack DB, que oferece coleções sincronizadas e consultas reativas na web e no React Native, ou um store próprio sobre `useSyncExternalStore`. Recomendação: um spike curto com TanStack DB, verificando a versão estável e a licença na data. Sem maturidade suficiente, usar o store próprio.
   - **Spike de 12/11/2026** (diretório isolado, nada instalado no projeto): `@tanstack/db` 1.0.0-rc.1.5 (publicada em 11/11/2026; série rc desde 29/10/2026, depois de minors quase semanais na 0.x), licença MIT, React ≥ 18, cerca de 76 KB gzip para `createCollection` + consultas reativas. Uma coleção com `sync` customizado (`begin`/`write`/`commit`) recebeu as entidades no formato do feed, com a regra de versão no nosso código: versão antiga atrasada ignorada, mais nova substitui, `delete` remove, e uma junção reativa refletiu tudo. Limites: ainda é release candidate; agregações (`sum`) usam número de ponto flutuante e não servem para dinheiro, então os valores continuam nos modelos de leitura; sem índice, a junção avisa que varre os dados locais.
   - **Recomendação do agente:** store próprio sobre `useSyncExternalStore` nesta refatoração, atrás de uma interface pequena (coleção por id, aplicação por versão, contador por coleção para memorizar seletores, assinatura). Os modelos de leitura já são funções puras sobre listas, então o motor de consultas pouco acrescenta à web. Reavaliar o TanStack DB depois do 1.0 estável, antes da fase 6, onde a persistência local e as mutações otimistas pesam mais.
2. **Atualização otimista na web:** a recomendação é não usar nesta refatoração. O app usa, por causa do offline.
3. **Retenção do registro de mudanças:** a sugestão é 90 dias.

## Riscos

- **Divergência entre cliente e servidor:** mitigada pelo código único (domínio, comandos e modelos de leitura), pelos testes de paridade, pela versão do app nos comandos e pela regra de que o servidor é a autoridade.
- **Tamanho do snapshot de movimentações:** mitigado pela hidratação por janela e por coleção. Se crescer, paginar o snapshot.
- **Contenção do cursor por tenant:** aceitável para uso pessoal. Se aparecer em importações grandes, agrupar as linhas num único incremento por transação, que já é o desenho previsto.
- **Conexão de escuta indisponível ou pooler incompatível:** a escuta falha sem afetar escritas e leituras; o cliente cai no polling. Validar a URL direta ou em modo sessão no Supabase antes da produção.
- **Escritas que escapam do coletor:** cobertas pelo teste da fase 1, que percorre todas as coleções declaradas, e pela revisão dos adaptadores fora do state store.

## Duplicações justificadas

Toda duplicação de regra aprovada pelo usuário entra aqui, com motivo e teste de paridade. Uma duplicação fora desta tabela é um defeito.

| Regra | Cópias | Motivo            | Aprovação | Teste de paridade |
| ----- | ------ | ----------------- | --------- | ----------------- |
| —     | —      | Nenhuma até agora | —         | —                 |

## Andamento

| Fase                          | Estado    | Observações                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — Correções do modelo atual | Concluída | Entregue em `a6d3300`, antes deste plano: visões salvas e anexos mapeados, arquivamento via `useMutation`, teste de cobertura das rotas de escrita (`tests/unit/private-query.test.ts`) e E2E em `tests/e2e/transactions.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 1 — Registro de mudanças      | Concluída | Migração `0020_sync_changes` (tabelas, RLS, grants, cascata; `version` em `report_files`). Coletor em `TenantDatabase.run`, registro no state store, em contas e em arquivos de relatório; mapa lógico em `src/modules/sync/contracts/collections.ts` e físico em `src/adapters/postgres/sync-collections.ts` (tabela fora do mapa é recusada). Tombstone registrado com a versão seguinte sem alterar a linha (ver seção 1; desvio confirmado pelo usuário em 12/11/2026). Retenção de 90 dias entregue depois (migração `0021_sync_retention`); expiração de PDF não gera mudança (o cliente compara `expiresAt`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2 — API de sincronização      | Concluída | Entregues: `GET /api/sync/snapshot` (`REPEATABLE READ`, recusa coleção sem capacidade), `GET /api/sync/changes` (paginação, última mudança por entidade, `reset` para cursor futuro ou fora do registro, coleções sem capacidade omitidas) e `sync` nas respostas de escrita via `privateHttp` (captura das transações confirmadas da requisição). Specs de coleção unificados em `src/adapters/postgres/collection-specs.ts`. A entidade vai no formato armazenado (campos legíveis + valores abertos); conteúdo de relatório (`document`) e Open Finance ficam fora. `id` do cliente, `requestId` universal e `409` com a entidade foram movidos para a fase 3 (decisão do usuário, 12/11/2026) e entregues nela                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 3 — Regras compartilhadas     | Concluída | Os nove módulos da fase (contas e saldos, movimentações, cartões, planejamento, visão geral, investimentos e patrimônio, importações, conciliação, partilhas) têm comandos em `commands/` e modelos de leitura em `read-models/`; os casos de uso só autorizam, validam e chamam o comando. Relatórios, notificações, anexos, tokens de API e revisão também têm comandos, e nenhuma função passada a `store.change` contém regra. Ids gerados pelo cliente aceitos por `X-Entity-Ids` (`src/adapters/postgres/client-ids.ts`). Contratos em `contracts/` (inclui importações e conciliação), capacidades e falhas em `access/contracts`, `409` com a entidade atual, conversor `EntryRecord`, regras compartilhadas entre comando e formulário (`chargeAmountProblem`, `differenceResult`). Lint do Código único sem pendências: nenhum componente ou página importa `Money`/`qty`/`decimal.js`. Paridade em `tests/integration` com um comando e um modelo de leitura por módulo (contas, saldos, movimentações, cartões, planejamento, investimentos). Paridade: `tests/integration` aplica, num cenário com escritas de todos os módulos, cada comando a uma cópia do estado com os mesmos ids e compara com o que o servidor gravou (verificador genérico sobre `change`, `changeLedger` e `changeWithLedger`); e reconstrói das coleções sincronizadas, com os conversores do domínio (`entryFromRecord`, `toBalanceReference`, `openSharing`, `investmentsFromStored`), exatamente o estado que cada modelo de leitura recebe no servidor. As falhas E2E anteriores ao plano (commit `21133c4`) foram resolvidas na fase 4: `cards.test.ts` ("3 items"), `overview.test.ts` (filtro de contas), `private-detail-pages.test.ts`, `investment-forms.test.ts` e `market-data.test.ts` (estes dois por telas de cliente sem `"use client"`)                                                                                                                          |
| 4 — Cliente web por entidades | Concluída | Store em memória por aba (`EntityStore`), snapshot por tela só das coleções que faltam, feed por foco, rede e intervalo de 30 s, e limpeza em logout, sessão expirada e troca de tenant. Todas as telas privadas calculam a partir das entidades sincronizadas com seletores (`src/lib/entity-selectors.ts`) sobre os modelos de leitura compartilhados, inclusive as que eram renderizadas no servidor: conciliação, partilhas, revisão, organização, notificações e câmbio. Relatórios continuam no servidor, porque o conteúdo (`document`) não é sincronizado; o detalhe usa o modelo de leitura compartilhado por rota própria. Escritas: `confirmWrite` aplica o `sync` da resposta ou lê o feed; o mapa de invalidação (`privateMutationResources`, `invalidatePrivateMutation`), os hooks de projeção e as rotas de projeção usadas só pelo navegador foram removidos, com as expectativas dessas rotas levadas a testes unitários dos modelos de leitura; `tests/unit/private-writes.test.ts` exige que toda escrita privada passe por `privateHttp`. Correções: hidratação a partir do estado vazio do servidor, botão do menu lateral desabilitado até hidratar e confirmação do saldo inicial anunciada uma vez no diálogo. `administration.test.ts` passou a esperar Open Finance "Operacional", como o painel mostra desde a integração sandbox (`40dc85b`; aprovado pelo usuário em 18/11/2026). Verificado: testes de componente por tela (modo privado e D-37), E2E de movimentação sem skeleton nem rota de projeção, mudança de outro contexto após o foco, suíte E2E completa e inspeção visual em celular, tablet e desktop, claro e escuro (18/11/2026). Pendência anterior ao plano resolvida em 27/11/2026: os blocos de skeleton existem uma única vez em `page-skeleton`, usável no servidor e no navegador, e `app-conventions.test.ts` segue o import do skeleton de módulo usado pelo `loading.tsx` de contas, importações e movimentações |
| 5 — Eventos em tempo real     | Pendente  | SSE + LISTEN/NOTIFY (D-56)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 6 — App Expo                  | Futuro    | Exige autorização                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
