# Vintilha

Aplicação financeira self hosted. Este README reúne os comandos para iniciar e manter os ambientes. Execute-os na raiz do repositório.

## Pré-requisitos

- Docker Engine com Docker Compose v2.
- Node.js `22.22.3` (versão em `.nvmrc`) e npm `10.9.8`.
- Para desenvolvimento: dependências completas instaladas com `npm ci`.
- Para homologação: use um clone/checkout dedicado no servidor.

## Desenvolvimento local

O Compose inicia web, worker, PostgreSQL, RustFS e Redis. Na primeira execução, também prepara credenciais locais, chaves, banco e bucket. Os volumes e arquivos em `.secrets/development/` persistem entre reinicializações.

```sh
npm ci
npm run dev:up
npm run dev:status
npm run dev:check
```

Acesse `http://localhost:3000`. O servidor fica limitado a `127.0.0.1` por padrão. Para sincronizar alterações de código durante o desenvolvimento, use `npm run dev:watch` no lugar de `dev:up`; mantenha apenas um processo de watch neste checkout.

O cadastro público está fechado. Crie a conta administrativa uma vez, usando um arquivo JSON privado com nome, e-mail e senha sintéticos:

```sh
npm run dev:provision-admin < /caminho/privado/admin-sintetico.json
```

Depois, crie contas de participantes pelo painel administrativo. Use apenas identidades e dados financeiros inventados.

Comandos úteis:

```sh
npm run dev:prepare       # prepara configuração sem iniciar containers
npm run dev:status        # lista os serviços
npm run dev:check         # confere banco, chaves, bucket e endpoints
npm run dev:down          # para containers, preservando volumes e chaves
```

Não use `docker compose down --volumes` para parar o ambiente: isso apaga os dados persistidos. Se mudar a porta, defina `WEB_PORT` e ajuste `APP_URL` para a mesma origem antes de iniciar.

## Homologação

Homologação usa Compose, volumes, credenciais e chaves separados de desenvolvimento. Web e worker são baixados do GHCR; somente a imagem local de ferramentas operacionais é construída no servidor. Fixe `VINTILHA_IMAGE_TAG` em `sha-<commit>` para usar a mesma versão publicada nos dois serviços. O ambiente é exclusivo para testes com dados sintéticos; as flags de homologação não detectam dados reais.

Use um checkout dedicado: a instalação abaixo substitui `node_modules` e instala apenas a ferramenta operacional de homologação.

```sh
npm ci --workspace=@vintilha/homolog-cli --include-workspace-root=false
cp homolog.env.example .env.homolog
```

Edite `.env.homolog`: defina `APP_URL` com a origem HTTPS pública e ajuste `WEB_BIND_ADDRESS`/`WEB_PORT` para o proxy reverso. O padrão publica a web em `127.0.0.1:3001`; proxy, domínio, TLS e firewall ficam fora do Compose. Se o pacote GHCR for privado, autentique com `docker login ghcr.io`.

```sh
npm run homolog:up
npm run homolog:status
npm run homolog:check
```

Na primeira inicialização, credenciais e chaves são geradas em `.secrets/homolog/`. Preserve essa pasta junto dos volumes. Provisione a conta administrativa depois que os serviços estiverem prontos:

```sh
npm run homolog:provision-admin < /caminho/privado/admin-sintetico.json
```

Para atualizar, rode novamente `npm run homolog:up`; ele reconstrói e inicia os serviços. Para parar sem apagar dados:

```sh
npm run homolog:down
```

Outros comandos: `npm run homolog:prepare` prepara a configuração; `npm run homolog:provision` cria um participante por stdin. Não conecte instituições bancárias reais nem use saldos, extratos ou credenciais reais neste ambiente.

## Produção

O Compose de produção é independente e não cria PostgreSQL, storage ou Redis locais: esses serviços precisam ser externos. Hoje, ele só inicia a web otimizada com a aplicação financeira privada desativada. O worker de produção é apenas um target preparado para distribuição; não o habilite.

Para subir o site público em um servidor, crie `.env.production` fora do Git com a origem pública, a porta/endereço de publicação e a referência das imagens publicadas pelo CI no GHCR. O Compose publica em `127.0.0.1:3000` por padrão, para um proxy TLS no host. `VINTILHA_IMAGE_TAG` aceita `latest`, uma versão ou a tag imutável `sha-<commit>` criada pelo CI; prefira fixar o SHA no servidor.

Exemplo de `.env.production`:

```dotenv
APP_URL=https://vintilha.seudominio.com
WEB_BIND_ADDRESS=127.0.0.1
WEB_PORT=3000
VINTILHA_IMAGE_REPOSITORY=ghcr.io/danilo-alm/vintilha
VINTILHA_IMAGE_TAG=sha-<commit>
```

```sh
docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml config

docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml pull

docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml up --detach

docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml ps

docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml logs --follow web

docker compose --env-file .env.production --project-name vintilha \
  --file compose.production.yaml down
```

Produção privada ainda não está liberada para dados financeiros reais. Antes de habilitá-la, faltam o aceite operacional de KMS/IAM, configuração de serviços externos, processos separados de migração/manutenção e backup/restauração testados para banco, objetos e chaves. O runtime atual falha fechado para a aplicação privada em produção; não use a configuração de homologação como atalho.

## Atualizações e parada

Em desenvolvimento, `dev:up` reconstrói as imagens locais. Em homologação, `homolog:up` baixa web/worker do GHCR e reconstrói apenas a imagem local de ferramentas; ambos preservam volumes e chaves. Em produção, atualize `VINTILHA_IMAGE_TAG` para um SHA publicado e rode `docker compose pull` seguido de `docker compose up --detach`. `dev:down` e `homolog:down` param containers e redes sem apagar esses dados. Faça cópia protegida das configurações privadas e dos volumes antes de qualquer manutenção; não remova chaves usadas por dados persistidos.
