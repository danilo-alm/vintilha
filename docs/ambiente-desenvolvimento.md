# Ambiente de desenvolvimento

O Compose local executa web, worker, PostgreSQL, Garage e Redis. Banco e arquivos têm volumes persistentes. Só dados pessoais sintéticos; cotações públicas podem ser reais.

## Comandos

| Comando | Efeito |
| --- | --- |
| `pnpm install` | Instala as dependências completas; necessário antes dos demais |
| `pnpm dev:watch` | Sobe tudo e sincroniza `src/` e `public/`. **Uma instância por checkout**, compartilhada entre agentes |
| `pnpm dev:up` | Sobe tudo sem sincronizar código, reconstruindo as imagens |
| `pnpm dev:status` | Lista os serviços |
| `pnpm dev:check` | Confere banco, RLS, chaves, bucket e endpoints |
| `pnpm dev:down` | Para e remove containers e rede; preserva volumes e segredos |
| `pnpm dev:prepare` | Prepara os segredos sem subir serviços |
| `pnpm dev:provision-admin` | Cria o administrador, com perguntas no terminal ([detalhes](administracao-e-manutencao.md#criar-o-administrador)) |

Não rode `pnpm dev`, `next dev` nem outro watcher no mesmo checkout. Não rode `docker compose down --volumes` para parar o ambiente: isso apaga os dados. Apagar dados para mudar o esquema é permitido, mas é um ato deliberado, e o volume pode estar em uso por outra pessoa ou agente.

A web usa `http://localhost:3000`, só em loopback. Para outra porta, defina `WEB_PORT` e ajuste `APP_URL` para a mesma origem. Mudança de variável exige recriar o serviço: o watch não recarrega ambiente.

Participantes criam a conta em `/register` ou são criados no painel administrativo.

## Serviços

| Serviço | Acesso | Dados |
| --- | --- | --- |
| Web | `localhost:3000` | Nada no filesystem |
| Worker | Rede interna | Agendas, notificações, PDFs e catálogo de tickers ([worker](worker.md)) |
| PostgreSQL | `postgres:5432`, rede interna | Volume persistente, roles separadas |
| Garage | `garage:3900` (S3), rede interna | Anexos e PDFs cifrados |
| Redis | `redis:6379`, rede interna | Cache público de mercado e contadores de limite; em memória, opcional, sem dado de tenant |

`database-bootstrap`, `migrate`, `storage-bootstrap` e `prepare-keys` são tarefas isoladas que terminam antes da aplicação.

## Segredos locais

`scripts/development.mjs` cria `.secrets/development/` na primeira execução, fora do Git e do contexto Docker (diretório 0700, arquivos 0600). Execuções seguintes preservam credenciais e chaves. Arquivo ausente ou divergente causa erro em vez de ser regenerado, porque chave nova não abre dado antigo.

| Arquivo | Uso |
| --- | --- |
| `web.env` | Conexão restrita, autenticação, chaves e S3 da web |
| `worker.env` | Conexão restrita do worker |
| `database-bootstrap.env`, `migrations.env`, `provision.env` | Processos operacionais, nunca web ou worker |
| `storage.env`, `garage.env` | Bucket e serviço local |
| `market-data.env` (opcional) | Token brapi, só para a web |
| `email.env` (opcional) | Parâmetros do Brevo, só para o worker |

As chaves ficam em volumes separados: `development_keys` para a web e `worker_keys` para o worker. Parâmetros públicos estão em [.env.example](../.env.example).

## Problemas comuns

- **`dev:watch` falha com módulo ausente:** uma instalação foi interrompida. Pare o watcher deste checkout, rode `pnpm install` até o fim e inicie de novo. Não apague chaves ou volumes.
- **`ERR_PNPM_IGNORED_BUILDS`:** um pacote novo tem script de instalação. Decida em `allowBuilds`, no `pnpm-workspace.yaml` da pasta: `true` só se ele não funcionar sem o script.
