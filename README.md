# Vintilha

Aplicação financeira self hosted. Este README reúne os comandos para iniciar e manter os ambientes. Execute-os na raiz do repositório.

## Pré-requisitos

- Docker Engine com Docker Compose v2.
- Quando necessário no host, use Node.js `22.22.3` (versão em `.nvmrc`) e npm `10.9.8`.

| Ambiente | Requisitos no host | Imagens |
| --- | --- | --- |
| Desenvolvimento | Docker, Node.js/npm e dependências completas com `npm ci` | Construídas localmente pelo Compose |
| Homologação | Docker e Node.js; npm é opcional. Sem instalação de dependências npm | Web, worker e ferramentas operacionais baixados do GHCR |
| Produção | Docker Compose; dispensa Node.js/npm no host | Imagens publicadas no GHCR |

Use um clone/checkout dedicado no servidor de homologação para separar configuração e versões. Dentro dos containers, Node.js e as dependências necessárias já fazem parte das imagens.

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

Homologação usa Compose, volumes, credenciais e chaves separados de desenvolvimento. Web, worker e ferramentas operacionais são baixados do GHCR. Fixe `VINTILHA_IMAGE_TAG` em `sha-<commit>` para usar a mesma versão publicada nas três imagens. O ambiente é exclusivo para testes com dados sintéticos; as flags de homologação não detectam dados reais.

**Não execute `npm ci` para homologação.** O lançador usa apenas módulos nativos do Node, baixa a imagem `-tools` da tag configurada e extrai dela a CLI JavaScript com os validadores incluídos. Não instala pacotes nem altera `node_modules` no host. A imagem precisa ter sido publicada com esse bundle; mantenha checkout e imagens na mesma versão.

O Node.js no host executa a CLI para validar configuração e entrada de provisionamento, gerar credenciais e chaves na primeira execução e acionar o Docker Compose. Nas execuções seguintes, preserva os arquivos privados existentes. A aplicação, o worker e os comandos operacionais de banco/storage executam nos containers. Cada comando do lançador requer acesso ao GHCR, inclusive `prepare`, `status` e `down`.

```sh
cp homolog.env.example .env.homolog
```

Edite `.env.homolog`: defina `APP_URL` com a origem HTTPS pública e ajuste `WEB_BIND_ADDRESS`/`WEB_PORT` para o proxy reverso. O padrão publica a web em `127.0.0.1:3001`; proxy, domínio, TLS e firewall ficam fora do Compose. Se o pacote GHCR for privado, autentique com `docker login ghcr.io`.

```sh
npm run homolog:up
npm run homolog:status
npm run homolog:check
```

O npm apenas fornece os atalhos: sem ele, use `node scripts/homolog.mjs up`, `node scripts/homolog.mjs status` ou `node scripts/homolog.mjs check`. Os demais comandos aceitam a mesma substituição.

Na primeira inicialização, credenciais e chaves são geradas em `.secrets/homolog/`. Preserve essa pasta junto dos volumes. Provisione a conta administrativa depois que os serviços estiverem prontos:

```sh
npm run homolog:provision-admin < /caminho/privado/admin-sintetico.json
```

O workspace antigo `@vintilha/homolog-cli` foi removido. Se uma instalação enxuta anterior apagou dependências de desenvolvimento, rode `npm ci` na raiz para restaurá-las; veja [recuperação do ambiente local](docs/ambiente-desenvolvimento.md#recuperar-dependências-locais).

Para atualizar, rode novamente `npm run homolog:up`; ele baixa as imagens publicadas e inicia os serviços. Para parar sem apagar dados:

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

Configure também o arquivo privado de migração conforme o [procedimento de produção](docs/operacao-self-hosted.md#migrações-de-produção-sob-demanda). Ele contém somente a URL de `vintilha_migrator`, fica fora do Git e não é entregue à web/worker. No checkout da mesma versão das imagens, execute antes de atualizar os serviços (Node suportado e Docker Compose; sem `npm ci`):

```sh
npm run prod:migrate
```

Só prossiga se o comando encerrar com código zero. `pull` e `up` não executam migrações automaticamente.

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

Produção privada ainda não está liberada para dados financeiros reais. Antes de habilitá-la, faltam o aceite operacional de KMS/IAM, configuração de serviços externos, validação operacional dos processos separados de migração/manutenção e backup/restauração testados para banco, objetos e chaves. O runtime atual falha fechado para a aplicação privada em produção; não use a configuração de homologação como atalho.

## Atualizações e parada

O CI valida e publica as três imagens no GHCR após push em `main` ou em tags `v*`. Pull requests apenas validam os builds, sem publicação. Alterações locais só ficam disponíveis no servidor depois que o commit correspondente for publicado com sucesso; fixe essa versão em `VINTILHA_IMAGE_TAG` e mantenha o checkout de homologação no mesmo commit.

Em desenvolvimento, `dev:up` reconstrói as imagens locais. Em homologação, `homolog:up` baixa web, worker e ferramentas do GHCR; ambos preservam volumes e chaves. Em produção, atualize `VINTILHA_IMAGE_TAG` para um SHA publicado e execute `npm run prod:migrate` com sucesso antes de `docker compose pull` e `docker compose up --detach` (usando os parâmetros de produção acima). `dev:down` e `homolog:down` param containers e redes sem apagar esses dados. Faça cópia protegida das configurações privadas e dos volumes antes de qualquer manutenção; não remova chaves usadas por dados persistidos.
