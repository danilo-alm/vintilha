# Vintilha

Serviço web de gestão financeira pessoal para o Brasil, por assinatura, hospedado e operado pelo dono. Está em beta em `vintilha.com`, só para o dono. Agentes de IA começam por [AGENTS.md](AGENTS.md), que tem as regras e o índice da documentação; o que o produto é e faz está no [contrato do produto](docs/contrato-produto.md).

## Desenvolvimento

Precisa de Docker com Compose v2, Node.js `22.22.3` (`.nvmrc`) e npm `10.9.8`. Use só identidades e valores inventados.

```sh
npm ci
npm run dev:up       # web, worker, PostgreSQL, Garage e Redis; prepara credenciais e banco na primeira vez
npm run dev:check    # confere banco, chaves, bucket e endpoints
```

Abra `http://localhost:3000` e crie uma conta em `/register`. Para desenvolver com sincronização de código, use `npm run dev:watch` no lugar de `dev:up`, com um único processo por checkout. `npm run dev:down` para tudo e preserva os dados.

Também dá para criar contas pelo terminal, como em produção: `npm run dev:provision-admin` e `npm run dev:provision`.

Mais em [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md).

## Gerenciar a produção

Entre no servidor com `ssh vintilha@vps.daniloalm.cc`: o terminal já abre em `/srv/vintilha`.

**Contas.** Os dois comandos perguntam e-mail, nome e senha, que não aparece ao digitar. Use e-mails diferentes: a conta de admin cuida do serviço em `/admin` e não tem finanças.

```sh
npm run prod:provision-admin   # administrador
npm run prod:provision         # pessoa com espaço financeiro; troca a senha no primeiro acesso
```

**Dia a dia.**

| Para | Comando |
| --- | --- |
| Ver se está tudo de pé | `npm run prod:status` |
| Ver os logs | `npm run prod:logs` |
| Editar a configuração | `nano ~/.config/vintilha/vintilha.env`, depois `npm run prod:up` |
| Parar / subir, sem perder dados | `npm run prod:down` / `npm run prod:up` |
| Instalar uma versão publicada | workflow **Deploy** no GitHub, com a tag; é automático a cada release |

**Senha esquecida, bloqueio e exclusão de conta** ficam em `/admin/users`. As chaves em `~/.config/vintilha/keys` e o `INSTALLATION_ID` precisam de uma cópia fora do servidor: sem eles os dados não podem ser lidos.

Instalação, releases e cópias do banco: [operação](docs/operacao.md).

## Verificar uma mudança

```sh
npm run typecheck
npm run lint
npm run format:check
npm test -- <arquivos>
```

Integração, navegador e o que testar em cada caso: [estratégia de testes](docs/estrategia-de-testes.md).

## Outros ambientes

| Ambiente | Estado | Guia |
| --- | --- | --- |
| Homologação | Beta com dados sintéticos, imagens do GHCR | [Homologação](docs/ambiente-homologacao.md) |
| Produção | Instalação completa em servidor próprio, configurada em `~/.config/vintilha/vintilha.env` | [Operação](docs/operacao.md) e [critérios de aceite](docs/entrega-e-aceite.md) |

Licenças de terceiros: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
