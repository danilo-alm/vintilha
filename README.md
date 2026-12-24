# Vintilha

Serviço web de gestão financeira pessoal para o Brasil, por assinatura, hospedado e operado pelo dono. Ainda não está publicado. Agentes de IA começam por [AGENTS.md](AGENTS.md), que tem as regras e o índice da documentação; o que o produto é e faz está no [contrato do produto](docs/contrato-produto.md).

## Desenvolvimento

Precisa de Docker com Compose v2, Node.js `22.22.3` (`.nvmrc`) e npm `10.9.8`. Use só identidades e valores inventados.

```sh
npm ci
npm run dev:up       # web, worker, PostgreSQL, RustFS e Redis; prepara credenciais e banco na primeira vez
npm run dev:check    # confere banco, chaves, bucket e endpoints
```

Abra `http://localhost:3000` e crie uma conta em `/register`. Para desenvolver com sincronização de código, use `npm run dev:watch` no lugar de `dev:up`, com um único processo por checkout. `npm run dev:down` para tudo e preserva os dados.

A conta administrativa é criada uma vez, a partir de um JSON privado com `name`, `email` e `password` sintéticos:

```sh
npm run dev:provision-admin < /caminho/privado/admin-sintetico.json
```

Mais em [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md).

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
