# Configuração e ambientes

O Compose de desenvolvimento inicia PostgreSQL, RustFS, Redis, web e worker, com volumes persistentes e bootstrap/migrations separados dos runtimes. O worker usa `DATABASE_WORKER_URL` restrita e `WORKER_DISPATCH_INTERVAL_MS` (padrão 60.000 ms); sua configuração fica em arquivo privado separado.

O Compose de homologação usa builds otimizados e infraestrutura própria. `VINTILHA_HOMOLOGATION=true` junto de `VINTILHA_SYNTHETIC_DATABASE=true` permite o runtime privado da web/worker e KEK local. Essas flags não selecionam o build nem detectam se os dados inseridos são reais. O Compose normal de produção não recebe essa exceção. Ver [ambiente de homologação](ambiente-homologacao.md).

`INSTALLATION_ID` é UUID estável e `AUTH_INDEX_KEY_PATH` aponta uma chave independente de lookup de identidade (32 bytes, arquivo privado). A web recusa URLs administrativas preenchidas. Migrations e manutenção usam processos/credenciais separados; provisionamento de usuários está disponível nos ambientes local e homologação conforme seus runbooks.

O fluxo atual de desenvolvimento persistente usa o wrapper `scripts/development.mjs` (`npm run dev:up`, `dev:watch`, `dev:down`, `dev:status`), que valida a configuração pública e prepara `.secrets/development` antes de invocar Compose. O `.env.example` contém valores públicos locais e contratos documentais; não coloque nele credenciais ou chaves. Compose recebe os arquivos privados específicos de cada serviço a partir daquela pasta, sem um `env_file` de segredos compartilhado.

A instalação do servidor de homologação reutiliza esse gerador em [.secrets/homolog](ambiente-homologacao.md), com `compose.homolog.yaml`, projeto Compose e volumes independentes. Seus parâmetros públicos ficam em `.env.homolog` (copiados de `homolog.env.example`); suas credenciais e chaves continuam fora do Git.

O wrapper passa `--env-file /dev/null` para desabilitar a interpolação automática do `.env` pelo Compose e fornece apenas as configurações públicas validadas. Se alterar endereço/porta, ajuste `APP_URL` para coincidir com a origem do navegador. Alterações de ambiente exigem recriar o serviço; Compose Watch não recarrega ambiente. `scripts/development.mjs` também verifica volumes existentes antes de preparar arquivos: se a configuração ou chaves originais estiverem ausentes, interrompe a inicialização em vez de gerar novas chaves para dados persistidos.

O [.env.example](../.env.example) lista parâmetros públicos e contratos de infraestrutura. `DEV_POSTGRES_*`, `DEV_OBJECT_STORAGE_*` e portas RustFS definem os parâmetros do ambiente local. Credenciais são geradas em arquivos privados específicos por serviço, sem inserir valores no exemplo. Configurações de cada integração estão nos respectivos guias.

O cookie `vintilha-visual-privacy` guarda a preferência de exibição `hidden`/`visible` e é lido no servidor para a apresentação inicial. Não é credencial nem prova de acesso; detalhes de interface estão em [I18n e responsividade](interface-i18n.md).

## Princípios

- URLs de conexão, endpoints, buckets e credenciais vêm de `.env`/variáveis de ambiente. O deploy pode injetar essas mesmas variáveis; não manter outro conjunto de URLs hardcoded no código.
- Preferências de negócio, idioma e dados do usuário não são configuração de infraestrutura; pertencem à persistência autorizada.
- `.env` real não é versionado nem entregue ao navegador. Não usar prefixos públicos do Next.js para segredos.
- Validar configuração no servidor com Zod e produzir erros sanitizados, sem imprimir DSNs, senhas ou chaves.
- A aplicação não detecta “Supabase” ou “RustFS” no domínio. O adaptador recebe configuração S3/PostgreSQL e valida capacidades necessárias.
- Uma configuração externa de produção não depende de Postgres ou RustFS locais ativos.
- Fornecer a cada processo somente sua configuração. Arquivos/variáveis de migração e manutenção não ficam acessíveis a web/worker; não injetar um arquivo operacional completo em todos os containers.

## Banco e fila

| Variável | Finalidade |
| --- | --- |
| DATABASE_URL | Conexão PostgreSQL da aplicação web e repositórios. |
| DATABASE_WORKER_URL | Conexão opcional dedicada ao worker/fila; se ausente, usa DATABASE_URL. |
| DATABASE_MIGRATIONS_URL | Conexão administrativa de schema, exigida explicitamente pelo processo de migração e ausente de web/worker. Sem fallback para DATABASE_URL. |
| DATABASE_ADMIN_URL | Conexão de manutenção, exigida pela ferramenta operacional que precisar dela e ausente de web/worker. Não usada no tráfego normal nem como fallback. |

São URLs PostgreSQL completas. Copiar do serviço contratado as credenciais, host, parâmetros TLS e modo de conexão apropriados. Nunca substituir ausência de configuração de produção por uma URL local silenciosamente.

Supabase distingue conexão direta, session pooling e transaction pooling. Processos persistentes, migrações e recursos dependentes de sessão devem usar conexões compatíveis; validar limites e acesso de rede no ambiente real. `LISTEN/NOTIFY` opcional do pg-boss não funciona com pooling por transação. [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits), [pg-boss](https://pgboss.io/api/workers)

`DATABASE_URL` usa role restrita, sujeita a RLS, sem ownership das tabelas, superusuário, BYPASSRLS ou capacidade de assumir roles administrativas. Uma conexão dedicada do worker preserva essas restrições no domínio; permissões necessárias no schema da fila serão validadas separadamente.

As variáveis de migração/manutenção podem estar ausentes durante a execução normal, mas a ferramenta correspondente exige sua configuração própria. Não elevar a role da aplicação para preencher essa ausência. Segregar arquivos de ambiente e injeção por processo conforme [administração e manutenção](administracao-e-manutencao.md). Roles, grants e políticas RLS aplicáveis estão descritos no [guia de RLS](rls.md).

## Object storage

| Variável | Finalidade |
| --- | --- |
| OBJECT_STORAGE_ENDPOINT | URL do serviço S3, local RustFS ou externo. |
| OBJECT_STORAGE_REGION | Região exigida pelo serviço. |
| OBJECT_STORAGE_BUCKET | Bucket privado de documentos da aplicação. |
| OBJECT_STORAGE_ACCESS_KEY_ID | Identificador de credencial S3 de servidor. |
| OBJECT_STORAGE_SECRET_ACCESS_KEY | Segredo S3 de servidor. |
| OBJECT_STORAGE_FORCE_PATH_STYLE | Estilo de endereçamento requerido pelo endpoint, validado como booleano. |

Uma URL isolada não contém necessariamente os parâmetros de autenticação S3; endpoint e demais valores são fornecidos pelo mesmo `.env`. Não embutir usuário/senha em URLs públicas de arquivos.

O adaptador S3 utiliza AWS SDK for JavaScript v3. RustFS é o serviço local escolhido; Supabase Storage é uma opção externa com endpoint S3 e chaves próprias. Validar o conjunto efetivamente usado de operações, limites e comportamento, sem assumir compatibilidade com toda extensão AWS. [RustFS: SDKs](https://docs.rustfs.com/en/developer/sdk), [Supabase: S3](https://supabase.com/docs/guides/storage/s3/authentication)

No Supabase, as access keys S3 de servidor documentadas têm alcance amplo e ignoram RLS. O adaptador e a aplicação precisam impor autorização de tenant; políticas do bucket ou prefixo de objeto não substituem essa verificação. [Autenticação S3](https://supabase.com/docs/guides/storage/s3/authentication)

## Outros parâmetros iniciais

| Variável | Finalidade |
| --- | --- |
| APP_URL | Origem da aplicação, usada pelo bootstrap de autenticação e construção controlada de links. |
| VINTILHA_HOMOLOGATION | `true` somente no Compose separado, acompanhado de `VINTILHA_SYNTHETIC_DATABASE=true`; libera o runtime privado otimizado de web/worker e a KEK local, sem escolher o target de build ou classificar os dados. |
| AUTH_SECRET | Segredo da autenticação, mapeado ao adaptador Better Auth. |
| AI_ENABLED | Habilitação explícita da integração inicial com IA. |
| OPENAI_API_KEY | Chave própria, somente no servidor. |
| OPENAI_MODEL | Modelo a escolher; sem seleção implícita na documentação. |
| POLP_MODE | `sandbox` (padrão) ou `production`, com seleção apenas no bootstrap. Valores diferentes falham com erro sanitizado. `production` é reconhecido, mas permanece bloqueado até aceite operacional/recuperação, inclusive fora de desenvolvimento. Não depende de `NODE_ENV`. |
| POLP_SANDBOX_CLIENT_ID, POLP_SANDBOX_CLIENT_SECRET | Credenciais exclusivas do sandbox, lidas por web/worker. Se qualquer uma faltar, o conector fica não configurado e os módulos locais continuam utilizáveis. |
| POLP_PRODUCTION_CLIENT_ID, POLP_PRODUCTION_CLIENT_SECRET | Nomes reservados para produção, isolados do sandbox. Não são usados como fallback; não configurar antes dos gates de produção. |
| MARKET_DATA_PROVIDER | Seleção do adaptador de mercado registrado; valor inicial `brapi`. Não aceita URL/código arbitrário como implementação. |
| EMAIL_PROVIDER, BREVO_API_KEY, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME, EMAIL_REPLY_TO, BREVO_API_BASE_URL | [E-mail transacional](email-transacional.md#configuração). Somente no worker; a web recusa iniciar com `BREVO_API_KEY`. |
| BRAPI_API_TOKEN | Token da brapi, somente na web, nunca na URL nem no navegador. Vazio = mercado não configurado: ações de mercado mostram "Serviço indisponível", sem impedir cadastro de posições/proventos manuais. |
| BRAPI_API_BASE_URL, BRAPI_HISTORY_RANGE, BRAPI_MAX_CONCURRENCY, MARKET_QUOTE_TTL_SECONDS | Endereço (HTTP só em loopback), janela histórica do plano, simultaneidade e validade da cotação. Ver [dados de mercado](dados-de-mercado.md#configuração). |
| REDIS_URL | Opcional: primeira camada do cache de mercado, só com dados públicos. Sem ela, o PostgreSQL atende. Fora do Compose de desenvolvimento, `rediss://` com autenticação. |

IDs de conexão autorizada e vínculo com tenant são dados da aplicação, não uma lista global hardcoded no cliente. Contas diferentes não compartilham vínculos privados por usarem o mesmo provedor.

Credenciais reais não são necessárias para a fundação visual. Não criar algoritmo próprio, chave mestra padrão ou flag que permita persistência privada sem criptografia. Os parâmetros documentais do modelo aprovado estão abaixo.

## Criptografia e Google Cloud KMS

Modelo: [AES-256-GCM e envelope](criptografia-e-chaves.md), com Google Cloud KMS em produção e KeyProvider substituível. Nomes abaixo são contrato documental, não uma configuração já funcional.

| Variável | Finalidade |
| --- | --- |
| ENCRYPTION_KEY_PROVIDER | Adaptador registrado: `gcp-kms` em produção; `local` em desenvolvimento ou na homologação sintética explicitamente marcada. |
| GCP_KMS_KEY_NAME | Recurso CryptoKey completo: `projects/<project>/locations/<location>/keyRings/<ring>/cryptoKeys/<key>`. É referência, não chave em claro. |
| GOOGLE_APPLICATION_CREDENTIALS | Opcional: caminho de configuração ADC/federação ou credencial montada quando exigida pelo ambiente. Omitir quando a identidade vinculada fornecer ADC. Nunca colocar JSON de credencial na variável. |
| LOCAL_KEK_PATH | Caminho de arquivo restrito e montado com chave de proteção local. Obrigatório para adaptador local; só é permitido em desenvolvimento ou no runtime privado de homologação explicitamente habilitado. |

Produção deve rejeitar provedor local, recurso KMS ausente ou configuração inválida. Usar identidade de execução via ADC, preferindo conta de serviço vinculada no Google Cloud ou federação quando a aplicação estiver fora dele. Configuração e referências podem vir de `.env`/ambiente; KEK de produção permanece no KMS. [Google ADC](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc)

No desenvolvimento, chaves locais são geradas em `.secrets/development` pelo fluxo de preparação e permanecem fora do versionamento. Não copie essa pasta entre instalações nem a remova enquanto os volumes correspondentes forem necessários. Produção usa Google Cloud KMS; o procedimento operacional de identidade, IAM, recuperação e rotação ainda precisa ser validado e não está implementado como equivalente automático ao preparador local.

O Compose normal de produção rejeita o provedor local e bloqueia web/worker privados. A exceção de homologação é restrita ao Compose separado e exige `VINTILHA_HOMOLOGATION=true` junto com `VINTILHA_SYNTHETIC_DATABASE=true`; isso libera o runtime privado com KEK local, mas as flags não verificam se os dados digitados são inventados. O Compose escolhe os targets otimizados e, por isso, `NODE_ENV=production`.

## Produção e desenvolvimento

- Desenvolvimento local: usar `npm run dev:*` para que o wrapper prepare e confira configuração/credenciais; PostgreSQL e RustFS locais recebem identidades separadas. Usar somente dados sintéticos enquanto o aceite operacional/recuperação estiver pendente.
- Produção: fornecer URLs e credenciais dos serviços externos. Manter os mesmos contratos de repositório e storage usados localmente.
- Autenticação permanece Better Auth; contratar banco/storage Supabase não habilita automaticamente outros produtos do fornecedor.
- O processo de provisionar banco, schema, bucket e permissões será documentado na implementação; não presumir criação automática com uma chave irrestrita.
- Proteger o arquivo `.env` e o ambiente do processo; o formato de configuração não é um mecanismo de criptografia dos dados nem uma solução final de gestão de chaves.


## Idioma do provisionamento operacional

`VINTILHA_CLI_LOCALE` aceita `pt-BR` (padrão) ou `en` nos comandos `dev:provision-admin`, `dev:provision`, `access:provision-admin` e `access:provision`. O Compose encaminha a preferência somente às ferramentas de provisionamento. Ela não muda idioma de usuários, moeda ou regras financeiras. Mensagens apontam campos/requisitos e categorias de falha, sem imprimir entradas ou valores de configuração. Ver [diagnóstico do provisionamento](administracao-e-manutencao.md#diagnóstico-do-provisionamento).


### Open Finance sintético

Não há `POLP_BASE_URL`: o adaptador resolve constantes oficiais por modo e recusa redirecionamentos HTTP. Nunca escolha ambiente por parâmetro HTTP ou preferência da pessoa. O Compose carrega o `.env` operacional existente; não versionar credenciais. Sem as duas credenciais sandbox, as demais funções permanecem acessíveis. O modo `production` permanece recusado pelo bootstrap, mesmo que suas credenciais existam.

A migration `0018_open_finance.sql` deve ser aplicada pelo processo separado de migração. Depois, `/app/connections` inicia consentimentos sandbox. Use somente CPF fictício; ele passa pela requisição ao provedor e não é persistido, auditado, enfileirado nem usado como identificador local. A pessoa seleciona os produtos, revisa a prévia e confirma antes de gravar entidades financeiras locais. O worker habilita sincronização somente para vínculos confirmados; sem credenciais, não agenda chamadas Polp.

Testes injetam o transporte por código. A cópia descartável de fonte E2E recebe um destino loopback verificado pelo harness; o runtime distribuído não aceita URL Polp por ambiente. Nenhuma suíte usa a Polp, Celcoin ou bancos reais.

## Migração explícita de produção

`npm run prod:migrate` usa somente o secret `DATABASE_MIGRATIONS_URL` (arquivo de URL pura, padrão `.env.production.migrations`) no serviço opt-in `migrate` da imagem `-tools`. `DATABASE_MIGRATIONS_SECRET_FILE` em `.env.production` permite configurar o caminho privado; não contém a credencial. Não há fallback para conexões de runtime/manutenção nem migração automática no Compose. Veja [pré-requisitos, configuração e falhas](operacao-self-hosted.md#migrações-de-produção-sob-demanda). Produção financeira privada permanece bloqueada.
