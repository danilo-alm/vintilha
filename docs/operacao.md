# Operação e produção

Como o serviço é distribuído, instalado e atualizado em um servidor real. Homologação tem [guia próprio](ambiente-homologacao.md); variáveis estão em [configuração](configuracao.md).

## Serviços e distribuição

- O CI (`.github/workflows/ci.yml`) valida e publica no GHCR quatro imagens com a mesma tag, após push em `main`: web, `-worker`, `-tools` e `-backup`. Pull request só valida o build. Só uma release implanta ([releases](#releases-e-deploy-d-71)).
- `compose.production.yaml` inicia web, worker e o Caddy do Vintilha, com a área financeira ligada (D-69). Com `COMPOSE_PROFILES=bundled`, inicia também PostgreSQL, Garage e Redis, que só a rede do Compose alcança, com exceção da [porta local do PostgreSQL](#acesso-ao-banco); sem isso, o operador fornece o banco e o S3.
- Web e worker usam roles restritas. Preparação do banco, migração e criação de contas rodam em containers descartáveis, com credencial própria ([administração](administracao-e-manutencao.md)).

## Instalar

A instalação é a mesma no seu computador e em um servidor. Pré-requisitos: checkout do repositório, Docker com Compose, OpenSSL, acesso ao GHCR (`docker login ghcr.io`, porque os pacotes são privados), um proxy com HTTPS no servidor e, sem `bundled`, PostgreSQL e um bucket S3 privado. O servidor não precisa de Node.js nem de pnpm (D-102).

**1. Configuração e chaves.** Tudo fica em um diretório, fora do checkout, gerado por `scripts/new-env.sh` (D-91):

```sh
scripts/new-env.sh ~/.config/vintilha https://seu.dominio
```

Sem o endereço, vale `http://localhost:3000`, para o próprio computador. O script cria, sem nunca substituir um arquivo existente:

| Arquivo | Conteúdo |
| --- | --- |
| `vintilha.env` | Cópia de `.env.example` com o endereço, as senhas e o `INSTALLATION_ID` preenchidos |
| `keys/kek.bin` | Chave que protege os valores, anexos e PDFs |
| `keys/identity-index.bin` | Chave que localiza as contas de acesso |

**Guarde uma cópia do diretório fora da máquina**: sem ele os dados não podem ser lidos ([limites](criptografia-e-chaves.md)). Em Linux, os containers leem as chaves como UID 1000; se o seu usuário for outro, rode `sudo chown 1000:1000 ~/.config/vintilha/keys/*.bin`.

Em outro diretório, passe o `vintilha.env` dele em `--env-file`; o script já grava ali, em `VINTILHA_CONFIG_DIR`, onde estão as chaves. Valor com `$` vai entre aspas simples. Um serviço na própria máquina é alcançado pelo host `host.docker.internal`, e não por `localhost`, que dentro do container é o próprio container.

**2. Banco.** Com `bundled`, pule: a primeira subida cria as roles, com as senhas `POSTGRES_*_PASSWORD`, e o Garage cria o bucket e a chave, com os valores de `OBJECT_STORAGE_*`. Trocar uma senha só no arquivo não a troca no banco: a subida termina com erro. Sem `bundled`, crie, com o usuário administrador do PostgreSQL, o banco e três roles de login com senhas distintas: `vintilha_migrator`, `vintilha_web` e `vintilha_worker`. Nenhuma pode ser superusuária nem ter `BYPASSRLS` ou `CREATEROLE`. Só a de migração recebe `CREATE` no banco; as três recebem `CONNECT`. Preencha `DATABASE_URL`, `DATABASE_WORKER_URL` e `DATABASE_MIGRATIONS_URL`. Ver [RLS](rls.md).

**3. Subir e criar as contas.**

```sh
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env up -d --wait
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm provision-admin
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm provision-user
```

Os dois últimos perguntam e-mail, nome e senha no terminal ([administração](administracao-e-manutencao.md#criar-o-administrador)). O cadastro público fica fechado; `REGISTRATION=open` o abre. O Caddy do Vintilha escuta em loopback (`WEB_BIND_ADDRESS`, `WEB_PORT`), para o proxy da frente.

## Comandos

Todos começam com `docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env`, no checkout:

| Final do comando | Efeito |
| --- | --- |
| `up -d --wait` | Baixa as imagens que faltam, prepara o banco, migra, sobe e espera ficar saudável. Pode ser repetido |
| `pull` | Baixa de novo as imagens da tag configurada |
| `down` | Para, sem apagar dados |
| `ps -a` / `logs -f --tail 100` | Estado / logs |
| `run --rm migrate` | Só migra, preparando o banco se for a primeira vez, sem trocar web e worker |
| `run --rm backup run` | Faz um [backup](#backup-e-recuperação) agora; aceita também `fetch <objeto>` e `restore-storage` |
| `run --rm provision-admin` / `run --rm provision-user` | Cria a conta administrativa / de uma pessoa, com perguntas no terminal |

Variável obrigatória vazia faz qualquer comando parar e citar o nome dela. Chave ausente em `keys/` impede a criação do container, em vez de virar um diretório vazio. Uma variável exportada no terminal prevalece sobre o arquivo.

## Acesso ao banco

Com `bundled`, o PostgreSQL escuta em `127.0.0.1:5434` da máquina (`POSTGRES_HOST_PORT` muda a porta). O endereço é fixo no Compose: a porta não fica acessível pela internet nem pela rede. Todo usuário e processo da máquina alcança a porta, e a senha continua exigida. Na própria máquina:

```sh
psql -h 127.0.0.1 -p 5434 -U postgres vintilha
```

De outra máquina, só por túnel SSH; o psql ou o DBeaver conecta em `localhost:5434`:

```sh
ssh -N -L 5434:127.0.0.1:5434 usuario@seu.servidor
```

O usuário `postgres` (senha em `POSTGRES_PASSWORD`) ignora a RLS e vê todos os espaços; valores financeiros aparecem cifrados (D-36). Web e worker seguem pela rede do Compose, em `postgres:5432`.

## Arquivos no Garage

Com `bundled`, o serviço `garage` guarda anexos e PDFs, já cifrados pelo Vintilha, no volume `garage_data`. É um nó só, sem réplica, então o [backup no R2](#backup-e-recuperação) é a única segunda cópia. Só a rede do Compose o alcança, em `http://garage:3900`, região `us-east-1`. Esses são os valores padrão: com `bundled`, deixe `OBJECT_STORAGE_ENDPOINT` e `OBJECT_STORAGE_REGION` vazios. A configuração está em [`docker/garage/garage.toml`](../docker/garage/garage.toml).

- `OBJECT_STORAGE_SECRET_ACCESS_KEY` precisa ter 64 hexadecimais (`openssl rand -hex 32`), porque também é o segredo de RPC do Garage. O RPC só atende dentro do próprio container.
- Para ver o estado: `docker exec vintilha-garage-1 /garage status` ou `/garage bucket info <bucket>`.
- A versão da imagem é fixa. Leia as notas do Garage e faça um backup antes de trocá-la: algumas versões migram os metadados sem volta. O backup copia os objetos pela API S3 e não depende desse formato.

## Releases e deploy (D-71)

1. Cada PR que entra na `main` e passa nos testes atualiza o PR de release do release-please, com a versão e o `CHANGELOG.md` tirados dos Conventional Commits.
2. O merge desse PR cria a tag `v<versão>` e a release no GitHub, publica as imagens com a versão e chama `deploy.yml`. Tudo na mesma execução, porque o que o `GITHUB_TOKEN` cria não dispara outro workflow. Pelo mesmo motivo, o PR de release não roda o CI: os testes rodam depois do merge, antes da tag.
3. O deploy entra na VPS como `vintilha`, põe `/srv/vintilha` na tag e roda `scripts/deploy.sh <versão>`: baixa as imagens, copia o banco `bundled`, migra, fixa `VINTILHA_IMAGE_TAG` em `vintilha.env`, sobe e recarrega o Caddy. Se algo falhar até a migração, a versão no ar não é trocada. O acesso ao GHCR usa o token da execução e é desfeito no fim.

As versões são betas (`0.1.0-beta`, `0.1.0-beta.1`, …), marcadas como pre-release. Antes da 1.0, mudança incompatível não muda a versão maior (`bump-minor-pre-major`): a 1.0 só sai por escolha. Para outra versão, faça o merge de um PR cujo commit de squash tenha o rodapé `Release-As: x.y.z`. Para sair das betas, tire `versioning`, `prerelease` e `prerelease-type` de `release-please-config.json`.

Para implantar de novo uma versão publicada, rode o workflow Deploy com a tag. Só servem versões que já têm `scripts/deploy.sh`. Voltar de versão não desfaz migração: se o schema mudou, restaure também a cópia do banco.

A cópia do banco feita antes de cada deploy fica em `~/.config/vintilha/backups` (as cinco últimas). Está no mesmo disco e não inclui objetos nem chaves: serve para desfazer um deploy, não é [backup](#backup-e-recuperação).

### A VPS

A instalação anterior foi apagada, e o servidor sobe do zero (Danilo, 28/12/2026). Depois que a mudança da D-102 estiver na `main` e antes do próximo deploy, gere a configuração no servidor, como `vintilha`. O checkout precisa estar na `main`, porque o `new-env.sh` das versões antigas cria outro formato:

```sh
cd /srv/vintilha
git fetch origin main && git checkout --detach FETCH_HEAD
scripts/new-env.sh ~/.config/vintilha https://vintilha.com
sed -i 's/^WEB_PORT=.*/WEB_PORT=3004/; s/^CLIENT_ADDRESS_HEADER=.*/CLIENT_ADDRESS_HEADER=x-real-ip/' ~/.config/vintilha/vintilha.env
```

Rode o `chown` das chaves, se ele pedir, e preencha de novo o que for usar: `BRAPI_API_TOKEN` e as variáveis do [backup](#ligar-o-backup).

O script para se achar um `vintilha.env` ou chaves antigos. Eles só servem aos dados apagados e aos backups deles: guarde-os em outro lugar antes de repetir. Volumes antigos (`docker volume ls`) também precisam ter saído, porque guardam as senhas antigas. Sem a configuração, o deploy para antes de baixar imagens. As contas são criadas depois dele.

| Item | Valor |
| --- | --- |
| Servidor e usuário | `vps.daniloalm.cc`, usuário `vintilha`, no grupo `docker` |
| Checkout | `/srv/vintilha`, com deploy key somente leitura |
| Configuração | `/home/vintilha/.config/vintilha/vintilha.env` e `keys/` |
| Caminho | Cloudflare → Caddy da borda (repositório `vps`, `edge/sites/vintilha.caddy`) → Caddy do Vintilha em `127.0.0.1:3004` → web |
| Endereço e porta | `APP_URL=https://vintilha.com` e `WEB_PORT=3004` em `vintilha.env` |
| Secrets no GitHub | `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_HOST_FINGERPRINT` |

## Atualização de dependências (D-97)

O Dependabot (`.github/dependabot.yml`) abre PRs para a `main`:

- **Segurança:** um PR por alerta, assim que a falha é publicada.
- **Versões:** toda segunda-feira às 6h, para os pacotes da raiz, de `tools/homolog-runtime`, de `tools/worker-runtime` e de `mobile`, as imagens do Dockerfile e do Compose e as GitHub Actions. Versão publicada há menos de 3 dias (7 para versões maiores de pacotes) espera a rodada seguinte.
- **Agrupamento:** versões menores e correções de cada projeto vêm em um PR. Versões maiores vêm uma por PR, exceto pacotes que só funcionam juntos. Dockerfile e Compose vêm no mesmo PR, porque o `pg_dump` do backup acompanha o banco.
- **Trocados à mão:** a versão maior do Node.js (só LTS: `Dockerfile`, `.nvmrc`, `@types/node` e o `target` de `scripts/build-*.mjs`), a do PostgreSQL (exige migrar os volumes) e, no aplicativo, o que o Expo fixa (`pnpm expo install --fix`). TypeScript 7 e ESLint 10 esperam o suporte dos plugins de lint.

Os PRs usam `chore(deps)`, que não gera versão. Antes do merge, rode aqui os E2E pertinentes, que o CI não roda. Se a atualização corrige algo que a pessoa percebe ou uma falha de segurança em produção, troque o tipo no título para `fix(deps)`, para entrar em uma versão.

## Migrações

O serviço `migrate` usa a imagem `-tools` e roda a cada `up`, depois da preparação do banco e antes de web e worker, que só iniciam se ele terminar bem. Só ele e as ferramentas de contas recebem `DATABASE_MIGRATIONS_URL`, sem fallback para outra conexão. Ele confere a role efetiva, aplica as migrações versionadas e instala a fila. Migrações já registradas não são reaplicadas. Não rode duas ao mesmo tempo.

O `up` troca os containers antes de migrar: se a migração falhar, web e worker ficam parados até a correção. Para atualizar sem esse risco, rode antes `run --rm migrate`, como faz `scripts/deploy.sh`.

Em falha, o código de saída é **1** e a mensagem de `logs migrate` ou `logs database-bootstrap` é sanitizada. Verifique tag publicada, acesso ao GHCR, conectividade, TLS e privilégios da role. As migrações SQL e a preparação da fila não são uma transação única; uma falha pode ocorrer com o schema já avançado. Corrija a causa e repita o comando, sem apagar o registro de migrações.

## Backup e recuperação

O serviço `backup` do Compose de produção (imagem `-backup`) roda todo dia às **3h de Brasília** e envia ao Cloudflare R2 (D-85). Quem o liga é o profile: `COMPOSE_PROFILES=bundled,backup`. Ele só copia o PostgreSQL `bundled`; banco externo usa o backup do próprio fornecedor. A imagem parte do Alpine e recebe do PostgreSQL só o `pg_dump`, na mesma versão do servidor.

| O quê | No bucket | Retenção |
| --- | --- | --- |
| Banco inteiro, cifrado com [age](https://age-encryption.org) | `postgres/daily/vintilha-<AAAA-MM-DD>T<HHMM>.dump.age` | 30 dias |
| Cópia do dump do dia 1 | `postgres/monthly/` | 365 dias |
| Anexos e PDFs, que o Vintilha já grava cifrados | `storage/` | sem expiração |

- O dump vai do `pg_dump` ao R2 sem passar pelo disco e só recebe o nome final se terminar bem.
- Ele é cifrado porque nomes, datas e descrições são legíveis no banco (D-36). O servidor só tem a chave pública: quem o invadir não abre os backups antigos.
- A retenção é das regras de ciclo de vida do bucket, não do script. Anexo apagado no Vintilha continua em `storage/`.
- **Ficam fora do backup, de propósito:** `kek.bin`, `identity-index.bin` e `vintilha.env`. Sem `kek.bin` os valores restaurados são ilegíveis. Guarde os três e a chave privada do age no gerenciador de senhas.
- Sem `BACKUP_HEALTHCHECK_URL`, uma falha só aparece no log (`logs backup`). Com ela, o Healthchecks.io avisa quando o backup falha ou não roda.

### Ligar o backup

1. No R2, crie o bucket privado `vintilha-backups` com duas regras de ciclo de vida: `postgres/daily/` expira em 30 dias e `postgres/monthly/` em 365.
2. Crie um token de API do R2 com permissão "Object Read & Write" restrita a esse bucket.
3. Na sua máquina, rode `age-keygen -o vintilha-backup.key` e guarde o arquivo no gerenciador de senhas. No servidor entra só a chave pública (`age1…`).
4. Em `vintilha.env`, preencha `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e `BACKUP_AGE_RECIPIENT`, e use `COMPOSE_PROFILES=bundled,backup`.
5. Rode `up -d --wait` ([comandos](#comandos)).
6. Rode `run --rm backup run` para fazer o primeiro na hora e conferir o R2. Se faltar variável, ele para e cita o nome.

### Restaurar

Substitui o banco inteiro. Em servidor novo, instale antes com as **mesmas** chaves e o mesmo `INSTALLATION_ID`, até `run --rm migrate`, que cria as roles. Primeiro, da sua máquina, baixe o dump e confira que a chave o abre:

```sh
ssh vintilha@vps.daniloalm.cc 'cd /srv/vintilha && docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm -T backup fetch postgres/daily/<arquivo>' > vintilha.dump.age
age --decrypt -i vintilha-backup.key vintilha.dump.age | head -c 5   # PGDMP
```

Só então, no servidor, pare tudo que usa o banco e recrie-o vazio:

```sh
docker stop vintilha-web-1 vintilha-worker-1 vintilha-backup-1
docker exec vintilha-postgres-1 dropdb -U postgres vintilha
docker exec vintilha-postgres-1 createdb -U postgres vintilha
```

Da sua máquina, para a chave privada não passar pelo servidor:

```sh
age --decrypt -i vintilha-backup.key vintilha.dump.age |
  ssh vintilha@vps.daniloalm.cc 'docker exec -i vintilha-postgres-1 pg_restore -U postgres -d vintilha --exit-on-error --single-transaction'
```

De volta ao servidor, traga os anexos e suba, o que também reaplica as permissões do banco:

```sh
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm backup restore-storage
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env up -d --wait
```

### Ensaiar

```sh
pnpm backup:rehearse
```

Leva menos de um minuto e não usa conta do R2: sobe o PostgreSQL e o Garage de `compose.production.yaml` em um projeto descartável, com um segundo Garage no papel do R2. Faz o backup, apaga os dois volumes, restaura e compara banco, permissões, RLS e arquivos. Rode depois de mudar a imagem do PostgreSQL, a do Garage ou o script de backup. Ele não confere o token nem as regras do bucket reais.

O procedimento foi ensaiado só com dados sintéticos. O gate para dados de outras pessoas segue aberto até um ensaio com chaves e contas em ambiente limpo ([aceite](entrega-e-aceite.md)).

## Indisponibilidade de fornecedor

Falha de brapi, Pluggy ou Brevo não bloqueia contas, cálculos nem relatórios, e não altera dado registrado pela pessoa. A interface distingue não configurado, falha e ainda não habilitado; serviço ausente nunca aparece como saudável. O estado de cada um está em [conectores](conectores-externos.md).

## Proxy

O proxy da frente entrega HTTPS, protege contra volume bruto e sobrescreve `X-Forwarded-For` com o endereço do cliente. O Caddy do Vintilha (`docker/caddy/Caddyfile`) recebe HTTP desse proxy e grava o endereço em `X-Real-IP`; com isso, use `CLIENT_ADDRESS_HEADER=x-real-ip` ([limites](limites-de-requisicao.md)).
