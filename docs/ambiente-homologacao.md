# Ambiente de homologação

O Compose `compose.homolog.yaml` cria uma instalação separada para o beta fechado em um servidor próprio. Ele baixa do GHCR as imagens de web, worker e ferramentas operacionais publicadas pelo CI e usa PostgreSQL, RustFS e Redis locais, com volumes, credenciais e chaves diferentes do ambiente de desenvolvimento. O beta continua **somente com dados sintéticos**; o aceite operacional e a recuperação de dados privados ainda não foram liberados.

## Preparar e iniciar

No servidor, use um checkout dedicado à homologação para separar configuração e versões. **Não instale dependências npm nesse checkout.** `npm run homolog:*` usa o lançador `scripts/homolog.mjs`, escrito apenas com módulos nativos do Node.js. Ele baixa a imagem `-tools` da tag configurada, cria um container parado, extrai o bundle `host-cli.mjs` para um diretório temporário privado e remove o container. O bundle inclui os validadores e as mensagens da CLI; roda no host para preparar os arquivos privados e invocar o Compose. O lançador remove o temporário ao terminar. Não monta o socket Docker em container, não executa build e não altera `node_modules`.

Bootstrap, migrações, provisionamento e verificação continuam na imagem operacional com comandos JavaScript compilados, migrações SQL e dependências próprias. Configure `VINTILHA_IMAGE_TAG` com uma tag de um commit publicado para fixar a mesma versão nas três imagens (por exemplo, `sha-<commit>`). O checkout deve corresponder a esse commit, e a imagem `-tools` precisa incluir o bundle da CLI do host; imagens anteriores a essa mudança precisam ser atualizadas. `latest` pode apontar para um commit mais novo. Cada comando consulta o GHCR, inclusive `prepare`, `status` e `down`: requer acesso ao registry, além do Docker local. Se o pacote for privado, autentique com `docker login ghcr.io`.

```sh
cp homolog.env.example .env.homolog
# Edite .env.homolog: APP_URL deve ser a origem HTTPS do proxy reverso, se houver.
npm run homolog:up
npm run homolog:status
npm run homolog:check
```

O antigo workspace `@vintilha/homolog-cli` foi removido. Não reutilize instruções antigas de instalação enxuta: `npm ci` na raiz substitui `node_modules`. Desenvolvimento continua exigindo a instalação completa com `npm ci`; veja [recuperação de dependências](ambiente-desenvolvimento.md#recuperar-dependências-locais) se o checkout já tiver sido afetado.

O padrão publica a web somente em `127.0.0.1:3001`, para um proxy reverso executado no host. Configure o proxy para entregar HTTPS e encaminhar à porta local; o Compose não inclui proxy, domínio, certificado TLS nem regras de firewall. PostgreSQL, RustFS e Redis não publicam portas no host. Se o proxy estiver em outro container, será necessário conectá-lo à rede Docker da instalação ou configurar uma exposição de rede restrita ao proxy.

`homolog:up` gera automaticamente, na primeira execução, credenciais distintas para PostgreSQL, as roles da aplicação e RustFS, além de `AUTH_SECRET`, chave de envelope local e chave de índice de identidade. Os arquivos privados ficam em `.secrets/homolog/` com acesso restrito. A preparação é idempotente: conserva segredos e chaves existentes, e falha se encontrar volumes persistentes sem os arquivos correspondentes para evitar cifrar dados antigos com uma chave nova.

## Serviços e acesso

| Serviço    | Acesso                              | Persistência                                     |
| ---------- | ----------------------------------- | ------------------------------------------------ |
| Web        | `127.0.0.1:3001` no host por padrão | Sem dados financeiros no filesystem do container |
| PostgreSQL | Rede interna `postgres:5432`        | Volume `homolog_postgres_data`                   |
| RustFS     | Rede interna nas portas 9000/9001   | Volume `homolog_rustfs_data`                     |
| Redis      | Rede interna `redis:6379`           | Cache volátil; sem volume e sem porta publicada  |
| Worker     | Sem porta publicada                 | Usa PostgreSQL e o bucket RustFS                 |

Cadastro público permanece fechado. Para criar uma conta administrativa sintética, use o processo separado por stdin depois que a inicialização terminar:

```sh
npm run homolog:provision-admin < .secrets/homolog/admin-sintetico.json
```

Crie esse JSON manualmente, com identidade e senha inventadas, e restrinja-o ao operador (`chmod 600`); não o envie ao chat nem o versione. O painel administrativo permite provisionar os participantes do beta. Quando o adaptador Polp estiver implementado, use somente o sandbox. Não conecte instituições reais nem habilite IA ou e-mail enquanto os critérios de produção estiverem pendentes.

Comandos operacionais:

```sh
npm run homolog:prepare        # prepara os arquivos privados, sem iniciar containers
npm run homolog:provision      # cria um participante a partir de JSON via stdin
npm run homolog:check          # confere banco, RLS, chaves, bucket e endpoints
npm run homolog:status         # mostra o estado dos serviços
npm run homolog:down           # remove containers/rede, preservando volumes e chaves
npm run homolog:up             # baixa imagens publicadas e inicia a instalação
```

O projeto Compose padrão é `vintilha-homolog`, independente do projeto de desenvolvimento. `COMPOSE_PROJECT_NAME` permite outro nome antes da primeira execução, por exemplo quando há mais de uma instalação no host. Alterar o nome depois de criar volumes inicia outro conjunto vazio; não apague o anterior até identificar e preservar os dados.

## Limites e preservação

As imagens GHCR usam os targets otimizados (`production` para web e `worker` para o worker), que definem `NODE_ENV=production`. Isso controla o modo de execução do Next.js e do worker. Separadamente, `VINTILHA_HOMOLOGATION=true` junto de `VINTILHA_SYNTHETIC_DATABASE=true` libera web/worker para iniciar os serviços privados e usar a KEK local nessa instalação. O Compose normal de produção não injeta essas flags e continua bloqueando o runtime financeiro privado. As flags não provam que o banco ou os valores sejam sintéticos: o software não consegue reconhecer se um saldo ou lançamento digitado descreve uma pessoa ou conta real. “Sintético” é uma regra operacional deste beta, não uma validação do conteúdo. Use apenas pessoas de teste autorizadas e valores inventados; não colete extratos, credenciais bancárias ou dados financeiros reais. A homologação não substitui o aceite de produção, backup e recuperação.

As chaves locais são necessárias para decifrar os registros. Preserve `.secrets/homolog/` junto com os volumes PostgreSQL e RustFS e mantenha uma cópia protegida fora do servidor. O projeto ainda não fornece backup/restauração automatizados para homologação. Não rode `docker compose down --volumes` nem remova volumes como parte de atualização; `npm run homolog:down` preserva os dados.

Redis contém somente a primeira camada do cache público de mercado e pode ser recriado. Sua perda aumenta consultas ao PostgreSQL, sem perder as posições ou cotações salvas. As migrações e o bootstrap são tarefas isoladas e usam credenciais que não chegam à web nem ao worker. Segredos de banco, storage, autenticação e cifra não devem ser colocados no arquivo público `homolog.env.example`.
