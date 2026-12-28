# Vintilha

Programa self-hosted de gestão financeira pessoal para o Brasil. Está em beta em `vintilha.com`, só para o dono. Agentes de IA começam por [AGENTS.md](AGENTS.md), que tem as regras e o índice da documentação; o que o produto é e faz está no [contrato do produto](docs/contrato-produto.md).

## Desenvolvimento

Precisa de Docker com Compose v2, Node.js 26 (`.nvmrc`) e pnpm 12 (se o seu for outro, ele baixa a versão de `package.json` sozinho). No servidor, basta o Node.js. Use só identidades e valores inventados.

```sh
pnpm install
pnpm dev:up       # web, worker, PostgreSQL, Garage e Redis; prepara credenciais e banco na primeira vez
pnpm dev:check    # confere banco, chaves, bucket e endpoints
```

Abra `http://localhost:3000` e crie uma conta em `/register`. Para desenvolver com sincronização de código, use `pnpm dev:watch` no lugar de `dev:up`, com um único processo por checkout. `pnpm dev:down` para tudo e preserva os dados.

Também dá para criar contas pelo terminal, como em produção: `pnpm dev:provision-admin` e `pnpm dev:provision`.

Mais em [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md).

## Gerenciar a produção

Entre no servidor com `ssh vintilha@vps.daniloalm.cc`: o terminal já abre em `/srv/vintilha`.

**Contas.** Os dois comandos perguntam e-mail, nome e senha, que não aparece ao digitar. Use e-mails diferentes: a conta de admin cuida do serviço em `/admin` e não tem finanças.

```sh
node scripts/production.mjs provision-admin   # administrador
node scripts/production.mjs provision         # pessoa com espaço financeiro; troca a senha no primeiro acesso
```

**Dia a dia.**

| Para | Comando |
| --- | --- |
| Ver se está tudo de pé | `node scripts/production.mjs status` |
| Ver os logs | `node scripts/production.mjs logs` |
| Editar a configuração | `nano ~/.config/vintilha/vintilha.env`, depois `node scripts/production.mjs up` |
| Parar / subir, sem perder dados | `node scripts/production.mjs down` / `node scripts/production.mjs up` |
| Instalar uma versão publicada | workflow **Deploy** no GitHub, com a tag; é automático a cada release |

**Senha esquecida, bloqueio e exclusão de conta** ficam em `/admin/users`. As chaves em `~/.config/vintilha/keys` e o `INSTALLATION_ID` precisam de uma cópia fora do servidor: sem eles os dados não podem ser lidos.

Instalação, releases e cópias do banco: [operação](docs/operacao.md).

## Verificar uma mudança

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test <arquivos>
```

Integração, navegador e o que testar em cada caso: [estratégia de testes](docs/estrategia-de-testes.md).

## Outros ambientes

| Ambiente | Estado | Guia |
| --- | --- | --- |
| Homologação | Beta com dados sintéticos, imagens do GHCR | [Homologação](docs/ambiente-homologacao.md) |
| Produção | Instalação completa em servidor próprio, configurada em `~/.config/vintilha/vintilha.env` | [Operação](docs/operacao.md) e [critérios de aceite](docs/entrega-e-aceite.md) |

Licenças de terceiros: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
