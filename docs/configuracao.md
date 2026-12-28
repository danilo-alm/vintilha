# Configuração e ambientes

Referência das variáveis e de quem lê cada uma. Os procedimentos estão em [desenvolvimento](ambiente-desenvolvimento.md), [homologação](ambiente-homologacao.md) e [operação](operacao.md). A lista pública é [.env.example](../.env.example).

`pnpm dev:*` passa `--env-file /dev/null` ao Compose e entrega só a configuração pública validada; segredos vêm de `.secrets/development/`, um arquivo por serviço. Variável nova da web ou do worker precisa entrar em `.env.example`, na validação de `src/bootstrap` e no serviço que a usa em cada Compose; um teste compara o exemplo com o código e com o Compose de produção.

**Na instalação, tudo fica em `~/.config/vintilha/vintilha.env`**, gerado por `scripts/new-env.sh` a partir de `.env.example`, com as chaves em `keys/`, ao lado. O Compose de produção o recebe em `--env-file` e entrega a cada serviço só as variáveis dele. Ver [operação](operacao.md).

## Princípios

- URLs, endpoints, buckets e credenciais vêm do ambiente, nunca do código.
- Preferências de negócio, idioma e dados do usuário não são configuração de infraestrutura; pertencem à persistência autorizada.
- `.env` real não é versionado nem entregue ao navegador. Não usar prefixos públicos do Next.js para segredos.
- Validar configuração no servidor com Zod e produzir erros sanitizados, sem imprimir DSNs, senhas ou chaves.
- A aplicação não detecta “Supabase” ou “Garage” no domínio. O adaptador recebe configuração S3/PostgreSQL e valida capacidades necessárias.
- Uma configuração externa de produção não depende de Postgres ou Garage locais ativos.
- Fornecer a cada processo somente sua configuração. Arquivos/variáveis de migração e manutenção não ficam acessíveis a web/worker; não injetar um arquivo operacional completo em todos os containers.

## Banco e fila

| Variável | Finalidade |
| --- | --- |
| DATABASE_URL | Conexão PostgreSQL da aplicação web e repositórios. |
| DATABASE_WORKER_URL | Conexão opcional dedicada ao worker/fila; se ausente, usa DATABASE_URL. |
| DATABASE_MIGRATIONS_URL | Conexão administrativa de schema, exigida explicitamente pelo processo de migração e ausente de web/worker. Sem fallback para DATABASE_URL. |
| COMPOSE_PROFILES | `bundled` no servidor faz o Compose de produção criar PostgreSQL, Garage e Redis; `bundled,backup` liga também o [backup diário](operacao.md#backup-e-recuperação). Vazio: serviços externos. |
| POSTGRES_WEB_PASSWORD, POSTGRES_WORKER_PASSWORD, POSTGRES_MIGRATOR_PASSWORD | Senhas das três roles do PostgreSQL `bundled`, com 64 hexadecimais. O Compose monta as URLs com elas quando `DATABASE_*_URL` está vazia. |
| POSTGRES_PASSWORD | Senha do administrador do PostgreSQL `bundled`; só o banco, a preparação das roles e o backup a recebem. |
| POSTGRES_HOST_PORT | Porta do PostgreSQL `bundled` na máquina, sempre em `127.0.0.1`. Padrão `5434`. Ver [acesso ao banco](operacao.md#acesso-ao-banco). |
| R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | Conta e token do Cloudflare R2, só no serviço `backup`. Obrigatórias com o profile `backup`. |
| R2_BUCKET | Bucket privado dos backups. Padrão `vintilha-backups`. |
| BACKUP_AGE_RECIPIENT | Chave **pública** do age que cifra o dump. Obrigatória com o profile `backup`; a privada nunca vai para o servidor. |
| BACKUP_HEALTHCHECK_URL | Opcional: URL de ping do Healthchecks.io. |
| DATABASE_ADMIN_URL | Conexão de manutenção, exigida pela ferramenta operacional que precisar dela e ausente de web/worker. Não usada no tráfego normal nem como fallback. |

As `DATABASE_*` são URLs PostgreSQL completas, só para banco externo. Copiar do serviço contratado as credenciais, host, parâmetros TLS e modo de conexão apropriados. Nunca substituir ausência de configuração de produção por uma URL local silenciosamente.

Supabase distingue conexão direta, session pooling e transaction pooling. Processos persistentes, migrações e recursos dependentes de sessão devem usar conexões compatíveis; validar limites e acesso de rede no ambiente real. `LISTEN/NOTIFY` opcional do pg-boss não funciona com pooling por transação. [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits), [pg-boss](https://pgboss.io/api/workers)

`DATABASE_URL` usa role restrita, sujeita a RLS, sem ownership das tabelas, superusuário, BYPASSRLS ou capacidade de assumir roles administrativas. Uma conexão dedicada do worker preserva essas restrições no domínio; permissões necessárias no schema da fila serão validadas separadamente.

Migração e manutenção exigem a própria variável e falham sem ela. Não eleve a role da aplicação para preencher essa ausência. Ver [administração](administracao-e-manutencao.md) e [RLS](rls.md).

## Object storage

| Variável | Finalidade |
| --- | --- |
| OBJECT_STORAGE_ENDPOINT | URL do serviço S3. Com `bundled`, vazio usa o Garage do próprio Compose (`http://garage:3900`); sem ele, obrigatório. |
| OBJECT_STORAGE_REGION | Região exigida pelo serviço. Com `bundled`, vazio usa `us-east-1`; sem ele, obrigatório. |
| OBJECT_STORAGE_BUCKET | Bucket privado de documentos da aplicação. |
| OBJECT_STORAGE_ACCESS_KEY_ID | Identificador de credencial S3 de servidor. |
| OBJECT_STORAGE_SECRET_ACCESS_KEY | Segredo S3 de servidor. |
| OBJECT_STORAGE_FORCE_PATH_STYLE | Estilo de endereçamento requerido pelo endpoint, validado como booleano. |

Uma URL isolada não contém necessariamente os parâmetros de autenticação S3; endpoint e demais valores são fornecidos pelo mesmo `.env`. Não embutir usuário/senha em URLs públicas de arquivos.

O adaptador S3 utiliza AWS SDK for JavaScript v3. O Garage é o serviço local escolhido, com a configuração em [`docker/garage/garage.toml`](../docker/garage/garage.toml); Supabase Storage é uma opção externa com endpoint S3 e chaves próprias. Validar o conjunto efetivamente usado de operações, limites e comportamento, sem assumir compatibilidade com toda extensão AWS. [Garage: compatibilidade com S3](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/), [Supabase: S3](https://supabase.com/docs/guides/storage/s3/authentication)

No Supabase, as access keys S3 de servidor documentadas têm alcance amplo e ignoram RLS. O adaptador e a aplicação precisam impor autorização de tenant; políticas do bucket ou prefixo de objeto não substituem essa verificação. [Autenticação S3](https://supabase.com/docs/guides/storage/s3/authentication)

## Aplicação e fornecedores

| Variável | Finalidade |
| --- | --- |
| APP_URL | Origem da aplicação, usada pelo bootstrap de autenticação e construção controlada de links. |
| VINTILHA_HOMOLOGATION | `true` somente no Compose de homologação, acompanhado de `VINTILHA_SYNTHETIC_DATABASE=true`; abre o cadastro por padrão e permite desligar os limites de requisição. Não classifica os dados. |
| AUTH_SECRET | Segredo da autenticação, mapeado ao adaptador Better Auth. |
| MARKET_DATA_PROVIDER | Seleção do adaptador de mercado registrado; valor inicial `brapi`. Não aceita URL/código arbitrário como implementação. |
| EMAIL_PROVIDER, BREVO_API_KEY, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME, EMAIL_REPLY_TO, BREVO_API_BASE_URL | [E-mail transacional](email-transacional.md#configuração). Somente no worker; a web recusa iniciar com `BREVO_API_KEY`. |
| BRAPI_API_TOKEN | Token da brapi, somente na web, nunca na URL nem no navegador. Vazio = mercado não configurado: ações de mercado mostram "Serviço indisponível", sem impedir cadastro de posições/proventos manuais. |
| BRAPI_API_BASE_URL, BRAPI_HISTORY_RANGE, BRAPI_MAX_CONCURRENCY, MARKET_QUOTE_TTL_SECONDS | Endereço (HTTP só em loopback), janela histórica do plano, simultaneidade e validade da cotação. Ver [dados de mercado](dados-de-mercado.md#configuração). |
| REDIS_URL | Opcional: primeira camada do cache de mercado (dados públicos) e contadores dos [limites de requisição](limites-de-requisicao.md) (resumo com chave, sem identificação). Sem ela, o PostgreSQL atende o mercado e cada processo conta os limites em memória. Fora do Compose de desenvolvimento, `rediss://` com autenticação. |
| REGISTRATION | Cadastro público em `/register`: aberto em desenvolvimento e homologação, `closed` para fechar. Em produção real só abre com `open`. Os três Composes repassam à web esta variável e as duas da próxima linha. |
| REQUEST_LIMITS, CLIENT_ADDRESS_HEADER | [Limites de requisição](limites-de-requisicao.md): ativos em todo build de produção, `on` para ligar em desenvolvimento, `off` só na homologação sintética; cabeçalho em que o proxy grava o endereço do cliente. |

IDs de conexão autorizada e vínculo com tenant são dados da aplicação, não uma lista global hardcoded no cliente. Contas diferentes não compartilham vínculos privados por usarem o mesmo provedor.

Não crie chave mestra padrão nem flag que permita persistência privada sem criptografia.

## Criptografia

Modelo em [criptografia e chaves](criptografia-e-chaves.md). A chave mestra é um arquivo no próprio servidor (D-98).

| Variável | Finalidade |
| --- | --- |
| LOCAL_KEK_PATH | Caminho de arquivo restrito e montado com a chave de proteção. Obrigatório. Os Composes definem o caminho dentro do container. |

Caminho ausente ou relativo é recusado.

Outras variáveis públicas:

| Variável | Finalidade |
| --- | --- |
| VINTILHA_CONFIG_DIR | Diretório absoluto em que o Compose de produção procura `keys/`. Vazio: `~/.config/vintilha`. |
| WEB_BIND_ADDRESS, WEB_PORT | Endereço e porta publicados pela web. `APP_URL` acompanha a mesma origem. |
| DEV_POSTGRES_*, DEV_OBJECT_STORAGE_* | Infraestrutura dos Composes locais. |
| INSTALLATION_ID, AUTH_INDEX_KEY_PATH | UUID estável da instalação e arquivo privado de 32 bytes que indexa a identidade. |
| WORKER_DISPATCH_INTERVAL_MS, SYNC_CHANGE_RETENTION_DAYS | Intervalo do [worker](worker.md) e retenção do registro de mudanças. |
| MARKET_CATALOG_SYNC_ENABLED, MARKET_CATALOG_BASE_URL | Catálogo de tickers, só no worker. |
| VINTILHA_IMAGE_REPOSITORY, VINTILHA_IMAGE_TAG | Imagens de homologação e produção. |

O cookie `vintilha-visual-privacy` guarda só a preferência de ocultar valores; não é credencial.

## Idioma do provisionamento operacional

`VINTILHA_CLI_LOCALE` aceita `pt-BR` (padrão) ou `en` nos comandos `provision-admin` e `provision-user` do Compose de produção, `dev:provision-admin`, `dev:provision`, `access:provision-admin` e `access:provision`. O Compose encaminha a preferência somente às ferramentas de provisionamento. Ela não muda idioma de usuários, moeda ou regras financeiras. Mensagens apontam campos/requisitos e categorias de falha, sem imprimir entradas ou valores de configuração. Ver [diagnóstico do provisionamento](administracao-e-manutencao.md#diagnóstico-do-provisionamento).

## Open Finance

Nenhuma variável: cada pessoa guarda as próprias chaves do Pluggy na tela de Conexões. O endereço do provedor é fixo no código, e os testes injetam um destino em loopback na cópia descartável. Ver [Open Finance](open-finance.md).

## Migração de produção

O serviço `migrate` do Compose de produção usa somente `DATABASE_MIGRATIONS_URL` e roda a cada `up`, antes de web e worker. Eles não a recebem, e não há fallback para as conexões deles. Veja [migrações](operacao.md#migrações).
