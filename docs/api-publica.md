# API pública e MCP

Acesso de leitura aos dados do próprio usuário (RF-30). Entregue em desenvolvimento em 02/11/2026. Os contratos vivem em `src/modules/api-tokens` e o documento OpenAPI é público em `GET /api/v1/openapi`, porque descreve o contrato e não contém dados.

## Tokens

Criados e revogados em Configurações (`/api/tokens`). O token aparece uma única vez; depois só restam o hash SHA-256 e o prefixo. Tem 256 bits aleatórios, nome, escopos e validade opcional. Formato: `vtl_<tenant>_<id>_<segredo>`. O tenant no token só diz onde procurar: trocá-lo não abre outro espaço, porque o hash é conferido na tabela daquele tenant, sob RLS.

**Só leitura, por construção.** `BetterAuthAccess.authorize` recusa qualquer capacidade que não termine em `:read` quando a sessão vem de um token, então nenhum escopo ou rota transforma um token em escrita. A sessão de token carrega um marcador com o caractere NUL, que um cabeçalho HTTP não pode conter: enviar o token no `Cookie` não é aceito.

Escopos: `accounts`, `ledger`, `cards`, `planning`, `investments`, `reports`. O escopo é conferido na rota, antes do caso de uso. Bloqueio do usuário e troca obrigatória de senha também valem para o token, pela mesma verificação de identidade.

Ainda não há limite de requisições por token. Isso precisa existir antes de a API sair do ambiente de desenvolvimento.

## API

`Authorization: Bearer <token>`. Respostas em `{ "data": ... }`.

| Rota | Escopo | Conteúdo |
| --- | --- | --- |
| `GET /api/v1/accounts` | `accounts` | Contas |
| `GET /api/v1/balances` | `accounts` | Saldos calculados |
| `GET /api/v1/transactions` | `ledger` | Movimentos e totais, com os filtros da interface |
| `GET /api/v1/categories` | `ledger` | Categorias e tags |
| `GET /api/v1/cards` | `cards` | Cartões e faturas pendentes |
| `GET /api/v1/budgets` | `planning` | Orçamentos do mês |
| `GET /api/v1/agenda` | `planning` | Vencimentos e recebimentos |
| `GET /api/v1/net-worth` | `investments` | Composição do patrimônio |
| `GET /api/v1/portfolio` | `investments` | Posições |

## MCP

`POST /api/mcp`, com o mesmo token. Servidor sem estado: respostas JSON, sem sessão e sem mensagens iniciadas pelo servidor (`GET` e `DELETE` respondem 405). Métodos: `initialize`, `ping`, `tools/list`, `tools/call`. `tools/list` mostra só as ferramentas dentro dos escopos do token, e nenhuma escreve. Erros internos não vazam detalhes.

Exemplo de configuração em um cliente MCP compatível com HTTP:

```json
{ "url": "http://localhost:3000/api/mcp", "headers": { "Authorization": "Bearer <token>" } }
```
