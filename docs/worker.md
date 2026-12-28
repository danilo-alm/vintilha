# Worker: execução e operação

O worker é uma entrada Node.js do monólito, com os mesmos casos de uso financeiros da web e pg-boss. Roda em desenvolvimento, homologação e [produção](operacao.md).

## Tarefas

| Tarefa | Efeito | Documento/resultado |
| --- | --- | --- |
| `reports.refresh` | Executa agendas ativas sem visita à página. Processa uma ocorrência atrasada por agenda a cada rodada; avança `nextRun` junto da gravação, sob o lock do repositório. | Versão persistida de resumo, categorias, fluxo de caixa, bases de cartões, orçamento ou patrimônio, conforme a agenda. |
| `notifications.refresh` | Recalcula alertas de vencimentos, orçamento, projeção negativa e pendências. A central e o contador consultam apenas o persistido; leitura, silêncio e preferências são preservados. Só recalcula se algo mudou ([avisos sem mudança](#avisos-sem-mudança)). | Notificações internas; não envia e-mail/push. |
| `reports.pdf` | Renderiza uma versão salva no Chromium, cifra e publica o arquivo no storage privado. | PDF por versão, idioma e versão do template; nunca recalcula os números no download. |
| `finance.sync` | Consulta no Pluggy, com as chaves da pessoa, os vínculos confirmados e aplica a importação. | Ver [Open Finance](open-finance.md). |
| `email.send` | Entrega mensagens do outbox. Nenhum fluxo pede e-mail hoje. | Ver [e-mail](email-transacional.md). |
| Catálogo de tickers (`dispatch`) | Em cada rodada de despacho, tenta assumir um lease; só consulta a brapi se o snapshot diário estiver vencido. | Snapshot completo de tickers ativos em BRL e sua classe, compartilhado e sem tenant. |

CSV, importação e exportação integral mantêm os fluxos existentes. Recorrências continuam previsões até a confirmação de pagamento. O worker não executa backup privilegiado, migrações, provisionamento ou tarefas arbitrárias recebidas por HTTP.

O worker é o único processo com a chave do provedor de e-mail. O catálogo de tickers não consulta preços e só substitui o anterior depois de receber um snapshot completo ([dados de mercado](dados-de-mercado.md)).

## Avisos sem mudança

`RefreshMarks` guarda por pessoa, só na memória do processo, o cursor do [registro de mudanças](sincronizacao-por-entidades.md) e o dia de Brasília do último cálculo.

- Cursor e dia iguais: a tarefa termina sem ler nem decifrar finanças. A elegibilidade da pessoa é verificada mesmo assim.
- Recalcula quando o cursor anda, o dia vira, passa 1 hora ou o processo reinicia. Falha não marca.
- O cursor é lido antes do cálculo: mudança feita durante ele pede outra rodada. O que o próprio cálculo gravou não pede.
- Cada execução lê cada área uma vez (`readOnce`), e agenda, orçamento, projeção e revisão usam a mesma leitura.

O prazo de 1 hora é provisório.

## Fluxo e autorização

`financialServices` compõe os mesmos serviços para web e worker, sem globals da requisição Next. A web continua com Better Auth. Cada execução do worker cria `WorkerAccess` limitado a um proprietário, um tenant e as capacidades exigidas pelo tipo de tarefa; não há cookie persistido, login artificial, token administrativo nem autorização financeira global.

O schema operacional `vintilha_jobs` expõe duas funções estreitas, `targets` e `authorize`, somente ao worker. Elas consultam o vínculo de tenant já presente na identidade e retornam IDs/elegibilidade, sem expor sessões, senhas, tokens, MFA ou conteúdo financeiro. Apenas participante desbloqueado e sem troca obrigatória de senha é elegível. Logout/expiração da sessão não suspendem uma agenda; bloqueio ou senha temporária suspendem a execução até a regularização.

Cada transação financeira revalida o contexto e obtém um lock compartilhado na conta de acesso antes de verificar titularidade e aplicar `SET LOCAL` de RLS. Alterações administrativas e exclusão tomam o lock da conta antes da remoção do tenant. Assim, uma gravação termina antes da revogação ou é recusada por ela. RLS, roles sem ownership/BYPASSRLS e proibição de credenciais operacionais continuam valendo.

## Persistência

A migration [0014_worker](../migrations/0014_worker.sql) acrescenta:

| Estrutura | Metadados legíveis | Conteúdo financeiro |
| --- | --- | --- |
| `vintilha.report_files` | Tenant/IDs de arquivo e relatório, locale, versão de template, versão da linha (ordena o [registro de mudanças](sincronizacao-por-entidades.md)), estado, tentativas, identificador de tentativa, objeto vencedor, lease e timestamps, incluindo a expiração do PDF. | Nenhum. RLS forçada e FK de tenant `ON DELETE CASCADE`; runtime sem DELETE/TRUNCATE. |
| `vintilha_jobs.instances` | ID de instância, heartbeat, último despacho e código fechado de falha. | Nenhum; acesso web apenas de leitura operacional. |
| `vintilha_jobs.erased_spaces` | ID opaco do espaço removido, data de exclusão e última limpeza. | Nenhum. Lápide operacional que sobrevive ao tenant, sem vínculo financeiro, para repetir a limpeza de uploads atrasados. |
| `vintilha_queue` | Estruturas próprias do pg-boss; payload com versão de contrato, tenant/proprietário e, no PDF, ID de arquivo. | Nenhum valor, documento, cookie ou credencial. Erros e outputs são sanitizados. |

A migration [0019_report_pdf_retention](../migrations/0019_report_pdf_retention.sql) registra a expiração e cria `vintilha_jobs.expiring_report_objects`. A tabela tem RLS forçada e FK de tenant por cascata. Guarda apenas IDs opacos de tenant, arquivo e tentativa e o instante de expiração. A publicação registra a limpeza na mesma transação. O worker pode consultar e excluir somente referências vencidas, mesmo se a conta estiver bloqueada. A web não tem acesso a essa tabela.

Não se instalam políticas RLS genéricas no schema de terceiros.

As agendas persistidas e `report_files` são as fontes recuperáveis de trabalho. A solicitação de PDF é inserida atomicamente no banco, sob RLS, e funciona como outbox: o despachante a redescobre caso o processo caia antes do envio ao pg-boss. Não há escrita dupla banco/fila na requisição HTTP nem necessidade de a web acessar diretamente a fila.

Migração/instalação das filas usa `DATABASE_MIGRATIONS_URL` por processo operacional. O runtime usa `migrate: false`, sem criação de filas/partições nem reindexação automática; as filas são criadas antes, pelo processo de migração. Instalação repetida preserva jobs e dados. A role worker tem DML nos jobs e permissões limitadas de supervisão: `DELETE` em `vintilha_queue.job_dependency` para remover referências órfãs; `DELETE` e somente `UPDATE(id)` em `vintilha_queue.instance`, usados pela limpeza com `FOR UPDATE`; e somente `UPDATE(flow_on, monitor_backoff_on)` em `vintilha_queue.version` para cadência do resolver e recuo do monitor. Não recebe DDL, ownership ou acesso às tabelas de identidade. O bootstrap do worker não importa o instalador.

## PDF e arquivos

1. A interface solicita o PDF por `POST /api/reports/versions/[id]/pdf`, com `{ "locale": "pt-BR" }` ou `en`. Resposta `202` para processamento e `200` quando já pronto.
2. Ao abrir ou voltar à versão, a interface consulta `GET .../pdf/status?locale=...`. O estado é `missing`, `pending`, `processing`, `ready` ou `failed`. Toda consulta autoriza o relatório no tenant. A pessoa pode sair após a confirmação do pedido.
3. O worker assume uma tentativa com lease, abre a versão salva, formata com catálogos reais e renderiza HTML escapado. JavaScript, rede externa, service workers e downloads ficam desativados; conteúdo não fornece HTML, caminho ou URL ao renderer.
4. O arquivo recebe envelope AES-256-GCM formato 2, vinculado ao tenant, ID do artefato, finalidade `report-pdf-v1` e versão. DEKs usam a finalidade independente **`report-files`**, separada de `values`, com o mesmo KeyProvider/envelope já implementado. A classe de chaves de arquivo aceita no máximo 10 MiB; limites de valores financeiros permanecem em 1 MiB.
5. O upload cifrado e a publicação do estado pronto ocorrem com revalidação de autorização e tentativa. Uma tentativa vencida não publica. Cada upload usa uma key própria por tentativa, e o objeto vencedor é gravado atomicamente com `ready`. Em erro de commit/ACK, o worker reconcilia sob o lock da linha antes de remover um objeto; se não consegue determinar o resultado, retém o ciphertext para recuperação segura.
6. Assim que o arquivo é publicado, o mesmo job atualiza as notificações e registra um aviso interno por geração pronta, com link para a versão e o idioma do PDF. Vale a preferência da central, com entrega imediata por padrão. Se essa atualização falhar, a próxima rodada cria o aviso, sem gerar o PDF de novo. A barra superior consulta o contador a cada 15 segundos enquanto a aba está visível.
7. `GET .../pdf?locale=...` entrega o arquivo pronto e vigente após autorização e decifragem, com `private, no-store` e cabeçalhos de download. Um GET não solicita geração e retorna conflito enquanto o arquivo não estiver pronto ou depois de vencido.

O bucket recebe somente o envelope, sob `tenants/<id>/reports/<arquivo>/<tentativa>`, com tipo `application/octet-stream`. A exclusão da conta remove referências/chaves por cascata e usa a limpeza de prefixos existente. O worker repete a limpeza de prefixos apagados por sete dias para alcançar uploads que chegaram depois de uma queda do processo. As lápides são percorridas em lotes com alternância pela última limpeza; só são descartadas após uma limpeza bem-sucedida e o prazo.

Cada PDF fica disponível por **sete dias (168 horas) após a publicação**. PDFs já existentes contam a partir da geração original. Ao vencer, o download e o aviso deixam de estar disponíveis. A pessoa pode preparar outro PDF da mesma versão, que continua salva. O despachante remove até dez objetos vencidos por rodada e só confirma a limpeza após a exclusão no bucket. Se o storage falhar ou o worker estiver parado, a remoção física ocorre após a recuperação.

## Parâmetros e recuperação

- Descoberta: padrão **60 segundos**, `WORKER_DISPATCH_INTERVAL_MS` entre 1.000 e 60.000 ms. Cada rodada percorre até 100 tenants, com cursor, e até dez PDFs por tenant. Datas de negócio usam `America/Sao_Paulo`; instantes operacionais usam UTC. Idioma não altera calendário ou moeda.
- Concorrência: um consumidor por tipo por instância; até um Chromium por instância. Fila usa pool de três conexões, serviços financeiros três e verificação operacional duas. A web mantém pools de cinco/três. Dimensionar a soma antes de escalar e validar a conexão externa/pooler. Não há `LISTEN/NOTIFY`; o aviso em tempo real é a [fase 5 da sincronização](sincronizacao-por-entidades.md#eventos-em-tempo-real).
- Fila: até duas novas tentativas, atraso inicial de dez segundos e backoff; expiração de execução em 90 segundos e heartbeat de tarefa em 30. Jobs aguardam até um dia e históricos terminados ficam até sete dias, conforme manutenção pg-boss.
- PDF: até três tentativas de geração persistidas, lease de dois minutos. Falha definitiva fica visível e a ação de tentar novamente reaproveita o mesmo artefato. Não gera nova versão financeira. Renderer limita 10 mil linhas/HTML de 5 MiB, inicialização em 15 segundos e renderização em 30 segundos; storage usa timeout que rejeita a requisição e AbortSignal com prazo total de 30 segundos por chamada, inclusive novas tentativas do SDK.
- Reinício: agendas mantêm `nextRun`, notificações mantêm chave/assinatura e PDFs mantêm identidade e tentativa. Um commit anterior ao ACK não duplica seu efeito. Um PDF interrompido é retomado após a lease; tentativa antiga não confirma o resultado de outra.
- Desligamento: para despacho/aquisição, drena os consumidores até 45 segundos e fecha pools, clientes e caches de chaves. O CLI encerra em até 55 segundos; Compose concede 60. A queda abrupta é recuperada por leases/pg-boss e redescoberta.

Os parâmetros não são SLA. Geração atrasada usa os registros disponíveis quando executada e informa a data real de geração; não simula um snapshot passado.

## Desenvolvimento, imagem e diagnóstico

O worker sobe com `pnpm dev:up` e reinicia com `dev:watch`. `worker.env` não recebe `AUTH_SECRET`, chave de índice de identidade nem URL administrativa. O volume `worker_keys` contém só `kek.bin`.

Comandos úteis:

```sh
pnpm dev:up
pnpm dev:status
pnpm dev:check
pnpm worker:build
```

`worker:dev`/`worker:start` são entradas para ambiente explicitamente configurado e restrito, não substitutos do bootstrap. `worker:check` verifica a própria instância sem imprimir configuração; a imagem usa o checker compilado. `WORKER_HEALTH_FILE` aponta para um marcador local de ID opaco em tmpfs, publicado atomicamente na inicialização; processos nativos devem configurar um caminho próprio por instância. O probe administrativo consulta heartbeat recente, último despacho e ausência de tarefas excessivamente atrasadas/falhas recentes. Banco acessível com worker ausente não é saúde. O checklist de prontidão continua pendente de aceite operacional em produção.

A imagem `worker` leva só o que o worker usa. `worker:build` põe tudo no bundle, menos os pacotes de [tools/worker-runtime](../tools/worker-runtime/package.json), os únicos instalados nela; as versões são as do `package.json` da raiz. Dependência nova do worker funciona sem outra mudança; se ela não puder ir no bundle, entra nesse manifesto. Para refazer o lockfile com as versões da raiz, copie o `pnpm-lock.yaml` dela para a pasta e rode `pnpm install --lockfile-only` ali.

Targets Docker `worker-development` e `worker` incluem o Chromium sem interface (`chromium-headless-shell`), sem o navegador completo, e as fontes; `PLAYWRIGHT_CHANNEL` não se aplica a essas imagens. O Dockerfile lista as bibliotecas do navegador, e o build falha se faltar alguma. A imagem web não inclui os binários do navegador. O worker executa sem root e com sandbox Chromium habilitado, tmpfs para temporários, memória compartilhada limitada e [perfil seccomp](../docker/chromium-seccomp.json) derivado do Moby `seccomp/v0.3.0`, com namespaces recomendados pelo Playwright e `chroot` usado pelo sandbox após remover todas as capabilities. A [procedência e adaptação](../docker/NOTICE.md) ficam versionadas; não há fallback silencioso para desativar sandbox.

## Cobertura dos testes

Testes incluem autorização emitida/revogada, capacidades por tipo, RLS, privilégios reais, concorrência de agenda, pausa durante cálculo, commit versus bloqueio, deduplicação/lease/tentativa antiga de PDF, chaves separadas, Garage privado com conteúdo cifrado, Chromium real, reinício e notificações sem abertura da central. APIs/componente cobrem solicitação, consulta, download, idioma, pendência, erro e retry. E2E executa worker separado no mesmo ambiente descartável, com dados criados pela API, cobrindo celular/tablet/desktop e pt-BR/en.

O CI de integração instala Chromium para os testes do adaptador e carrega um perfil AppArmor restrito ao executável `headless_shell` baixado pelo Playwright, permitindo somente `userns` para manter o sandbox ativo em Ubuntu 24.04+; o CI continua sem testes E2E de navegador. O PDF sintético de inspeção fica em `test-results/worker-report.pdf`, fora do Git.

## Fontes

Consultadas em 07/11/2026: [pg-boss/requisitos](https://github.com/timgit/pg-boss), [construtor](https://pgboss.io/api/constructor), [operações](https://pgboss.io/api/ops), [workers](https://pgboss.io/api/workers) e [transações](https://pgboss.io/api/adapters), confrontados com os arquivos da release instalada; [Playwright Docker](https://playwright.dev/docs/docker), [perfil seccomp Moby v0.3.0](https://github.com/moby/profiles/blob/seccomp/v0.3.0/seccomp/default.json) e [restrição de user namespaces no Ubuntu 24.04](https://documentation.ubuntu.com/release-notes/24.04/#unprivileged-user-namespace-restrictions). A imagem Node 26 e o PostgreSQL local 18 atendem aos requisitos da release escolhida; compatibilidade com infraestrutura externa ainda exige validação operacional.

## Open Finance

`finance.sync` revalida proprietário, tenant e capacidades. Só vínculo com confirmação inicial aplica dados. O intervalo mínimo é de três horas por vínculo, sem forçar coleta no banco; falha mantém o resultado parcial e aumenta a espera. A fila não leva dado nem credencial.

O worker lê com as chaves da pessoa, dentro da operação dela, e só pode marcar que o Pluggy as recusou. Espaço sem chaves, ou com chaves recusadas, não é consultado.

## Retenção do registro de mudanças

A cada rodada, o worker chama `vintilha_jobs.compact_sync_changes(SYNC_CHANGE_RETENTION_DAYS, 5000)` (migração [0021_sync_retention](../migrations/0021_sync_retention.sql)), que apaga em lotes as linhas de `vintilha.sync_changes` mais antigas que a retenção (padrão 90 dias). A função é `SECURITY DEFINER`, executável só pela role do worker; nenhuma role de runtime recebe `DELETE` no registro. Clientes com cursor anterior ao retido recebem `reset` ([sincronização por entidades](sincronizacao-por-entidades.md)).
