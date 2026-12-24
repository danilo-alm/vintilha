# Operação e produção

Como o serviço é distribuído, instalado e atualizado em um servidor real. Homologação tem [guia próprio](ambiente-homologacao.md); variáveis estão em [configuração](configuracao.md).

## Serviços e distribuição

- O CI (`.github/workflows/ci.yml`) valida e publica no GHCR três imagens com a mesma tag, após push em `main` ou em tag `v*`: web, `-worker` e `-tools`. Pull request só valida o build. Publicar imagem não implanta nada.
- `compose.production.yaml` inicia web e worker, com a área financeira ligada (D-69). PostgreSQL e object storage S3 são fornecidos pelo operador, no mesmo servidor ou fora dele; este Compose não os cria.
- Web e worker usam roles restritas. Migração e criação de contas rodam em containers descartáveis, com credencial própria ([administração](administracao-e-manutencao.md)).

## Instalar no servidor

Pré-requisitos: checkout do repositório, Docker com Compose, Node.js na versão de `package.json`, acesso ao GHCR (`docker login ghcr.io` se o pacote for privado), PostgreSQL, um bucket S3 privado e um proxy com HTTPS. Não rode `npm ci`: os comandos `prod:*` usam só módulos nativos.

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

**3. Banco.** Crie, com o usuário administrador do PostgreSQL, o banco e três roles de login com senhas distintas: `vintilha_migrator`, `vintilha_web` e `vintilha_worker`. Nenhuma pode ser superusuária nem ter `BYPASSRLS` ou `CREATEROLE`. Só a de migração recebe `CREATE` no banco; as três recebem `CONNECT`. Ver [RLS](rls.md).

**4. Subir e criar as contas.**

```sh
npm run prod:pull
npm run prod:migrate
npm run prod:up
npm run prod:provision-admin < /caminho/privado/admin.json
npm run prod:provision < /caminho/privado/pessoa.json
```

O formato do JSON está em [administração](administracao-e-manutencao.md). O cadastro público fica fechado; `REGISTRATION=open` o abre. A web escuta em loopback (`WEB_BIND_ADDRESS`, `WEB_PORT`), para o proxy.

## Comandos

| Comando | Efeito |
| --- | --- |
| `npm run prod:keys` | Cria as chaves, se nenhuma existir |
| `npm run prod:pull` | Baixa as imagens da tag configurada |
| `npm run prod:migrate` | Aplica as migrações |
| `npm run prod:up` / `prod:down` | Sobe e espera ficar saudável / para |
| `npm run prod:status` / `prod:logs` | Estado / logs |
| `npm run prod:provision-admin` / `prod:provision` | Cria a conta administrativa / de uma pessoa, com JSON na entrada padrão |

Antes de chamar o Docker, o lançador (`scripts/production.mjs`) confere se o arquivo existe, se as variáveis obrigatórias estão preenchidas e se as chaves estão lá. Ele cita nomes, nunca valores.

## Atualizar

Fixe `VINTILHA_IMAGE_TAG=sha-<commit>`, com o checkout no mesmo commit. A cada atualização: faça cópia protegida do banco, da configuração e das chaves; rode `prod:pull`; rode `prod:migrate` e só siga se o código de saída for zero; rode `prod:up`.

## Migrações

O serviço `migrate` usa a imagem `-tools` e é opt-in: `prod:up` não o inicia. Só ele recebe `DATABASE_MIGRATIONS_URL`, como secret em `/run/secrets/database_migrations_url`, sem fallback para outra conexão. Ele confere a role efetiva, aplica as migrações versionadas e instala a fila. Migrações já registradas não são reaplicadas. Não rode duas ao mesmo tempo.

Em falha, o código de saída é **1** e a mensagem é sanitizada, porque a saída do Docker e do banco pode trazer credenciais. Não atualize os serviços: verifique tag publicada, acesso ao GHCR, conectividade, TLS e privilégios da role. As migrações SQL e a preparação da fila não são uma transação única; uma falha pode ocorrer com o schema já avançado. Corrija a causa e repita o comando, sem apagar o registro de migrações.

## Backup e recuperação

Backup/restauração de produção, retenção e recuperação conjunta de banco, objetos e chaves **não estão aceitos como operação pronta**. Um dump do banco não basta. Copie juntos o banco, os objetos, `vintilha.env` e, em lugar separado, as chaves. Valide em ambiente limpo a restauração de associações, permissões, objetos e DEKs protegidas antes de depender dela.

## Indisponibilidade de fornecedor

Falha de brapi, Polp, OpenAI ou Brevo não bloqueia contas, cálculos nem relatórios, e não altera dado registrado pela pessoa. A interface distingue não configurado, falha e ainda não habilitado; serviço ausente nunca aparece como saudável. O estado de cada um está em [conectores](conectores-externos.md).

## Proxy

O proxy da frente entrega HTTPS, protege contra volume bruto e grava o endereço do cliente no cabeçalho informado em `CLIENT_ADDRESS_HEADER` ([limites](limites-de-requisicao.md)).
