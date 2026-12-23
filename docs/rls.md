# Row-Level Security (RLS)

Barreira do PostgreSQL que complementa a autorização por tenant dos casos de uso (D-24). Não a substitui, não cifra conteúdo e não protege contra quem controla o backend.

## Criar uma tabela privada

1. `tenant_id ... REFERENCES vintilha.tenants(id) ON DELETE CASCADE` (D-49).
2. Chaves e relações que impeçam referência a outro tenant.
3. RLS **forçada** e política para cada comando usado, igual à das tabelas vizinhas em `migrations/`.
4. Grants mínimos para `vintilha_web` e `vintilha_worker`. Tabela financeira não recebe `DELETE`: a remoção é uma lápide (`deletedAt`).
5. Valor financeiro só na coluna `secret` ([política de cifra](modulos-persistentes.md#política-de-cifra-d-36)). Atualize o mapa.
6. Coleção que a tela lê entra no mapa lógico `src/modules/sync/contracts/collections.ts` e no físico `src/adapters/postgres/sync-collections.ts`; tabela fora do mapa é recusada.
7. Inclusão na [exportação integral](exportacao-integral.md), se for dado da pessoa.
8. Testes de integração com PostgreSQL real e dois tenants: leitura sem filtro, escrita cruzada, atualização, exclusão por cascata, privilégios efetivos, contexto ausente ou inválido, rollback e reuso do pool.

Migração é um arquivo novo, numerado, em `migrations/`. Não altere o SQL de uma já aplicada; em desenvolvimento, apagar dados para mudar o esquema é permitido.

## Como o acesso acontece

1. Better Auth autentica; a aplicação identifica o espaço e autoriza a ação.
2. `TenantDatabase.run` abre a transação com a role restrita, revalida o acesso e define o tenant com `SET LOCAL`.
3. A consulta também filtra pelo tenant. A RLS recusa o que não combina com o contexto e falha fechada sem ele.
4. Commit ou rollback encerra o contexto, sem deixá-lo na conexão do pool.

O worker segue o mesmo caminho, com autorização limitada ao dono e às capacidades da tarefa.

## Fora do padrão, de propósito

- `vintilha_market`: dados públicos de bolsa, sem tenant.
- `vintilha_identity`: usado antes do tenant existir, com grants próprios.
- `vintilha_jobs` e `vintilha_queue`: estruturas operacionais. Não instale política genérica no schema do pg-boss.

As roles e o que cada processo recebe estão em [administração](administracao-e-manutencao.md#credenciais-por-processo).
