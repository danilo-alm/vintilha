# Ambiente local: PostgreSQL, RustFS, Redis, web e worker

Para uma instalação separada no servidor de homologação, use o [guia de homologação](ambiente-homologacao.md); ela não compartilha os volumes nem a configuração deste Compose.

Atualização em **05/11/2026**: o [worker](worker.md) integra `dev:up`/`dev:watch`/`dev:check`, com configuração própria, sem nova web local ou mudança de chaves/volumes.

Correção em 02/11/2026. O Compose anterior tinha somente `web`: o ciclo de persistência havia usado PostgreSQL temporário nos testes e deixou incompleta a instalação local combinada. Este ciclo corrige essa lacuna, preservando a [fundação persistente](fundacao-persistente.md) e as alterações existentes. Não configura Supabase, KMS ou outros serviços externos.

## Subir e operar

```sh
npm ci
npm run dev:up
npm run dev:status
npm run dev:check
```

`dev:up` prepara a configuração privada somente na primeira execução, constrói a imagem e sobe o Compose de desenvolvimento. Não há senha padrão, usuário inicial automático ou carga de exemplos financeiros. A aplicação permanece em desenvolvimento com dados inventados; o bloqueio de dados privados reais em produção continua.

| Serviço contínuo | Endereço padrão | Persistência |
| --- | --- | --- |
| `worker` | Sem porta publicada; diagnóstico por heartbeat/fila | Usa PostgreSQL e S3; Chromium/temporários em tmpfs |
| `web` | [Aplicação](http://localhost:3000/login) | Usa o PostgreSQL, sem armazenamento financeiro no filesystem web |
| `postgres` | `postgres:5432`, somente rede interna do Compose | Volume `postgres_data`, montado em `/var/lib/postgresql` conforme PostgreSQL 18 |
| `rustfs` | [S3/health](http://localhost:9000/health), [console](http://localhost:9001) | Volume `rustfs_data` em `/data` |
| `redis` | `redis:6379`, somente rede interna do Compose | Nenhuma: tmpfs de 16 MiB, sem RDB/AOF. Primeira camada do [cache de mercado](dados-de-mercado.md), só com dados públicos |

As portas publicadas ficam em loopback por padrão. Os parâmetros públicos vêm do [.env.example](../.env.example) e podem ser sobrescritos pelo ambiente antes do comando; `APP_URL` precisa coincidir com a origem usada no navegador. O script passa essa configuração explicitamente ao Compose, sem carregar o `.env` operacional de outro contexto. O nome do projeto permanece `finances` neste checkout; `COMPOSE_PROJECT_NAME` permite isolamento quando escolhido antes da primeira instalação.

```sh
npm run dev:watch  # mesmo stack, com Compose Watch para o código web
npm run dev:down   # para/remove containers e rede, preservando volumes e arquivos privados
```

### Servidor compartilhado em trabalho paralelo

No mesmo checkout, mantenha uma única execução de `npm run dev:watch`. Ela sincroniza `src/` e `public/` com a web do Compose; os agentes podem conferir suas rotas na mesma origem, por padrão [localhost:3000](http://localhost:3000/). Se o servidor ainda não estiver ativo, um agente inicia o watcher e os demais reutilizam essa instância. Não rode `npm run dev`/`next dev` nem outro `dev:watch` por agente: isso cria um Next ou observador Compose adicional; projetos Compose distintos também podem criar containers redundantes e elevar o uso de memória. Se `WEB_PORT` estiver configurada, use essa porta no navegador.

Não executar remoção de volumes como rotina de atualização. Recriar container não é apagar volume. Desde 05/11/2026, o worker executa handlers funcionais; veja [operação e limites](worker.md).

O arquivo privado opcional `.secrets/development/email.env` entrega a configuração do [e-mail transacional](email-transacional.md#configuração) somente ao worker. Sem ele, o e-mail fica "Não configurado" e nada é enviado.

Da mesma forma, `.secrets/development/market-data.env` (0600, opcional) entrega `BRAPI_API_TOKEN` e os parâmetros de cotação de [dados de mercado](dados-de-mercado.md#configuração) somente à web. Sem ele, as cotações ficam indisponíveis. Separadamente, o worker consulta o endpoint público do catálogo de tickers uma vez por dia, sem token; essa rotina pode popular a busca de cadastro mesmo sem a chave de cotação. O Compose habilita a sincronização por padrão, controlada por `MARKET_CATALOG_SYNC_ENABLED`. A web recebe `REDIS_URL=redis://redis:6379/0` do próprio Compose. O Redis roda como usuário `redis` (999:1000), sem capabilities, com disco somente leitura e sem porta publicada. Reiniciá-lo só esvazia a primeira camada, e o PostgreSQL continua atendendo.

## Inicialização controlada

Além dos serviços contínuos, o Compose tem tarefas que terminam com `Exited (0)` depois de cumprir seu papel:

1. `prepare-keys`: copia as duas chaves locais para o volume `development_keys`, com ownership do usuário Node e modo 0600. Compara arquivos existentes e falha se forem diferentes; nunca substitui uma chave para fazer a aplicação iniciar.
2. `database-bootstrap`: recebe a conexão administrativa **somente nesse processo**, cria as roles restritas ausentes e concede os privilégios mínimos do banco de desenvolvimento. Não rotaciona senhas existentes por inferência; uma divergência impede a inicialização.
3. `migrate`: usa exclusivamente `DATABASE_MIGRATIONS_URL`, como `vintilha_migrator`, e aplica as migrations versionadas. Não usa fallback para a conexão web.
4. `storage-bootstrap`: cria o bucket privado se ausente, não substitui políticas existentes e verifica leitura/gravação/remoção S3 e negação de acesso anônimo usando apenas bytes aleatórios temporários.

Healthchecks de PostgreSQL/RustFS/Redis e condições de conclusão das tarefas precedem a web. Web não recebe `DATABASE_ADMIN_URL`, `DATABASE_MIGRATIONS_URL`, senhas de roles operacionais ou o arquivo de configuração do bootstrap. Sua role `vintilha_web` não é owner, superuser ou BYPASSRLS, não assume roles administrativas e continua sujeita às políticas transacionais de tenant. `vintilha_worker` executa o worker com grants próprios e verificação de elegibilidade, sem acesso direto às tabelas de identidade.

Correção de login em 02/11/2026: bancos que já tinham aplicado a versão inicial de `0009_administration` podiam estar sem `auth_valid_after`, causando erro interno no login e na troca de senha. A migration incremental `0010_auth_authorization_epoch` acrescenta a coluna e o grant restrito, garante o índice de proprietário e revoga sessões/desafios antigos sem alterar usuários, senhas ou dados financeiros. Atualizações devem aplicar as migrations pelo processo operacional; sincronizar somente `src/` não atualiza o esquema persistente. Depois da atualização é necessário entrar novamente.

## Arquivos privados e chaves

`npm run dev:prepare` também pode preparar somente os arquivos, sem subir serviços. O destino padrão é `.secrets/development/`, excluído do Git e do contexto Docker, com diretório 0700 e arquivos 0600. `VINTILHA_DEV_CONFIG_DIR` permite escolher outro caminho antes da primeira execução.

| Arquivo | Destinatário |
| --- | --- |
| `web.env` | Apenas web/check operacional: conexão restrita, segredo de auth, referências de chaves e configuração S3 local |
| `database-bootstrap.env`, `postgres-password` | Bootstrap administrativo / container PostgreSQL; ausentes da web |
| `migrations.env` | Processo de migration, sem conexão administrativa de manutenção |
| `provision.env` | Provisionamento controlado de desenvolvimento, com conexão migrator e referências de chaves |
| `storage.env`, `rustfs.env` | Bootstrap S3 / serviço RustFS local; credenciais aleatórias, sem defaults públicos |
| `kek.bin`, `identity-index.bin` | Chaves independentes de 32 bytes; copiadas para volume privado com acesso somente aos processos autorizados |
| `manifest.json` | Identidade estável da instalação, versão e referência técnica do banco; sem payload financeiro |

Reexecutar a preparação preserva credenciais, UUID de instalação e chaves. Arquivos ausentes/parciais ou permissões abertas causam erro. Se já existirem volumes do projeto sem a configuração original, a preparação recusa gerar novas chaves; restaurar a configuração correspondente é necessário. Preserve configuração e volumes conjuntamente. Isso não substitui o plano de backup/restauração de produção.

O RustFS tem credenciais administrativas locais geradas, disponíveis ao operador no arquivo privado `rustfs.env`, sem exibi-las no chat/logs. A configuração local não cria credencial cloud, conexão bancária ou contratação. O bucket está provisionado; **anexos, PDFs, formato criptográfico de arquivos e acesso a objetos por tenant ainda não estão integrados ao produto**. O bootstrap/check não é uma API para ler objetos de usuários.

## Provisionar acesso

Cadastro público continua fechado. Copie [`examples/provision-user.json.example`](../examples/provision-user.json.example) para um arquivo privado dentro de `.secrets/development/`, edite `email`, `name` e `password` com uma identidade inventada para desenvolvimento e forneça o arquivo via stdin. Use uma senha própria com pelo menos 12 caracteres; o valor do exemplo é somente um placeholder:

```sh
cp examples/provision-user.json.example .secrets/development/provision-user.json
# Edite .secrets/development/provision-user.json antes de provisionar.
npm run dev:provision < .secrets/development/provision-user.json
```

Use somente identidade inventada em desenvolvimento. O comando executa uma tarefa separada; não injeta a credencial de migration na web e não promove administrador de plataforma. Depois, entre pela tela de login e troque a senha inicial obrigatoriamente antes de acessar o aplicativo. Para o bootstrap administrativo, consulte a seção ao final. Não há convite, compartilhamento de tenant ou impersonação.

## Produção

[compose.production.yaml](../compose.production.yaml) permanece independente e **não contém PostgreSQL ou RustFS locais**. A topologia de produção usa PostgreSQL e S3 externos, como Supabase, pelas conexões/credenciais fornecidas pelo operador. Não iniciar este Compose local em produção como fallback para falta de configuração externa. Autenticação continua Better Auth; Supabase não implica adotar Supabase Auth.

Este ciclo não libera a aplicação privada em produção: IAM/KMS real, proteção/entrega de arquivos, recuperação, backup e os demais critérios da [fundação](fundacao-persistente.md) continuam pendentes. Não houve deploy nem criação de recurso externo.

## Verificações deste ciclo

Executadas em 02/11/2026, com dados exclusivamente técnicos/sintéticos, sem banco ou arquivo financeiro real do usuário:

| Comando/verificação | Resultado |
| --- | --- |
| `npm run dev:prepare` | Gerou configuração privada e foi repetido sem substituir credenciais/chaves. `git check-ignore` confirmou exclusão dos arquivos sensíveis |
| `docker compose --env-file /dev/null config --quiet` e versão com `-f compose.production.yaml` | Ambos passaram. O modelo de produção não recebeu serviços locais |
| `npm run dev:up` | Construiu a imagem; PostgreSQL, RustFS e web ficaram **healthy**. Tarefas de chaves, roles, migration e bucket terminaram com exit 0. Repetição com a configuração existente também passou |
| `npm run dev:check` | Role restrita, RLS/FORCE/ownership, ausência de linhas sem contexto, chaves com ownership/permissão correta, login HTTP 200, API privada sem sessão 401, S3 Put/Get/Delete e acesso anônimo negado. Passou antes/depois das recriações e na imagem final |
| `docker compose --env-file /dev/null up --detach --force-recreate --no-deps --wait postgres rustfs web` | Recriou os três containers sem bootstrap/migration/bucket-init; schemas, roles e bucket permaneceram disponíveis nos volumes. O check seguinte passou |
| Smoke HTTP e provisionamento por stdin | Criou usuário/conta sintéticos, fez login e consultou a mesma conta após recriar a web. Passou com conexões HTTP novas; fixture removida por ferramenta operacional escopada exclusivamente aos IDs criados. Nenhum usuário/senha padrão foi mantido |
| Inspeção da web | Somente `DATABASE_URL` entre variáveis de banco; sem diretório `/app/.secrets` ou URLs administrativas. Arquivos de chave de 32 bytes, modo privado e UID do processo |
| `npm run test` | **70/70** passaram, incluindo três novos cenários de geração idempotente, separação de credenciais, arquivos ausentes, volumes existentes, permissões e bloqueio de produção |
| `npm run lint`, `typecheck`, `format:check`, `check:messages`, `build` | Passaram; 146 chaves pt-BR/en equivalentes no checkout atual, já sem a interface legada. A imagem development também foi construída e executada |
| `npm audit --omit=dev` | Zero vulnerabilidades reportadas nesta consulta; sem atualização forçada de versões |
| Documentação e whitespace | 329 links locais e suas âncoras conferidos sem erros; `git diff --check` passou |

A primeira tentativa do smoke do host reutilizou conexão HTTP interrompida pela própria recriação da web; o teste foi repetido com conexões novas e passou, com limpeza das duas fixtures. Os checks do Compose/S3/banco passaram em ambas as execuções. Não foram testados Supabase, KMS/IAM, backup/restauração ou os fluxos de anexos/PDFs; não foram provisionados recursos externos. Os três serviços locais ficaram em execução ao final.

## Fontes e versões

Conferidas em 02/11/2026: [PostgreSQL oficial Docker](https://hub.docker.com/_/postgres), [RustFS Docker](https://docs.rustfs.com/en/installation/container/docker), [release RustFS 1.0.4](https://github.com/rustfs/rustfs/releases/tag/1.0.4), [ordem de inicialização Compose](https://docs.docker.com/compose/how-tos/startup-order/) e [secrets por serviço](https://docs.docker.com/compose/how-tos/use-secrets/). Imagens fixadas por release/digest: PostgreSQL 18.6-trixie e RustFS 1.0.4. SDK S3 3.1161.0, estável consultado no npm oficial e fixado no lockfile. Nenhuma imagem `latest` foi adicionada ao stack.


## Bootstrap administrativo do beta

Após as migrations, `npm run dev:provision-admin < /caminho/privado/admin-sintetico.json` executa um container operacional separado com JSON privado (`email`, `name`, `password`) via stdin. Não há senha padrão ou promoção automática. A conta administrativa não recebe espaço financeiro; o índice único impede uma segunda conta administrativa. O painel `/admin/users` é o caminho principal para participantes. `dev:provision` permanece operacional e passa a exigir troca inicial. Consulte [procedimento e limites](administracao-e-manutencao.md#primeira-fatia-entregue--operação-do-beta). Não execute com dados reais; esta fatia não libera produção.


Mensagens de provisionamento agora identificam o campo e a correção necessária; por exemplo, senha com menos de 12 caracteres é recusada no host antes de iniciar um container. Após validar o JSON, o comando usa `run --build` para atualizar a ferramenta com cache e encaminha a entrada por stdin. O padrão é pt-BR; `VINTILHA_CLI_LOCALE=en` seleciona inglês. [Diagnóstico detalhado](administracao-e-manutencao.md#diagnóstico-do-provisionamento). Nenhuma credencial é exibida e o arquivo privado não deve ser enviado ao chat.

## Memória do servidor de desenvolvimento

O `next dev` reinicia sozinho ao chegar perto do limite de heap ("Server is approaching the used memory threshold"), e os pedidos em andamento caem com resposta vazia. Com o número atual de rotas, isso acontecia no limite padrão, então o Compose de desenvolvimento define `NODE_OPTIONS=--max-old-space-size=5120` no serviço `web`. O servidor temporário dos testes de integração usa 65% da memória da máquina. Nada disso vale para produção. Erros passageiros como `Cannot read properties of undefined (reading 'call')` logo depois de editar arquivos vêm da recarga de módulos em desenvolvimento; confira repetindo a página antes de tratar como defeito.


Desde 05/11/2026, `prepare-keys` prepara volumes separados: `development_keys` (KEK e índice de identidade, usado pela web) e `worker_keys` (somente KEK). O worker monta apenas o segundo volume, em modo de leitura; o material é validado sem trocar chaves existentes.
