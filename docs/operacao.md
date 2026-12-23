# Operação e produção

Como o serviço é distribuído, atualizado e o que falta para operar com dados reais. Homologação tem [guia próprio](ambiente-homologacao.md); variáveis estão em [configuração](configuracao.md).

## Serviços e distribuição

- O CI (`.github/workflows/ci.yml`) valida e publica no GHCR três imagens com a mesma tag, após push em `main` ou em tag `v*`: web, `-worker` e `-tools`. Pull request só valida o build. Publicar imagem não implanta nada.
- **Produção hoje:** `compose.production.yaml` inicia só a web, com a área financeira bloqueada. PostgreSQL e object storage são externos; não há alternativa local. O worker está no perfil `private-worker`, preparado e bloqueado: não o habilite.
- As flags e as chaves de homologação não são atalho para produção.
- Web e worker usam roles restritas. Migração, criação de contas administrativas e manutenção rodam em processos separados, com credenciais próprias ([administração](administracao-e-manutencao.md)).

## Subir e atualizar a web de produção

Crie `.env.production` no servidor, fora do Git:

```dotenv
APP_URL=https://vintilha.seudominio.com
WEB_BIND_ADDRESS=127.0.0.1
WEB_PORT=3000
VINTILHA_IMAGE_REPOSITORY=ghcr.io/danilo-alm/vintilha
VINTILHA_IMAGE_TAG=sha-<commit>
```

A porta fica em loopback, para um proxy TLS no host. Fixe um `sha-<commit>` publicado, no mesmo commit do checkout. A cada atualização:

1. Faça cópia protegida da configuração e dos dados. Não remova chaves usadas por dados persistidos.
2. Rode `npm run prod:migrate` e só siga se o código de saída for zero.
3. Rode `pull` e `up`:

```sh
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml pull
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml up --detach
```

Com os mesmos parâmetros, use `config` para conferir, `ps` para o estado, `logs --follow web` para os logs e `down` para parar.

## Migrações de produção sob demanda

O serviço `migrate` em `compose.production.yaml` usa a imagem GHCR `${VINTILHA_IMAGE_REPOSITORY}-tools:${VINTILHA_IMAGE_TAG}`, já publicada pelo CI. O perfil `migrations` é opt-in: `pull`/`up` normais não o iniciam e web/worker não dependem dele. Não há imagem operacional adicional, bootstrap de infraestrutura ou provisionamento automático de usuários neste comando.

### Pré-requisitos e credencial

- Checkout e as três imagens na mesma versão publicada, preferencialmente `sha-<commit>`. A tag precisa incluir o runner `dist/homolog-tools/migrate-production.mjs`.
- Docker Engine e Compose com acesso ao GHCR; Node na versão suportada pelo `package.json` para o lançador. Não execute `npm ci`: o lançador só usa módulos nativos e todas as dependências de migração estão na imagem.
- PostgreSQL externo acessível pelo container, com TLS/configuração de conexão exigidos pelo provedor. O operador provisiona previamente as roles `vintilha_migrator`, `vintilha_web` e `vintilha_worker`, com logins/credenciais distintos. Migrator deve poder conectar, criar schemas no banco de destino e administrar os objetos das migrações, sem superuser, `BYPASSRLS` ou `CREATEROLE`; não use a credencial administrativa do provedor. Runtime não deve ser membro de migrator nem ter ownership/DDL. Veja [RLS](rls.md) e [administração](administracao-e-manutencao.md).
- Cópia protegida e procedimento de restauração compatível com a versão anterior, incluindo objetos e chaves quando aplicável. A disponibilidade do comando não constitui aceite de recuperação.

Na raiz do checkout, prepare um arquivo privado **contendo somente a URL PostgreSQL de `vintilha_migrator`**, em uma linha, sem `DATABASE_MIGRATIONS_URL=` ou aspas de arquivo dotenv. Não digite a URL em comandos, argumentos ou histórico de shell. Use um editor seguro ou o gerenciador de segredos adotado na instalação:

```sh
(umask 077; touch .env.production.migrations)
chmod 600 .env.production.migrations
${EDITOR:-vi} .env.production.migrations
```

O arquivo está ignorado pelo Git (`.env.*`). Ele deve ser legível pelo usuário `node` (UID 1000) dentro do container, sem tornar a credencial pública; ajuste ownership/ACL no host ou use um arquivo de secret materializado pelo gerenciador da instalação. Compose local monta secrets por arquivo; não há promessa de armazenamento cifrado pelo Docker. Proteja também backups desse arquivo. Nunca use `chmod 644` como atalho para resolver acesso.

O caminho padrão é `.env.production.migrations`. Para usar um arquivo privado fora do checkout, adicione apenas seu caminho absoluto em `.env.production`:

```dotenv
DATABASE_MIGRATIONS_SECRET_FILE=/caminho/privado/database-migrations-url
```

Mantenha nessa configuração `VINTILHA_IMAGE_REPOSITORY` e `VINTILHA_IMAGE_TAG` conforme a [seção anterior](#subir-e-atualizar-a-web-de-produção). Não coloque a URL de migração em `.env.production`, em `DATABASE_URL`, em `DATABASE_WORKER_URL` ou nos ambientes de web/worker. Somente `migrate` recebe o secret em `/run/secrets/database_migrations_url`. O runner não usa URL do ambiente como fallback, não precisa de KMS/storage e não aceita `migrate-synthetic` como modo de produção.

### Execução e atualização

Na raiz do checkout correspondente à nova tag, com `.env.production` preparado, execute:

```sh
npm run prod:migrate
```

O lançador equivale a:

```sh
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml --profile migrations \
  run --rm --no-deps -T migrate
```

Prefira o lançador, que também suprime diagnósticos brutos do Docker para evitar exposição de segredos. O serviço baixa a imagem `-tools` da tag configurada, força `NODE_ENV=production`, valida a conexão dedicada e a role efetiva, aplica as migrações versionadas e instala/atualiza a fila com os grants existentes. Não inicia web/worker, não precisa do modo sintético e não libera o runtime privado. Não rode duas migrações simultaneamente nem use `up --profile migrations` como fluxo de atualização; o comando operacional é `run --rm`.

Sucesso: código de saída **0** e `Production migrations applied. Private production data remains blocked.` O container é removido ao encerrar, sem serviço permanente. Migrações já registradas não são reaplicadas. Somente após sucesso, atualize os serviços.

Executar as migrações prepara o schema, não autoriza dados financeiros pessoais reais: o [aceite operacional/recuperação](entrega-e-aceite.md) permanece obrigatório.

Falha: código **1** e mensagem sanitizada. Não atualize os serviços. Verifique arquivo/montagem/permissões, tag publicada, acesso Docker/GHCR, conectividade/TLS, role e privilégios com ferramentas operacionais protegidas. Não publique URLs, saídas brutas de banco ou conteúdo de secrets em logs/chats. Nunca tente resolver a falha usando `DATABASE_URL`, credencial administrativa ou flags sintéticas. As migrações SQL e a preparação da fila não constituem uma única transação global; uma falha pode ocorrer após o schema ter avançado. Corrija a causa, avalie compatibilidade/recuperação e repita o mesmo comando; não apague o registro de migrações nem suponha rollback automático.

## Backup e recuperação

Backup/restauração de produção, retenção e recuperação conjunta de banco, objetos e chaves **não estão aceitos como operação pronta**. Um dump do banco não basta. Validar em ambiente limpo a restauração de associações, permissões, objetos e DEKs protegidas antes de habilitar dados reais.

## Indisponibilidade de fornecedor

Falha de brapi, Polp, OpenAI ou Brevo não bloqueia contas, cálculos nem relatórios, e não altera dado registrado pela pessoa. A interface distingue não configurado, falha e ainda não habilitado; serviço ausente nunca aparece como saudável. O estado de cada um está em [conectores](conectores-externos.md).

## Proxy

O proxy da frente entrega HTTPS, protege contra volume bruto e grava o endereço do cliente no cabeçalho informado em `CLIENT_ADDRESS_HEADER` ([limites](limites-de-requisicao.md)).
