# Ambiente de homologação

Instalação separada, em servidor próprio, para o beta **só com dados sintéticos**. `compose.homolog.yaml` baixa do GHCR as imagens de web, worker e ferramentas e usa PostgreSQL, Garage e Redis locais, com volumes, credenciais e chaves próprios.

**As flags não detectam dado real.** `VINTILHA_HOMOLOGATION=true` com `VINTILHA_SYNTHETIC_DATABASE=true` só abre o cadastro por padrão e permite desligar limites nesse Compose. "Sintético" é regra de operação: pessoas de teste autorizadas e valores inventados, sem extrato, credencial bancária ou saldo real. Este ambiente não substitui o [aceite de produção](entrega-e-aceite.md).

## Preparar e iniciar

Use um checkout dedicado, com Docker e Node.js. **Não rode `pnpm install` nele:** `scripts/homolog.mjs` usa só módulos nativos, extrai a CLI da imagem `-tools` e a executa no host. Todo comando, até `prepare`, `status` e `down`, precisa de acesso ao GHCR; se o pacote for privado, faça `docker login ghcr.io`.

```sh
cp homolog.env.example .env.homolog
# Edite .env.homolog: APP_URL com a origem HTTPS e VINTILHA_IMAGE_TAG=sha-<commit>
node scripts/homolog.mjs up
node scripts/homolog.mjs status
node scripts/homolog.mjs check
```

Checkout e as três imagens ficam no mesmo commit. `latest` pode apontar para um commit mais novo.

| Comando | Efeito |
| --- | --- |
| `node scripts/homolog.mjs up` | Baixa as imagens e inicia ou atualiza |
| `node scripts/homolog.mjs prepare` | Prepara os arquivos privados sem iniciar containers |
| `node scripts/homolog.mjs check` | Confere banco, RLS, chaves, bucket e endpoints |
| `node scripts/homolog.mjs provision-admin` | Cria o administrador, com perguntas no terminal ([detalhes](administracao-e-manutencao.md#criar-o-administrador)) |
| `node scripts/homolog.mjs provision` | Cria um participante, com as mesmas perguntas |
| `node scripts/homolog.mjs down` | Remove containers e rede; preserva volumes e chaves |

O cadastro em `/register` fica aberto. Para fechá-lo com `REGISTRATION=closed`, ou definir `REQUEST_LIMITS` e `CLIENT_ADDRESS_HEADER`, acrescente a variável em `.env.homolog` e recrie a web.

## Rede e serviços

A web publica só em `127.0.0.1:3001`, para um proxy reverso no host que entregue HTTPS. Proxy, domínio, TLS e firewall ficam fora do Compose. PostgreSQL, Garage, Redis e worker não publicam portas.

| Serviço | Persistência |
| --- | --- |
| PostgreSQL | Volume `homolog_postgres_data` |
| Garage | Volume `homolog_garage_data` |
| Redis | Nenhuma: cache público de mercado e contadores de limite, recriáveis |

O projeto Compose é `vintilha-homolog`. `COMPOSE_PROJECT_NAME` permite outro nome, só antes da primeira execução: depois, cria um conjunto vazio.

## Chaves e preservação

`homolog:up` gera na primeira execução as credenciais e chaves em `.secrets/homolog/`. A preparação não sobrescreve nada e falha se houver volume sem os arquivos correspondentes.

Essas chaves são necessárias para abrir os registros: preserve a pasta junto com os volumes e mantenha uma cópia protegida fora do servidor. Não há backup automático. Não rode `docker compose down --volumes` nem remova volumes em uma atualização.
