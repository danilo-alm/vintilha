# Configuração e ambientes

Referência das variáveis e de quem lê cada uma. Os procedimentos estão em [desenvolvimento](ambiente-desenvolvimento.md), [homologação](ambiente-homologacao.md) e [operação](operacao.md). A lista pública é [.env.example](../.env.example).

`npm run dev:*` passa `--env-file /dev/null` ao Compose e entrega só a configuração pública validada; segredos vêm de `.secrets/development/`, um arquivo por serviço. Variável nova da web ou do worker precisa entrar em `.env.example`, na validação de `src/bootstrap` e no serviço que a usa em cada Compose; um teste compara o exemplo com o código e com o Compose de produção.

**No servidor, tudo fica em `~/.config/vintilha/vintilha.env`**, uma cópia preenchida de `.env.example`. Os comandos `npm run prod:*` leem esse arquivo por padrão; `VINTILHA_ENV_FILE` aponta outro. O Compose de produção entrega a cada serviço só as variáveis dele. Ver [operação](operacao.md).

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
| POSTGRES_PASSWORD | Senha do administrador do PostgreSQL `bundled`; só o banco, a preparação das roles e o backup a recebem. |
| R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | Conta e token do Cloudflare R2, só no serviço `backup`. Obrigatórias com o profile `backup`. |
| R2_BUCKET | Bucket privado dos backups. Padrão `vintilha-backups`. |
| BACKUP_AGE_RECIPIENT | Chave **pública** do age que cifra o dump. Obrigatória com o profile `backup`; a privada nunca vai para o servidor. |
| BACKUP_HEALTHCHECK_URL | Opcional: URL de ping do Healthchecks.io. |
| DATABASE_ADMIN_URL | Conexão de manutenção, exigida pela ferramenta operacional que precisar dela e ausente de web/worker. Não usada no tráfego normal nem como fallback. |

São URLs PostgreSQL completas. Copiar do serviço contratado as credenciais, host, parâmetros TLS e modo de conexão apropriados. Nunca substituir ausência de configuração de produção por uma URL local silenciosamente.

Supabase distingue conexão direta, session pooling e transaction pooling. Processos persistentes, migrações e recursos dependentes de sessão devem usar conexões compatíveis; validar limites e acesso de rede no ambiente real. `LISTEN/NOTIFY` opcional do pg-boss não funciona com pooling por transação. [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits), [pg-boss](https://pgboss.io/api/workers)

`DATABASE_URL` usa role restrita, sujeita a RLS, sem ownership das tabelas, superusuário, BYPASSRLS ou capacidade de assumir roles administrativas. Uma conexão dedicada do worker preserva essas restrições no domínio; permissões necessárias no schema da fila serão validadas separadamente.

Migração e manutenção exigem a própria variável e falham sem ela. Não eleve a role da aplicação para preencher essa ausência. Ver [administração](administracao-e-manutencao.md) e [RLS](rls.md).

## Object storage

| Variável | Finalidade |
| --- | --- |
| OBJECT_STORAGE_ENDPOINT | URL do serviço S3, local Garage ou externo. |
| OBJECT_STORAGE_REGION | Região exigida pelo serviço. |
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
| OPEN_FINANCE_PROVIDER | Provedor de Open Finance, um por vez: vazio (desligado, padrão), `pluggy` ou `polp`. Ver [escolha do provedor](open-finance.md#escolha-do-provedor). `pluggy` só inicia em produção, porque não tem dados fictícios. |
| PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET | Credenciais pessoais do Pluggy Passport, lidas por web/worker. |
| PLUGGY_ITEMS | Bancos conectados no Passport, no formato `Nome:<itemId>,Nome:<itemId>`. O nome é o que aparece na tela. Formato inválido ou item repetido impede o início. |
| PLUGGY_OWNER_EMAIL | E-mail da conta do Vintilha dona desses bancos. Só ela os vê e importa. Sem qualquer variável `PLUGGY_*`, o conector fica não configurado. |
| POLP_MODE | `sandbox` (padrão) ou `production`, com seleção apenas no bootstrap. Valores diferentes falham com erro sanitizado. Não depende de `NODE_ENV`. Só vale com `OPEN_FINANCE_PROVIDER=polp`. |
| POLP_SANDBOX_CLIENT_ID, POLP_SANDBOX_CLIENT_SECRET | Credenciais exclusivas do sandbox, lidas por web/worker. Se qualquer uma faltar, o conector fica não configurado e os módulos locais continuam utilizáveis. |
| POLP_PRODUCTION_CLIENT_ID, POLP_PRODUCTION_CLIENT_SECRET | Credenciais de `POLP_MODE=production`, isoladas do sandbox e nunca usadas como fallback. |
| MARKET_DATA_PROVIDER | Seleção do adaptador de mercado registrado; valor inicial `brapi`. Não aceita URL/código arbitrário como implementação. |
| EMAIL_PROVIDER, BREVO_API_KEY, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME, EMAIL_REPLY_TO, BREVO_API_BASE_URL | [E-mail transacional](email-transacional.md#configuração). Somente no worker; a web recusa iniciar com `BREVO_API_KEY`. |
| BRAPI_API_TOKEN | Token da brapi, somente na web, nunca na URL nem no navegador. Vazio = mercado não configurado: ações de mercado mostram "Serviço indisponível", sem impedir cadastro de posições/proventos manuais. |
| BRAPI_API_BASE_URL, BRAPI_HISTORY_RANGE, BRAPI_MAX_CONCURRENCY, MARKET_QUOTE_TTL_SECONDS | Endereço (HTTP só em loopback), janela histórica do plano, simultaneidade e validade da cotação. Ver [dados de mercado](dados-de-mercado.md#configuração). |
| REDIS_URL | Opcional: primeira camada do cache de mercado (dados públicos) e contadores dos [limites de requisição](limites-de-requisicao.md) (resumo com chave, sem identificação). Sem ela, o PostgreSQL atende o mercado e cada processo conta os limites em memória. Fora do Compose de desenvolvimento, `rediss://` com autenticação. |
| REGISTRATION | Cadastro público em `/register`: aberto em desenvolvimento e homologação, `closed` para fechar. Em produção real só abre com `open`. Os três Composes repassam à web esta variável e as duas da próxima linha. |
| REQUEST_LIMITS, CLIENT_ADDRESS_HEADER | [Limites de requisição](limites-de-requisicao.md): ativos em todo build de produção, `on` para ligar em desenvolvimento, `off` só na homologação sintética; cabeçalho em que o proxy grava o endereço do cliente. |

IDs de conexão autorizada e vínculo com tenant são dados da aplicação, não uma lista global hardcoded no cliente. Contas diferentes não compartilham vínculos privados por usarem o mesmo provedor.

Não crie chave mestra padrão nem flag que permita persistência privada sem criptografia.

## Criptografia e Google Cloud KMS

Modelo em [criptografia e chaves](criptografia-e-chaves.md). `local` funciona em qualquer ambiente e é o padrão da produção; `gcp-kms` tem adaptador, sem projeto configurado.

| Variável | Finalidade |
| --- | --- |
| ENCRYPTION_KEY_PROVIDER | Adaptador: `local` (chave em arquivo) ou `gcp-kms`. |
| GCP_KMS_KEY_NAME | Recurso CryptoKey completo: `projects/<project>/locations/<location>/keyRings/<ring>/cryptoKeys/<key>`. É referência, não chave em claro. |
| GOOGLE_APPLICATION_CREDENTIALS | Opcional: caminho de configuração ADC/federação ou credencial montada quando exigida pelo ambiente. Omitir quando a identidade vinculada fornecer ADC. Nunca colocar JSON de credencial na variável. |
| LOCAL_KEK_PATH | Caminho de arquivo restrito e montado com chave de proteção local. Obrigatório para o adaptador local. Os Composes definem o caminho dentro do container. |

Provedor ausente, recurso KMS ausente ou configuração inválida são recusados. Com o KMS, usar identidade de execução via ADC, preferindo conta de serviço vinculada no Google Cloud ou federação quando a aplicação estiver fora dele. Configuração e referências podem vir de `.env`/ambiente; KEK de produção permanece no KMS. [Google ADC](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc)

Outras variáveis públicas:

| Variável | Finalidade |
| --- | --- |
| WEB_BIND_ADDRESS, WEB_PORT | Endereço e porta publicados pela web. `APP_URL` acompanha a mesma origem. |
| DEV_POSTGRES_*, DEV_OBJECT_STORAGE_* | Infraestrutura dos Composes locais. |
| INSTALLATION_ID, AUTH_INDEX_KEY_PATH | UUID estável da instalação e arquivo privado de 32 bytes que indexa a identidade. |
| WORKER_DISPATCH_INTERVAL_MS, SYNC_CHANGE_RETENTION_DAYS | Intervalo do [worker](worker.md) e retenção do registro de mudanças. |
| MARKET_CATALOG_SYNC_ENABLED, MARKET_CATALOG_BASE_URL | Catálogo de tickers, só no worker. |
| VINTILHA_IMAGE_REPOSITORY, VINTILHA_IMAGE_TAG | Imagens de homologação e produção. |

O cookie `vintilha-visual-privacy` guarda só a preferência de ocultar valores; não é credencial.

## Idioma do provisionamento operacional

`VINTILHA_CLI_LOCALE` aceita `pt-BR` (padrão) ou `en` nos comandos `prod:provision-admin`, `prod:provision`, `dev:provision-admin`, `dev:provision`, `access:provision-admin` e `access:provision`. O Compose encaminha a preferência somente às ferramentas de provisionamento. Ela não muda idioma de usuários, moeda ou regras financeiras. Mensagens apontam campos/requisitos e categorias de falha, sem imprimir entradas ou valores de configuração. Ver [diagnóstico do provisionamento](administracao-e-manutencao.md#diagnóstico-do-provisionamento).

## Open Finance

Não há variável de URL da Polp: o adaptador usa constantes por modo e recusa redirecionamento. Os testes injetam um destino em loopback por código, na cópia descartável. Ver [Open Finance](open-finance.md).

## Migração explícita de produção

`npm run prod:migrate` usa somente `DATABASE_MIGRATIONS_URL`, que o Compose entrega como secret ao serviço opt-in `migrate` da imagem `-tools`. Web e worker não a recebem, e não há fallback para as conexões deles nem migração automática. Veja [migrações](operacao.md#migrações).
