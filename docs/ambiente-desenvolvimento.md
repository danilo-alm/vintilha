# Ambiente de desenvolvimento

O Compose local executa web, worker, PostgreSQL, RustFS e Redis. Volumes de banco e arquivos são persistentes; o Redis guarda apenas a primeira camada opcional do cache público de mercado. A homologação usa configuração e volumes separados; veja [guia de homologação](ambiente-homologacao.md).

## Comandos

```sh
npm ci
npm run dev:up
npm run dev:status
npm run dev:check
```

Use `npm run dev:watch` para sincronizar alterações de `src/` e `public/`. `npm run dev:down` para/remove os containers e rede, preservando volumes e arquivos privados. `npm run dev:prepare` prepara segredos sem subir serviços.

O Compose publica portas em loopback. A web usa `http://localhost:3000` por padrão; `WEB_PORT` permite outra porta. No mesmo checkout, mantenha uma única instância de `dev:watch` e compartilhe-a entre agentes. Não iniciar `npm run dev`, `next dev` nem outro watcher no mesmo checkout.

## Recuperar dependências locais

`npm ci` sempre substitui `node_modules` pelo conjunto selecionado. A antiga instalação limitada ao workspace de homologação podia remover `zod`, Next.js e as ferramentas de desenvolvimento do checkout compartilhado. O workspace foi removido e os comandos `homolog:*` agora extraem a CLI da imagem GHCR, sem instalação no host.

Se `dev:watch` falhar com módulo ausente após uma instalação interrompida ou enxuta, pare somente o watcher deste checkout, se existir, e restaure o conjunto completo na raiz:

```sh
npm ci
npm run dev:watch
```

Isso restaura dependências sem alterar código, volumes ou `.secrets/development/`. Se o npm não conseguir escrever cache/logs em `~/.npm`, use um diretório temporário gravável (no macOS):

```sh
npm ci --cache "${TMPDIR:-/tmp}/vintilha-npm-cache" --logs-dir "${TMPDIR:-/tmp}/vintilha-npm-logs"
```

A instalação precisa terminar com sucesso antes de iniciar o watcher. Não apague chaves ou volumes para corrigir um erro de dependências.

## Serviços

| Serviço | Acesso | Dados |
| --- | --- | --- |
| Web | `localhost:3000` | Sessão, interface e casos de uso; não guarda valores em filesystem |
| Worker | Rede interna, sem porta publicada | Agendas, notificações, relatórios/PDFs e catálogo de tickers |
| PostgreSQL | `postgres:5432`, rede interna | Dados persistentes e roles separadas |
| RustFS | `localhost:9000` S3, `localhost:9001` console | Anexos e PDFs privados cifrados no bucket |
| Redis | `redis:6379`, rede interna | Cache de dados públicos da brapi; tmpfs sem RDB/AOF |

A web não recebe credenciais administrativas ou de migração. `database-bootstrap`, `migrate`, `storage-bootstrap` e `prepare-keys` são tarefas isoladas que terminam antes da aplicação. A role web e a role worker têm grants distintos, contexto de tenant e RLS; nenhuma pode assumir uma role administrativa.

## Configuração privada

Parâmetros públicos estão em [.env.example](../.env.example). O wrapper `scripts/development.mjs` cria `.secrets/development/` na primeira execução, fora do Git e do contexto Docker, com diretório 0700 e arquivos 0600. Reexecuções preservam installation ID, credenciais e chaves; arquivos ausentes ou divergentes causam erro em vez de regenerar silenciosamente.

- `web.env`: conexão restrita, autenticação, chaves autorizadas e S3 local.
- `database-bootstrap.env`, `migrations.env`: credenciais de inicialização/migração, fora da web e do worker.
- `storage.env`, `rustfs.env`: configuração do bucket e serviço local.
- `email.env`: parâmetros do worker; sem autorização de um fluxo, nenhum e-mail é enviado.
- `market-data.env`: token brapi somente para a web. A atualização diária do catálogo de tickers não exige token.
- Chaves locais ficam em volumes separados: `development_keys` para web e `worker_keys` somente para worker. Não substitua chaves existentes para contornar erro de configuração.

Redis é opcional. Sem Redis, PostgreSQL continua servindo o cache compartilhado. Não publique sua porta fora da rede Compose nem coloque dados de tenant nesse cache.

## Acesso sintético e integrações

Cadastro público continua fechado. Provisione o administrador por `npm run dev:provision-admin` usando arquivo privado via stdin; participantes são criados no painel. Toda identidade, senha, conta e valor de teste deve ser inventado e identificado como sintético. Não usar dados bancários reais neste ambiente.

brapi atende dados públicos de mercado. Polp/Celcoin tem integração exclusivamente sandbox selecionada no servidor, com prévia e confirmação inicial; OpenAI ainda não faz chamadas de produto. Brevo tem adaptador no worker, mas nenhum fluxo está autorizado a enviar e-mail.

## Produção

[`compose.production.yaml`](../compose.production.yaml) é independente e não inicia PostgreSQL/RustFS locais. Usa serviços externos definidos pelo operador. Não usar este Compose como fallback para produção. O uso de dados financeiros pessoais reais permanece bloqueado até o [aceite operacional e de recuperação](entrega-e-aceite.md), incluindo KMS/IAM, backup e restauração de banco, objetos e chaves.
