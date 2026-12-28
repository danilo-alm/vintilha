# Vintilha

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/imagens/inicio-escuro.webp">
  <img alt="Tela de início do Vintilha no computador e no celular: quanto está livre para gastar, a linha do saldo no mês, os próximos vencimentos e o que entrou e saiu." src="docs/imagens/inicio-claro.webp">
</picture>

Finanças pessoais para o Brasil, na web. O Vintilha reúne contas, cartões, planejamento e patrimônio e responde primeiro à pergunta do dia a dia: **quanto ainda posso gastar?** Cada número leva aos lançamentos que o formam.

- **Open Finance:** contas, cartões e investimentos chegam direto dos seus bancos, pelo [Pluggy](docs/open-finance.md), com as chaves da própria pessoa. O acesso é só de leitura: o Vintilha não movimenta dinheiro nem pede a senha do banco.
- **Dia a dia:** contas e saldos, lançamentos, transferências, categorias, anexos, revisão de repetidos e conciliação.
- **Cartões:** faturas, parcelas, estornos e pagamentos, sem contar o mesmo gasto duas vezes.
- **Planejamento:** livre para gastar, orçamentos, agenda, metas, reserva e projeção.
- **Patrimônio:** investimentos, proventos, cotações, bens e dívidas.
- **Dados:** importação de CSV e OFX, relatórios em PDF, acertos entre pessoas e exportação completa.
- **Também:** português e inglês, temas claro e escuro, modo que oculta valores, [API de leitura e MCP](docs/api-publica.md) e um [aplicativo para celular](docs/app-mobile.md).

Cada pessoa tem um espaço exclusivo e os valores financeiros ficam cifrados no banco. O administrador cuida das contas de acesso e não vê as finanças de ninguém.

## Instalar

No seu computador ou em um servidor. Precisa de Docker com Compose, Node.js, OpenSSL e acesso às imagens no GHCR (`docker login ghcr.io`). As imagens são `linux/amd64`; em ARM, como um Mac com Apple Silicon, rodam emuladas.

**1. Gerar a configuração.** No checkout do repositório, para usar no seu computador, em `http://localhost:3000`:

```bash
scripts/new-env.sh ~/.config/vintilha
```

Em um servidor, informe o endereço público e aponte o seu proxy com HTTPS para `127.0.0.1:3000`:

```bash
scripts/new-env.sh ~/.config/vintilha https://vintilha.exemplo.com.br
```

O script cria nesse diretório o `vintilha.env`, pronto e com todas as senhas, e a pasta `keys/`, com as chaves de cifra. **Guarde uma cópia dos dois em outro lugar: sem eles os dados não podem ser lidos.** Em um servidor Linux, se ele pedir, rode o `chown` que aparece no fim.

**2. Subir.**

```bash
node scripts/production.mjs pull
```

```bash
node scripts/production.mjs migrate
```

```bash
node scripts/production.mjs up
```

Cotações são opcionais: preencha `BRAPI_API_TOKEN` no arquivo e rode `node scripts/production.mjs up` de novo.

## Criar os usuários

Os dois comandos perguntam e-mail, nome e senha (12 caracteres ou mais, que não aparecem ao digitar). Use e-mails diferentes: a conta de administrador não tem finanças.

```bash
node scripts/production.mjs provision-admin
```

```bash
node scripts/production.mjs provision
```

O primeiro cria o administrador. O segundo cria uma pessoa com espaço financeiro, que troca a senha no primeiro acesso. Senha esquecida, bloqueio e exclusão ficam em `/admin/users`.

O cadastro público em `/register` vem fechado; `REGISTRATION=open` o abre.

Para o Open Finance, não há nada a configurar na instalação: cada pessoa abre **Conexões** e cola as chaves da própria conta no Pluggy.

## Operar

No checkout do repositório:

| Para | Comando |
| --- | --- |
| Ver se está tudo de pé | `node scripts/production.mjs status` |
| Ver os logs | `node scripts/production.mjs logs` |
| Aplicar mudança de configuração | edite `~/.config/vintilha/vintilha.env` e rode `node scripts/production.mjs up` |
| Parar / subir, sem perder dados | `node scripts/production.mjs down` / `node scripts/production.mjs up` |
| Fazer um backup agora (profile `backup`) | `node scripts/production.mjs backup` |
| Instalar uma versão publicada | workflow **Deploy** no GitHub, com a tag; é automático a cada release |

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
