# Vintilha

<img alt="Tela de início do Vintilha no computador e no celular: quanto está livre para gastar, a linha do saldo no mês, os próximos vencimentos e o que entrou e saiu." src="docs/imagens/inicio-claro.webp">

Finanças pessoais para o Brasil, na web. O Vintilha reúne contas, cartões, planejamento e patrimônio e responde primeiro à pergunta do dia a dia: **quanto ainda posso gastar?** Cada número leva aos lançamentos que o formam.

- **Open Finance:** contas, cartões e investimentos chegam direto dos seus bancos, pelo Pluggy, com as [chaves da própria pessoa](#integrações-externas). O acesso é só de leitura: o Vintilha não movimenta dinheiro nem pede a senha do banco.
- **Dia a dia:** contas e saldos, lançamentos, transferências, categorias, anexos, revisão de repetidos e conciliação.
- **Cartões:** faturas, parcelas, estornos e pagamentos, sem contar o mesmo gasto duas vezes.
- **Planejamento:** livre para gastar, orçamentos, agenda, metas, reserva e projeção.
- **Patrimônio:** investimentos, proventos, cotações da [brapi](#integrações-externas), bens e dívidas.
- **Dados:** importação de CSV e OFX, relatórios em PDF, acertos entre pessoas e exportação completa.
- **Também:** português e inglês, temas claro e escuro, modo que oculta valores, [API de leitura e MCP](docs/api-publica.md) e um [aplicativo para celular](docs/app-mobile.md).

Cada pessoa tem um espaço exclusivo e os valores financeiros ficam cifrados no banco. O administrador cuida das contas de acesso e não vê as finanças de ninguém.

## Instalar

No seu computador ou em um servidor. Precisa de Docker com Compose, OpenSSL e acesso às imagens no GHCR (`docker login ghcr.io`). As imagens são `linux/amd64`; em ARM, como um Mac com Apple Silicon, rodam emuladas.

**1. Gerar a configuração.** No checkout do repositório, para usar no seu computador, em `http://localhost:3000`:

```bash
scripts/new-env.sh ~/.config/vintilha
```

Em um servidor, informe o endereço público e aponte o seu proxy com HTTPS para `127.0.0.1:3000`:

```bash
scripts/new-env.sh ~/.config/vintilha https://vintilha.exemplo.com.br
```

O script cria nesse diretório o `vintilha.env`, pronto e com todas as senhas, e a pasta `keys/`, com as chaves de cifra. **Guarde uma cópia dos dois em outro lugar: sem eles os dados não podem ser lidos.** Em um servidor Linux, se ele pedir, rode o `chown` que aparece no fim.

**2. Subir.** O mesmo comando instala, migra o banco e sobe:

```bash
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env up -d --wait
```

## Integrações externas

Todas são opcionais: sem elas, o registro manual e a importação de arquivos continuam funcionando.

| Serviço | Para quê | De quem é a chave | Onde configurar |
| --- | --- | --- | --- |
| [Pluggy](https://pluggy.ai) | Open Finance: traz contas, cartões e investimentos dos bancos | De cada pessoa | Conecte os bancos em [passport.pluggy.ai](https://passport.pluggy.ai), crie lá o "Acesso via API" e cole em **Conexões** o Client ID, o Client Secret e o ID de cada banco. O segredo vence em 180 dias |
| [brapi](https://brapi.dev) | Cotações e gráfico de preço dos investimentos | Da instalação | `BRAPI_API_TOKEN` em `vintilha.env`; depois, repita o comando de subir. Sem ela, as cotações são digitadas à mão. A busca de tickers não usa chave |
| [Cloudflare R2](docs/operacao.md#backup-e-recuperação) | Backup diário, com o banco cifrado | Da instalação | `R2_*` e `BACKUP_AGE_RECIPIENT` em `vintilha.env`, com `COMPOSE_PROFILES=bundled,backup` |
| [Healthchecks.io](https://healthchecks.io) | Aviso quando o backup falha ou não roda | Da instalação | `BACKUP_HEALTHCHECK_URL` em `vintilha.env` |

## Criar os usuários

Os dois comandos perguntam e-mail, nome e senha (12 caracteres ou mais, que não aparecem ao digitar). Use e-mails diferentes: a conta de administrador não tem finanças.

```bash
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm provision-admin
```

```bash
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm provision-user
```

O primeiro cria o administrador. O segundo cria uma pessoa com espaço financeiro, que troca a senha no primeiro acesso. Senha esquecida, bloqueio e exclusão ficam em `/admin/users`.

O cadastro público em `/register` vem fechado; `REGISTRATION=open` o abre.

## Operar

No checkout do repositório, sempre com o mesmo começo, `docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env`:

| Para | Final do comando |
| --- | --- |
| Ver se está tudo de pé | `ps -a` |
| Ver os logs | `logs -f --tail 100` |
| Aplicar mudança em `vintilha.env` | `up -d --wait` |
| Baixar a versão mais nova | `pull`, depois `up -d --wait` |
| Parar, sem perder dados | `down` |
| Fazer um backup agora (profile `backup`) | `run --rm backup run` |

O workflow **Deploy** do GitHub instala uma versão publicada no servidor; roda sozinho a cada release.

Backup diário, restauração e releases: [operação](docs/operacao.md).

## Desenvolvimento

Precisa de Docker com Compose v2, Node.js 26 (`.nvmrc`) e pnpm 12 (se o seu for outro, ele baixa a versão de `package.json` sozinho). Não há nada a configurar:

```bash
pnpm install
```

```bash
pnpm dev:watch
```

Ver [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md). Agentes de IA começam por [AGENTS.md](AGENTS.md), que tem as regras e o índice da documentação. O que o produto é e faz está no [contrato do produto](docs/contrato-produto.md).

```bash
pnpm typecheck && pnpm lint && pnpm format:check
```

```bash
pnpm test <arquivos>
```

O que testar em cada caso: [estratégia de testes](docs/estrategia-de-testes.md). Ambiente de homologação: [guia](docs/ambiente-homologacao.md).

## Licença

Copyright (C) 2026 Danilo Almeida. O Vintilha é software livre sob a [GNU AGPL, versão 3](LICENSE): quem o modificar e oferecer pela rede precisa entregar o código modificado a quem usa o serviço.

Licenças de terceiros: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
