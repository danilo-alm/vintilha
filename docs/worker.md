# Worker: execução e operação

Implementação de **05/11/2026**, autorizada pelo usuário a partir do [plano](plano-worker.md). O worker é uma segunda entrada Node.js do monólito modular, com os mesmos casos de uso financeiros da web e pg-boss **12.38.0**. Opera na instalação de desenvolvimento/homologação sintética, sem contas, extratos ou valores pessoais reais. Isso não abrange dados públicos de mercado: a sincronização autorizada consulta somente metadados de tickers, não cotações.

Atualização em **06/11/2026**: o Compose de homologação seleciona o target otimizado do worker e injeta `VINTILHA_HOMOLOGATION=true` com `VINTILHA_SYNTHETIC_DATABASE=true`, permitindo que o worker processe dados da instalação sintética com a KEK local. As flags são uma confirmação operacional, não uma classificação automática dos dados. O Compose normal de produção não recebe essa exceção.

## Responsabilidades implementadas

| Tarefa                  | Efeito                                                                                                                                                                               | Documento/resultado                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `reports.refresh`       | Executa agendas ativas sem visita à página. Processa uma ocorrência atrasada por agenda a cada rodada; avança `nextRun` junto da gravação, sob o lock do repositório.                | Versão persistida de resumo, categorias, fluxo de caixa, bases de cartões, orçamento ou patrimônio, conforme a agenda. |
| `notifications.refresh` | Recalcula alertas de vencimentos, orçamento, projeção negativa e pendências. A central e o contador consultam apenas o persistido; leitura, silêncio e preferências são preservados. | Notificações internas; não envia e-mail/push.                                                                          |
| `reports.pdf`           | Renderiza uma versão salva no Chromium, cifra e publica o arquivo no storage privado.                                                                                                | PDF por versão, idioma e versão do template; nunca recalcula os números no download.                                   |
| Catálogo de tickers (`dispatch`) | Em cada rodada de despacho, tenta assumir um lease; só consulta a brapi se o snapshot diário estiver vencido.                                                                                        | Snapshot completo de tickers ativos em BRL e sua classe, compartilhado e sem tenant.                                    |

CSV, importação e exportação integral mantêm os fluxos existentes. Recorrências continuam previsões até a confirmação de pagamento. O worker não executa backup privilegiado, migrações, provisionamento ou tarefas arbitrárias recebidas por HTTP.

Desde 05/11/2026, o worker também executa `email.send`, para mensagens do [e-mail transacional](email-transacional.md). É o único processo com a chave do provedor. Nenhum fluxo do produto pede e-mail, e `notifications.refresh` continua sem enviar nada.

Desde 06/11/2026, o worker também mantém o catálogo de tickers da bolsa. A tarefa usa a rota pública da brapi, sem token, e grava apenas símbolo, nome, classe, condição ativa e timestamps no schema compartilhado `vintilha_market`. A atualização acontece no máximo a cada 24 horas, com lease entre instâncias, nova tentativa após uma hora quando o provedor falha e substituição atômica apenas após receber um snapshot completo. Ela não consulta nem atualiza preços. A web busca sugestões no PostgreSQL e não faz uma requisição externa por termo digitado.

## Fluxo e autorização

`financialServices` compõe os mesmos serviços para web e worker, sem globals da requisição Next. A web continua com Better Auth. Cada execução do worker cria `WorkerAccess` limitado a um proprietário, um tenant e as capacidades exigidas pelo tipo de tarefa; não há cookie persistido, login artificial, token administrativo nem autorização financeira global.

O schema operacional `vintilha_jobs` expõe duas funções estreitas, `targets` e `authorize`, somente ao worker. Elas consultam o vínculo de tenant já presente na identidade e retornam IDs/elegibilidade, sem expor sessões, senhas, tokens, MFA ou conteúdo financeiro. Apenas participante desbloqueado e sem troca obrigatória de senha é elegível. Logout/expiração da sessão não suspendem uma agenda; bloqueio ou senha temporária suspendem a execução até a regularização.

Cada transação financeira revalida o contexto e obtém um lock compartilhado na conta de acesso antes de verificar titularidade e aplicar `SET LOCAL` de RLS. Alterações administrativas e exclusão tomam o lock da conta antes da remoção do tenant. Assim, uma gravação termina antes da revogação ou é recusada por ela. RLS, roles sem ownership/BYPASSRLS e proibição de credenciais operacionais continuam valendo.

## Persistência e classificação física

A migration [0014_worker](../migrations/0014_worker.sql) acrescenta:

| Estrutura                     | Metadados legíveis                                                                                                                                  | Conteúdo financeiro                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `vintilha.report_files`       | Tenant/IDs de arquivo e relatório, locale, versão de template, estado, tentativas, identificador de tentativa, objeto vencedor, lease e timestamps. | Nenhum. RLS forçada e FK de tenant `ON DELETE CASCADE`; runtime sem DELETE/TRUNCATE.                                     |
| `vintilha_jobs.instances`     | ID de instância, heartbeat, último despacho e código fechado de falha.                                                                              | Nenhum; acesso web apenas de leitura operacional.                                                                        |
| `vintilha_jobs.erased_spaces` | ID opaco do espaço removido, data de exclusão e última limpeza.                                                                                     | Nenhum. Lápide operacional que sobrevive ao tenant, sem vínculo financeiro, para repetir a limpeza de uploads atrasados. |
| `vintilha_queue`              | Estruturas próprias do pg-boss; payload com versão de contrato, tenant/proprietário e, no PDF, ID de arquivo.                                       | Nenhum valor, documento, cookie ou credencial. Erros e outputs são sanitizados.                                          |

Não se instalam políticas RLS genéricas no schema de terceiros. Metadados novos seguem D-36; a exposição acima é explícita, somente com dados sintéticos. Não muda o aceite físico/operacional exigido antes de dados reais.

As agendas persistidas e `report_files` são as fontes recuperáveis de trabalho. A solicitação de PDF é inserida atomicamente no banco, sob RLS, e funciona como outbox: o despachante a redescobre caso o processo caia antes do envio ao pg-boss. Não há escrita dupla banco/fila na requisição HTTP nem necessidade de a web acessar diretamente a fila.

Migração/instalação das filas usa `DATABASE_MIGRATIONS_URL` por processo operacional. O runtime usa `migrate: false`, sem criação de filas/partições nem reindexação automática; as três filas são preparadas antecipadamente. Instalação repetida preserva jobs e dados. A role worker tem DML nos jobs e permissões limitadas de supervisão: `DELETE` em `vintilha_queue.job_dependency` para remover referências órfãs; `DELETE` e somente `UPDATE(id)` em `vintilha_queue.instance`, usados pela limpeza com `FOR UPDATE`; e somente `UPDATE(flow_on, monitor_backoff_on)` em `vintilha_queue.version` para cadência do resolver e recuo do monitor. Não recebe DDL, ownership ou acesso às tabelas de identidade. O bootstrap do worker não importa o instalador.

## PDF e arquivos

1. A interface solicita o PDF por `POST /api/reports/versions/[id]/pdf`, com `{ "locale": "pt-BR" }` ou `en`. Resposta `202` para processamento e `200` quando já pronto.
2. Consulta `GET .../pdf/status?locale=...`; o estado é `missing`, `pending`, `processing`, `ready` ou `failed`. Toda consulta autoriza o relatório no tenant.
3. O worker assume uma tentativa com lease, abre a versão salva, formata com catálogos reais e renderiza HTML escapado. JavaScript, rede externa, service workers e downloads ficam desativados; conteúdo não fornece HTML, caminho ou URL ao renderer.
4. O arquivo recebe envelope AES-256-GCM formato 2, vinculado ao tenant, ID do artefato, finalidade `report-pdf-v1` e versão. DEKs usam a finalidade independente **`report-files`**, separada de `values`, com o mesmo KeyProvider/envelope já implementado. A classe de chaves de arquivo aceita no máximo 10 MiB; limites de valores financeiros permanecem em 1 MiB.
5. O upload cifrado e a publicação do estado pronto ocorrem com revalidação de autorização e tentativa. Uma tentativa vencida não publica. Cada upload usa uma key própria por tentativa, e o objeto vencedor é gravado atomicamente com `ready`. Em erro de commit/ACK, o worker reconcilia sob o lock da linha antes de remover um objeto; se não consegue determinar o resultado, retém o ciphertext para recuperação segura.
6. `GET .../pdf?locale=...` entrega somente o arquivo pronto, após autorização e decifragem, com `private, no-store` e cabeçalhos de download. Um GET não solicita geração e retorna conflito enquanto não estiver pronto.

O bucket recebe somente o envelope, sob `tenants/<id>/reports/<arquivo>/<tentativa>`, com tipo `application/octet-stream`. A exclusão da conta remove referências/chaves por cascata e usa a limpeza de prefixos existente. O worker repete a limpeza de prefixos apagados por sete dias para alcançar uploads que chegaram depois de uma queda do processo. As lápides são percorridas em lotes com alternância pela última limpeza; só são descartadas após uma limpeza bem-sucedida e o prazo.

Não há expiração automática dos PDFs publicados: permanecem ligados à versão e são apagados com o tenant. Retenção comercial/produção e formatos alternativos continuam pendentes. O renderer simples anterior permanece apenas como implementação legada coberta por testes, sem composição no runtime.

## Parâmetros e recuperação

- Descoberta: padrão **60 segundos**, `WORKER_DISPATCH_INTERVAL_MS` entre 1.000 e 60.000 ms. Cada rodada percorre até 100 tenants, com cursor, e até dez PDFs por tenant. Datas de negócio usam `America/Sao_Paulo`; instantes operacionais usam UTC. Idioma não altera calendário ou moeda.
- Concorrência: um consumidor por tipo por instância; até um Chromium por instância. Fila usa pool de três conexões, serviços financeiros três e verificação operacional duas. A web mantém pools de cinco/três. Dimensionar a soma antes de escalar e validar a conexão externa/pooler; não há `LISTEN/NOTIFY` neste ciclo.
- Fila: até duas novas tentativas, atraso inicial de dez segundos e backoff; expiração de execução em 90 segundos e heartbeat de tarefa em 30. Jobs aguardam até um dia e históricos terminados ficam até sete dias, conforme manutenção pg-boss.
- PDF: até três tentativas de geração persistidas, lease de dois minutos. Falha definitiva fica visível e a ação de tentar novamente reaproveita o mesmo artefato. Não gera nova versão financeira. Renderer limita 10 mil linhas/HTML de 5 MiB, inicialização em 15 segundos e renderização em 30 segundos; storage usa timeout que rejeita a requisição e AbortSignal com prazo total de 30 segundos por chamada, inclusive novas tentativas do SDK.
- Reinício: agendas mantêm `nextRun`, notificações mantêm chave/assinatura e PDFs mantêm identidade e tentativa. Um commit anterior ao ACK não duplica seu efeito. Um PDF interrompido é retomado após a lease; tentativa antiga não confirma o resultado de outra.
- Desligamento: para despacho/aquisição, drena os consumidores até 45 segundos e fecha pools, clientes e caches de chaves. O CLI encerra em até 55 segundos; Compose concede 60. A queda abrupta é recuperada por leases/pg-boss e redescoberta.

Os parâmetros são operacionais deste incremento, não SLA de produção. Geração atrasada usa os registros disponíveis quando executada e informa a data real de geração; não simula um snapshot passado.

## Desenvolvimento, imagem e diagnóstico

`npm run dev:up` passa a subir **PostgreSQL + RustFS + web + worker** após bootstrap/migrações/chaves/bucket. O bundle antigo é atualizado com `worker.env` usando a senha worker já gerada, sem trocar chaves/DSNs ou apagar volumes. Esse arquivo não recebe `AUTH_SECRET`, chave de índice de identidade, URL administrativa ou de migração. O volume `worker_keys` contém somente `kek.bin`; a chave de índice permanece no volume da web. O preparador valida o material existente e não o substitui. `dev:watch` sincroniza/reinicia o worker e preserva uma única web local.

Comandos úteis:

```sh
npm run dev:up
npm run dev:status
npm run dev:check
npm run worker:build
```

`worker:dev`/`worker:start` são entradas para ambiente explicitamente configurado e restrito, não substitutos do bootstrap. `worker:check` verifica a própria instância sem imprimir configuração; a imagem usa o checker compilado. `WORKER_HEALTH_FILE` aponta para um marcador local de ID opaco em tmpfs, publicado atomicamente na inicialização; processos nativos devem configurar um caminho próprio por instância. O probe administrativo consulta heartbeat recente, último despacho e ausência de tarefas excessivamente atrasadas/falhas recentes. Banco acessível com worker ausente não é saúde. O checklist de prontidão continua pendente de aceite operacional em produção.

Targets Docker `worker-development` e `worker` incluem Chromium/fontes; a imagem web não inclui os binários do navegador. O worker executa sem root e com sandbox Chromium habilitado, tmpfs para temporários, memória compartilhada limitada e [perfil seccomp](../docker/chromium-seccomp.json) derivado do Moby `seccomp/v0.3.0`, com namespaces recomendados pelo Playwright e `chroot` usado pelo sandbox após remover todas as capabilities. A [procedência e adaptação](../docker/NOTICE.md) ficam versionadas; não há fallback silencioso para desativar sandbox.

O CI constrói web/worker em PR e publica imagens separadas (`<repository>` e `<repository>-worker`) com a mesma referência de commit em pushes aprovados. Não faz deploy. O Compose de produção continua independente e prepara o worker em perfil explícito `private-worker`, com serviços externos. Sem as flags exclusivas de homologação, o runtime recusa `NODE_ENV=production`; homologação não libera uso privado real, KMS/IAM nem recuperação de produção.

## Verificação

Testes incluem autorização emitida/revogada, capacidades por tipo, RLS, privilégios reais, concorrência de agenda, pausa durante cálculo, commit versus bloqueio, deduplicação/lease/tentativa antiga de PDF, chaves separadas, RustFS privado com conteúdo cifrado, Chromium real, reinício e notificações sem abertura da central. APIs/componente cobrem solicitação, consulta, download, idioma, pendência, erro e retry. E2E executa worker separado no mesmo ambiente descartável, com dados criados pela API, cobrindo celular/tablet/desktop e pt-BR/en.

`test:integration` e `test:e2e` agora preparam PostgreSQL **e RustFS** descartáveis, sem usar o banco/storage do operador. O CI de integração instala Chromium para os testes do adaptador; o CI continua sem testes E2E de navegador. O PDF sintético de inspeção fica em `test-results/worker-report.pdf`, fora do Git.

## Fontes

Consultadas em **05/11/2026**: [pg-boss/requisitos](https://github.com/timgit/pg-boss), [construtor](https://pgboss.io/api/constructor), [operações](https://pgboss.io/api/ops), [workers](https://pgboss.io/api/workers) e [transações](https://pgboss.io/api/adapters), confrontados com os arquivos da release instalada; [Playwright Docker](https://playwright.dev/docs/docker) e [perfil seccomp Moby v0.3.0](https://github.com/moby/profiles/blob/seccomp/v0.3.0/seccomp/default.json). A imagem Node 22.22.3 e PostgreSQL local 18 atendem aos requisitos da release escolhida; compatibilidade com infraestrutura externa ainda exige validação operacional.

## Resultado da validação — 05/11/2026

Revisão independente solicitada pelo usuário após a implementação, sem bloqueios pendentes ao término. Quatro defeitos encontrados nessa revisão foram corrigidos com regressão: limpeza de tentativa antiga, confirmação perdida após commit do PDF, healthcheck mascarado por outra réplica e timeout S3 que apenas emitia aviso.

| Verificação                                | Resultado                                                                                                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unidade/API/componentes e cobertura        | 2.187 testes em 50 arquivos passaram; limiares mantidos.                                                                                                   |
| Integração PostgreSQL/RustFS/Chromium      | 60 testes passaram, incluindo commit com confirmação perdida, duas réplicas e servidor S3 que não responde.                                                |
| E2E integral                               | 19 arquivos, 415 testes: 414 passaram e uma expectativa antiga falhou porque o harness agora fornece storage real.                                         |
| Repetição E2E após correção da expectativa | Arquivos completos de administração e worker: 161/161 passaram com ambiente novo; os outros 254 cenários já tinham passado na rodada integral.             |
| Verificações estáticas                     | Typecheck, lint, format:check, check:messages (2.869 chaves) e diff sem whitespace inválido passaram.                                                      |
| Distribuição                               | Builds Docker web/worker e sintaxe dos dois Compose; Chromium no container com UID 1000, sandbox ativo, rede desativada e todas as capabilities removidas. |
| Bootstrap de chaves                        | Repetido no container: worker recebe só `kek.bin`, UID 1000/modo 0600; material preservado.                                                                |
| Inspeção visual                            | Capturas 360/768/1440 px, claro/escuro, pt-BR/en, nome longo e valor extremo; PDF sintético A4 de 11 páginas, com texto acentuado e tabela continuada.     |

As correções preservam todas as verificações anteriores; a expectativa de storage foi atualizada para `Operacional` e ganhou uma verificação adicional de ausência de endpoint/chaves no HTML. Não houve redução de cobertura, `skip` no código, implantação externa ou liberação de produção privada.
