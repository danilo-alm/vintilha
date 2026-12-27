# Sincronização por entidades e código único

Como uma escrita chega à tela sem recarregar módulos, e onde cada regra de negócio pode morar (D-54, D-55, D-56). Abra antes de mexer em cálculo, comando, modelo de leitura, store da web ou `/api/sync`.

## Andamento

| Fase | Estado |
| --- | --- |
| 0 a 4 — registro de mudanças, API de sincronização, regras compartilhadas, web por entidades | Implementadas |
| 5 — [avisos por SSE](#eventos-em-tempo-real) | Pendente |
| 6 — [app Expo local-first](#app-expo) | Em andamento: leitura sem rede pronta; escrita sem rede pendente |

Ao concluir uma etapa, atualize esta tabela na mesma alteração.

## Código único (regra obrigatória)

Cada regra de negócio existe **em um único lugar**, importado por servidor, worker, web e, no futuro, app. Copiar dados não é duplicação: o servidor é o original e a web guarda uma cópia controlada por `version`. Duplicação é ter duas implementações da mesma regra.

| Camada | Diretório | Conteúdo | Quem usa |
| --- | --- | --- | --- |
| Domínio | `src/modules/<módulo>/domain/` | Tipos e cálculo (`Money`, `buildInvoice`, `budgetMonth`) | Todos |
| Contratos | `src/modules/<módulo>/contracts/` | Esquemas `zod`, tipos de visão e comando, códigos de falha | Todos |
| Comandos | `src/modules/<módulo>/commands/` | O que uma ação muda no estado | Servidor e futuro app |
| Modelos de leitura | `src/modules/<módulo>/read-models/` | A visão de cada tela a partir do estado | Todos |

Ficam só no servidor: autorização, tenant, cifra, persistência, idempotência gravada, registro de mudanças, conectores, PDFs, worker e administração.

1. **Código compartilhado é puro:** sem I/O, `async`, `Date.now()`, `new Date()`, `Math.random()` ou `crypto.randomUUID()`. Data, instante e IDs chegam por parâmetro. Não importa Next, React, Node, adaptador nem SDK.
2. **Procure a regra existente** nas quatro camadas e estenda-a. Não copie trechos para adaptar.
3. **Componentes não calculam valores financeiros.** Soma, restante, total, percentual e progresso vêm do modelo de leitura; o componente formata. Exceção: escala gráfica a partir de números já calculados.
4. **Caso de uso é casca:** autoriza, valida com o esquema de `contracts/` e chama o comando dentro de `store.change`. A função passada a `store.change` contém só essa chamada.
5. **Telas e rotas chamam o modelo de leitura**, sem montar a visão por conta própria.

`npm run typecheck` também compila as camadas compartilhadas e `presentation/` sem os tipos do navegador e do Node (`tools/shared-code`). Os únicos globais aceitos além da linguagem são `structuredClone` e `URLSearchParams`: o app precisa tê-los, nativos ou por polyfill.

O lint (`eslint.config.mjs`) impede importações proibidas nas camadas compartilhadas e `decimal.js` em componentes e páginas. Os testes de paridade em `tests/integration` comparam comando e servidor, e modelo de leitura e estado sincronizado. O item 4 depende de revisão.

### Quando a duplicação parecer inevitável

Pare e explique ao dono o motivo, as alternativas e o custo. Só siga com a aprovação dele, registrando a cópia abaixo com o teste de paridade que falha se as duas divergirem.

### Duplicações justificadas

Uma duplicação fora desta tabela é defeito.

| Regra | Cópias | Motivo | Teste de paridade |
| --- | --- | --- | --- |
| — | — | Nenhuma | — |

## Comandos e modelos de leitura

```ts
type CommandContext = {
  today: string; // dia de negócio em America/Sao_Paulo
  now: string; // instante ISO, só para carimbos
  newId: () => string; // IDs fornecidos pelo chamador
};
type Command<State, Input, Result> = (
  draft: State, // cópia mutável das coleções envolvidas
  input: Input, // já validado por contracts/
  context: CommandContext,
) => Result;
```

- Comando que envolve vários módulos recebe todas as coleções em um rascunho. A orquestração não fica na casca: pagar fatura (`cards/commands/pay-invoice.ts`), pagar ocorrência (`planning/commands/pay-occurrence.ts`), importar fatura (`importCardStatement`) e liquidar acerto (`sharing/commands/sharing.ts`).
- Quando ele grava em um módulo e nos lançamentos, o servidor usa `changeWithLedger`: uma transação só, com o lock do módulo antes do lock dos lançamentos. Falha em qualquer parte desfaz tudo.
- Lançamento criado por outro módulo passa por `movementOf` (`transactions/commands/movement.ts`), que aplica o mesmo esquema e a mesma conferência de conta e moeda de um lançamento digitado.
- Em falha, o comando lança o código compartilhado e nada é gravado. O servidor traduz para HTTP.
- No servidor, um comando de lançamentos pode declarar em `transactions/commands/needs.ts` o que lê. O adaptador abre só isso, e ler algo não declarado lança `UndeclaredRead` e desfaz a transação: nunca há lista parcial calada. Quem muda o que um comando lê muda a declaração. Sem declaração, o comando recebe o módulo inteiro. Detalhes em [módulos persistentes](modulos-persistentes.md#carga-parcial-na-escrita).
- A web não executa comandos: confirma no servidor e aplica a resposta.
- Modelo de leitura é função pura de estado, parâmetros, data e câmbio. Devolve `null` para valor ausente; D-37 é só apresentação.

## Registro de mudanças no servidor

- `vintilha.sync_changes` guarda coleção, ID, versão, operação e instante, sem valor financeiro. `vintilha.sync_cursors` guarda o contador por tenant.
- `TenantDatabase.run` cria um coletor por transação. `PostgresStateStore` registra cada linha gravada; adaptador fora dele (contas, arquivos de relatório) registra explicitamente. O worker usa o mesmo caminho.
- O cursor é alocado uma vez, no fim da transação, depois dos locks de módulo. Isso evita deadlock e garante que um leitor não veja um `seq` maior antes de um menor não confirmado.
- Remoção entra como `delete` com a versão seguinte. A linha mantém a sua `version`, porque o envelope a usa no AAD. Restaurar grava `upsert` duas versões à frente, para vencer a remoção já aplicada no navegador.
- Coleções lógicas ficam em `src/modules/sync/contracts/collections.ts`; as físicas, em `src/adapters/postgres/sync-collections.ts`. Tabela fora do mapa é recusada.
- O worker apaga mudanças mais antigas que `SYNC_CHANGE_RETENTION_DAYS` (90 dias). Cursor fora da retenção recebe `reset` e volta ao snapshot.

## Protocolo

| Rota | Função |
| --- | --- |
| `GET /api/sync/snapshot?collections=a,b` | Cursor e coleções lidos na mesma transação `REPEATABLE READ` |
| `GET /api/sync/changes?since=<cursor>&limit=<n>` | Mudanças paginadas, com a entidade atual em cada `upsert`, ou `{ reset: true }` |
| Escrita por `privateHttp` | Acrescenta `sync: { cursor, changes }` à resposta |
| Cabeçalho `X-Entity-Ids` na escrita | UUIDs gerados pelo cliente, usados em ordem por `newId()`. Malformado ou repetido dá `400`; já existente dá `409` com o item em `current`. As telas que criam por fluxo mandam sempre, para o reenvio não duplicar. O escopo é um só no processo (`globalThis`), porque os serviços são compartilhados entre rotas |

- Uma entidade só é aplicada se a `version` for maior que a local, o que torna a aplicação idempotente.
- `409` devolve a entidade atual.
- `ledger.entries.history` sai sempre como lista vazia. As revisões de um lançamento pertencem ao servidor: continuam no banco, na consulta do próprio lançamento e na exportação integral. O campo existe na cópia porque os comandos acrescentam a ele; o que um comando local acrescentar é descartado quando chega a resposta do servidor.
- Tokens de API e MCP não acessam `/api/sync`. As regras de acesso e de limpeza estão em [segurança](seguranca-multitenant.md#dados-no-navegador).
- Fora da sincronização: conteúdo de relatório, PDFs, binários de anexo, dados de mercado, Open Finance, IA, administração e exportação integral.

## Cliente web

- `EntityStore` (`src/lib/entity-store.ts`) guarda as entidades na memória da aba. A tela declara as coleções com `useSyncedState` (`src/lib/synced-state.ts`), que busca só as que faltam.
- O `EntityStore` lê o servidor pela função recebida no construtor (`SyncReader`). O padrão usa a mesma origem e o cookie da sessão; um app passa a sua.
- O que cada tela mostra é calculado por `src/modules/sync/read-models/screens.ts`, sobre os modelos de leitura, sem React: o dia e o instante chegam por parâmetro. `src/lib/entity-selectors.ts` tem só os hooks, que declaram as coleções e guardam o resultado até algo mudar. O skeleton aparece só enquanto falta coleção.
- Depois de escrever, `confirmWrite` (`src/lib/confirmed-write.ts`) aplica o `sync` da resposta ou lê o feed. Não há atualização otimista.
- O feed é lido ao focar a janela, ao voltar a rede e a cada 30 s com a aba visível.
- O detalhe de relatório continua com rota própria, porque o conteúdo não é sincronizado.
- `tests/unit/private-writes.test.ts` exige que toda escrita privada passe por `privateHttp`.

## Eventos em tempo real

**Não implementado (fase 5, D-56).** Desenho aprovado: SSE alimentado por PostgreSQL `LISTEN/NOTIFY`, dentro do container `web`, sem Redis, serviço externo ou WebSocket.

- A transação de escrita chama `pg_notify('vintilha_sync', '<tenant_id>:<cursor>')` ao alocar o cursor. O aviso sai só depois do commit e não leva coleção, nome nem valor.
- Cada processo web mantém uma conexão dedicada com `LISTEN`, com a role restrita e variável própria. Ela não passa por pooler em modo transação. Ao cair, reconecta com espera crescente e pede ressincronização a todos os streams.
- `GET /api/sync/events` autentica pela sessão, envia só `{ cursor }` ao tenant certo, com batimento de cerca de 25 s, `no-store` e `X-Accel-Buffering: no`. Revalida a sessão e encerra o stream se ela cair. Há limite de conexões por sessão.
- O cliente usa `EventSource` e lê `changes` a cada reconexão. Sem stream, vale o intervalo de 30 s.
- O proxy precisa de HTTP/2, sem buffering e com timeout acima do batimento.

Aceite: aviso só após commit, também para escrita do worker; nenhum aviso cruza tenants; sem sessão, `401`; sessão revogada encerra o stream; mudança de outro contexto aparece na tela aberta sem foco nem recarga; com o stream bloqueado, aparece pelo intervalo. Atualize configuração, homologação, operação, worker e segurança.

## App Expo

**Fase 6 (D-55, D-87).** O app mora em `mobile/`; como é montado e o que tem está em [aplicativo para celular](app-mobile.md). O que vale para as regras compartilhadas:

- O app importa as quatro camadas compartilhadas direto de `src/`, sem cópia e sem regra própria. Regra que faltar é extraída antes de ser usada.
- O motor do app (Hermes) não tem tudo o que o navegador tem: não formata `BigInt` e não traz `Intl.PluralRules`, `ListFormat`, `DisplayNames`, `RelativeTimeFormat`, `formatRange` nem `toSorted`. O que o código compartilhado usa está completado em `mobile/src/polyfills.ts`; recurso novo pede conferência lá.
- Banco local SQLCipher, com chave no Keychain/Keystore, as mesmas coleções e o mesmo protocolo. Sair da conta apaga banco e chave.
- Autenticação: a sessão do Better Auth, com o cookie guardado e enviado pelo app.
- Só online: Open Finance, mercado, PDFs, conteúdo de relatório e binários.

**Pendente:** escritas sem rede. Entram em fila cifrada com `requestId`, `version` esperada, versão do app e IDs gerados no aparelho. O app roda o mesmo comando, marca como pendente e reaplica os pendentes sobre a resposta do servidor. Em conflito, a pessoa escolhe entre as duas versões. Regra incompatível faz o servidor pedir atualização do app.

## Invariantes

- O servidor é a autoridade: revalida e recalcula tudo. O cliente envia fatos, nunca saldos.
- Feed e snapshot só expõem coleção com a capacidade de leitura correspondente.
- Nenhum valor financeiro em claro no banco, em logs, no registro de mudanças ou em armazenamento persistente da web.
- Resposta externa vazia nunca apaga histórico. `delete` vem só do registro de mudanças.
- Saldo precisa de todo o histórico da conta: não mostre cálculo parcial.
