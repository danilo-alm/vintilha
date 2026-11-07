# Operação self hosted

Este guia resume o modelo operacional do Vintilha. Os procedimentos locais e de homologação estão em [ambiente de desenvolvimento](ambiente-desenvolvimento.md) e [ambiente de homologação](ambiente-homologacao.md). Não habilitar dados financeiros pessoais reais em produção até cumprir o [gate operacional](entrega-e-aceite.md).

## Serviços e distribuição

- **Desenvolvimento:** Compose com web, worker, PostgreSQL, RustFS e Redis locais. Volumes são persistentes; bootstrap, migrations e provisionamento rodam em processos separados.
- **Homologação:** Compose independente, builds otimizados e serviços/credenciais/chaves separados. Aceita somente dados financeiros pessoais sintéticos; suas flags não classificam os dados inseridos.
- **Produção:** PostgreSQL e object storage externos por configuração. Não exigir containers locais nem fallback automático a valores de desenvolvimento.
- CI constrói e publica imagens da web, do worker e de ferramentas (`-tools`); publicação de imagem não implanta nem atualiza instalações.
- O worker processa agendas, notificações, PDFs e tarefas de mercado autorizadas. Web e worker não dependem de navegador aberto para esses jobs.

URLs e credenciais vêm do ambiente e ficam fora de imagens, código e logs. Consulte [configuração](configuracao.md) antes de alterar variáveis.

## Acesso e credenciais

O beta é fechado, com um administrador da plataforma e contas de participantes provisionadas explicitamente. O admin gerencia acesso e operação, sem tenant financeiro, impersonação ou leitura de dados alheios. Ver [administração](administracao-e-manutencao.md) e [painel administrativo](painel-administrativo.md).

Web e worker usam roles restritas. Migrations, bootstrap e manutenção usam processos e credenciais separados; credenciais administrativas do banco e chaves KMS não chegam ao runtime normal. RLS complementa autorização por tenant; detalhes em [segurança](seguranca-multitenant.md) e [RLS](rls.md).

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

Mantenha nessa configuração `VINTILHA_IMAGE_REPOSITORY` e `VINTILHA_IMAGE_TAG` conforme o [README](../README.md#produção). Não coloque a URL de migração em `.env.production`, em `DATABASE_URL`, em `DATABASE_WORKER_URL` ou nos ambientes de web/worker. Somente `migrate` recebe o secret em `/run/secrets/database_migrations_url`. O runner não usa URL do ambiente como fallback, não precisa de KMS/storage e não aceita `migrate-synthetic` como modo de produção.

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

Sucesso: código de saída **0** e `Production migrations applied. Private production data remains blocked.` O container é removido ao encerrar, sem serviço permanente. Migrações já registradas não são reaplicadas. Somente após sucesso, atualize os serviços:

```sh
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml pull
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml up --detach
```

O worker continua opt-in e bloqueado para produção privada; esses comandos não o habilitam. Executar as migrações prepara o schema, não autoriza dados financeiros pessoais reais: o [aceite operacional/recuperação](entrega-e-aceite.md) permanece obrigatório.

Falha: código **1** e mensagem sanitizada. Não atualize os serviços. Verifique arquivo/montagem/permissões, tag publicada, acesso Docker/GHCR, conectividade/TLS, role e privilégios com ferramentas operacionais protegidas. Não publique URLs, saídas brutas de banco ou conteúdo de secrets em logs/chats. Nunca tente resolver a falha usando `DATABASE_URL`, credencial administrativa ou flags sintéticas. As migrações SQL e a preparação da fila não constituem uma única transação global; uma falha pode ocorrer após o schema ter avançado. Corrija a causa, avalie compatibilidade/recuperação e repita o mesmo comando; não apague o registro de migrações nem suponha rollback automático.

## Dados, arquivos e recuperação

PostgreSQL armazena dados estruturados. Anexos e PDFs privados ficam em object storage S3 compatível e são cifrados antes do upload. Valores financeiros são cifrados conforme D-36; metadados ficam legíveis. O backend autorizado pode decifrar.

Backup/restauração de produção, retenção e recuperação conjunta de banco, objetos e chaves **não estão aceitos como operação pronta**. Um dump do banco não basta. Validar em ambiente limpo a restauração de associações, permissões, objetos e DEKs protegidas antes de habilitar dados reais.

## Conectores e indisponibilidade

- brapi fornece dados públicos de mercado; indisponibilidade não altera cotações registradas pela pessoa.
- Polp/Celcoin tem integração exclusivamente sandbox, selecionada no servidor com prévia/confirmação inicial e sync idempotente. OpenAI não faz chamadas de produto; dados reais continuam bloqueados até o aceite operacional. A indisponibilidade desses serviços não deve bloquear contas, cálculos ou relatórios numéricos locais.
- Adaptador Brevo está disponível no worker, mas nenhum fluxo envia e-mail.
- A interface distingue estado não configurado, falha operacional e funcionalidade ainda não habilitada; não apresentar serviço ausente como saudável.

Integrações permanecem atrás de conectores internos. Consulte os guias de [mercado](dados-de-mercado.md), [Open Finance](open-finance.md), [IA](ia-insights-relatorios.md) e [e-mail](email-transacional.md) antes de configurar um provedor.

## Prontidão de produção

Antes de abrir o produto para dados financeiros pessoais reais, validar KMS/IAM, backup/restauração, monitoração e resposta a falhas, permissões mínimas, isolamento por tenant em web/API/worker/arquivos, política de retenção, atualização/rollback e condições atuais dos provedores. O painel de Operação pode mostrar fatos verificados e pendências; não substitui os testes nem o aceite do operador.
