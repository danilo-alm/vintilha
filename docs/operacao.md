# Operação e produção

Como o serviço é distribuído, instalado e atualizado em um servidor real. Homologação tem [guia próprio](ambiente-homologacao.md); variáveis estão em [configuração](configuracao.md).

## Serviços e distribuição

- O CI (`.github/workflows/ci.yml`) valida e publica no GHCR três imagens com a mesma tag, após push em `main`: web, `-worker` e `-tools`. Pull request só valida o build. Só uma release implanta ([releases](#releases-e-deploy-d-71)).
- `compose.production.yaml` inicia web, worker e o Caddy do Vintilha, com a área financeira ligada (D-69). Com `COMPOSE_PROFILES=bundled`, inicia também PostgreSQL, RustFS e Redis, sem porta publicada; sem isso, o operador fornece o banco e o S3.
- Web e worker usam roles restritas. Migração e criação de contas rodam em containers descartáveis, com credencial própria ([administração](administracao-e-manutencao.md)).

## Instalar no servidor

Pré-requisitos: checkout do repositório, Docker com Compose, Node.js na versão de `package.json`, acesso ao GHCR (`docker login ghcr.io`, porque os pacotes são privados), um proxy com HTTPS e, sem `bundled`, PostgreSQL e um bucket S3 privado. Não rode `npm ci`: os comandos `prod:*` usam só módulos nativos.

**1. Configuração.** Tudo fica em um arquivo, fora do checkout:

```sh
mkdir -p -m 700 ~/.config/vintilha
install -m 600 .env.example ~/.config/vintilha/vintilha.env
```

Preencha a seção "Obrigatórias no servidor". Para outro caminho, defina `VINTILHA_ENV_FILE`. Valor com `$` vai entre aspas simples. Um serviço no próprio servidor é alcançado pelo host `host.docker.internal`, e não por `localhost`, que dentro do container é o próprio container.

**2. Chaves.**

```sh
npm run prod:keys
sudo chown 1000:1000 ~/.config/vintilha/keys/*.bin
```

Cria `kek.bin` e `identity-index.bin` em `keys/`, ao lado do arquivo de configuração. O comando nunca substitui uma chave existente. O `chown` é necessário quando o usuário do servidor não é o UID 1000, que é o do processo nos containers. **Guarde uma cópia das chaves e de `INSTALLATION_ID` fora do servidor**: sem elas os dados não podem ser lidos ([limites](criptografia-e-chaves.md)).

**3. Banco.** Com `bundled`, pule: `prod:migrate` cria as roles e o bucket. A senha de cada role é a da URL dela e vale desde a primeira subida; trocá-la só no arquivo não a troca no banco. Sem `bundled`, crie, com o usuário administrador do PostgreSQL, o banco e três roles de login com senhas distintas: `vintilha_migrator`, `vintilha_web` e `vintilha_worker`. Nenhuma pode ser superusuária nem ter `BYPASSRLS` ou `CREATEROLE`. Só a de migração recebe `CREATE` no banco; as três recebem `CONNECT`. Ver [RLS](rls.md).

**4. Subir e criar as contas.**

```sh
npm run prod:pull
npm run prod:migrate
npm run prod:up
npm run prod:provision-admin
npm run prod:provision
```

Os dois últimos perguntam e-mail, nome e senha no terminal ([administração](administracao-e-manutencao.md#criar-o-administrador)). O cadastro público fica fechado; `REGISTRATION=open` o abre. O Caddy do Vintilha escuta em loopback (`WEB_BIND_ADDRESS`, `WEB_PORT`), para o proxy da frente.

## Comandos

| Comando | Efeito |
| --- | --- |
| `npm run prod:keys` | Cria as chaves, se nenhuma existir |
| `npm run prod:deploy -- <versão>` | Baixa a versão, copia o banco `bundled`, migra, fixa a versão em `vintilha.env` e sobe |
| `npm run prod:pull` | Baixa as imagens da tag configurada |
| `npm run prod:migrate` | Prepara os serviços `bundled` e aplica as migrações |
| `npm run prod:up` / `prod:down` | Sobe e espera ficar saudável / para |
| `npm run prod:status` / `prod:logs` | Estado / logs |
| `npm run prod:provision-admin` / `prod:provision` | Cria a conta administrativa / de uma pessoa, com perguntas no terminal |

Antes de chamar o Docker, o lançador (`scripts/production.mjs`) confere se o arquivo existe, se as variáveis obrigatórias estão preenchidas e se as chaves estão lá. Ele cita nomes, nunca valores.

## Releases e deploy (D-71)

1. Cada push em `main` que passa nos testes atualiza o PR de release do release-please, com a versão e o `CHANGELOG.md` tirados dos Conventional Commits.
2. O merge desse PR cria a tag `v<versão>` e a release no GitHub, publica as imagens com a versão e chama `deploy.yml`. Tudo na mesma execução, porque o que o `GITHUB_TOKEN` cria não dispara outro workflow. Pelo mesmo motivo, o PR de release não roda o CI: os testes rodam depois do merge, antes da tag.
3. O deploy entra na VPS como `vintilha`, põe `/srv/vintilha` na tag e roda `prod:deploy`. O acesso ao GHCR usa o token da execução e é desfeito no fim.

As versões são betas (`0.1.0-beta`, `0.1.0-beta.1`, …), marcadas como pre-release. Antes da 1.0, mudança incompatível não muda a versão maior (`bump-minor-pre-major`): a 1.0 só sai por escolha. Para outra versão, faça um commit em `main` com o rodapé `Release-As: x.y.z`. Para sair das betas, tire `versioning`, `prerelease` e `prerelease-type` de `release-please-config.json`.

Para implantar de novo uma versão publicada, rode o workflow Deploy com a tag. Voltar de versão não desfaz migração: se o schema mudou, restaure também a cópia do banco.

A cópia do banco feita antes de cada deploy fica em `~/.config/vintilha/backups` (as cinco últimas). Está no mesmo disco e não inclui objetos nem chaves: serve para desfazer um deploy, não é backup.

### A VPS

| Item | Valor |
| --- | --- |
| Servidor e usuário | `vps.daniloalm.cc`, usuário `vintilha`, no grupo `docker` |
| Checkout | `/srv/vintilha`, com deploy key somente leitura |
| Configuração | `/home/vintilha/.config/vintilha/vintilha.env` e `keys/` |
| Node.js | `/home/vintilha/.local/node`, ligado em `~/.local/bin` |
| Caminho | Cloudflare → Caddy da borda (repositório `vps`, `edge/sites/vintilha.caddy`) → Caddy do Vintilha em `127.0.0.1:3004` → web |
| Secrets no GitHub | `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_HOST_FINGERPRINT` |

## Migrações

O serviço `migrate` usa a imagem `-tools` e é opt-in: `prod:up` não o inicia. Só ele recebe `DATABASE_MIGRATIONS_URL`, como secret em `/run/secrets/database_migrations_url`, sem fallback para outra conexão. Ele confere a role efetiva, aplica as migrações versionadas e instala a fila. Migrações já registradas não são reaplicadas. Não rode duas ao mesmo tempo.

Em falha, o código de saída é **1** e a mensagem é sanitizada, porque a saída do Docker e do banco pode trazer credenciais. Não atualize os serviços: verifique tag publicada, acesso ao GHCR, conectividade, TLS e privilégios da role. As migrações SQL e a preparação da fila não são uma transação única; uma falha pode ocorrer com o schema já avançado. Corrija a causa e repita o comando, sem apagar o registro de migrações.

## Backup e recuperação

Backup/restauração de produção, retenção e recuperação conjunta de banco, objetos e chaves **não estão aceitos como operação pronta**. Um dump do banco não basta. Copie juntos o banco, os objetos, `vintilha.env` e, em lugar separado, as chaves. Valide em ambiente limpo a restauração de associações, permissões, objetos e DEKs protegidas antes de depender dela.

## Indisponibilidade de fornecedor

Falha de brapi, Polp ou Brevo não bloqueia contas, cálculos nem relatórios, e não altera dado registrado pela pessoa. A interface distingue não configurado, falha e ainda não habilitado; serviço ausente nunca aparece como saudável. O estado de cada um está em [conectores](conectores-externos.md).

## Proxy

O proxy da frente entrega HTTPS, protege contra volume bruto e sobrescreve `X-Forwarded-For` com o endereço do cliente. O Caddy do Vintilha (`docker/caddy/Caddyfile`) recebe HTTP desse proxy e grava o endereço em `X-Real-IP`; com isso, use `CLIENT_ADDRESS_HEADER=x-real-ip` ([limites](limites-de-requisicao.md)).
