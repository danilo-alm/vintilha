# RLS: como funciona e como será usado

Atualização de 02/11/2026: as [migrations e testes da fundação persistente](fundacao-persistente.md#rls-e-processos) implementam políticas para espaços, contas e pedidos idempotentes, com roles separadas e contexto transacional. Testes usam PostgreSQL real e duas roles de runtime. Autenticação tem schema/grants próprios; módulos futuros e topologia de produção ainda não têm aceite. Os exemplos conceituais abaixo permanecem explicação, não o inventário atual.

Estado: RLS aprovado pela decisão D-24; políticas e testes ainda não implementados. Este guia explica o comportamento esperado e complementa a [segurança multi-tenant](seguranca-multitenant.md). Os exemplos são sintéticos, não um schema ou uma migração pronta.

## A ideia

RLS significa Row-Level Security: o PostgreSQL aplica políticas que determinam quais linhas uma conexão pode consultar ou alterar. Os privilégios normais, como `SELECT` e `UPDATE`, continuam necessários; as políticas restringem as linhas acessíveis. [PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

No projeto, o tenant é a fronteira dos dados privados. Ter um único administrador humano não impede um erro de programação de misturar dados de dois tenants. RLS acrescenta uma verificação no banco para ajudar a conter esse tipo de erro.

Exemplo de registros persistidos:

| Registro | Tenant | Conteúdo financeiro |
| --- | --- | --- |
| Lançamento 1 | A, acessível por Ana | Ciphertext |
| Lançamento 2 | B, acessível por Bruno | Ciphertext |
| Lançamento 3 | A, acessível por Ana | Ciphertext |

Se o backend autorizou Ana no tenant A e estabeleceu esse contexto na transação, a consulta ilustrativa abaixo deve retornar somente os lançamentos 1 e 3, mesmo sem um filtro explícito de tenant:

```sql
SELECT * FROM transactions;
```

Essa garantia depende das políticas corretas e de uma role sujeita a elas. Os repositórios continuam usando escopo explícito: a consulta sem filtro serve apenas para demonstrar a defesa adicional.

## Leitura e escrita

As políticas precisam cobrir as operações usadas pelo domínio:

| Elemento | Responsabilidade |
| --- | --- |
| `USING` | Definir quais linhas existentes a role pode enxergar, atualizar ou excluir, conforme o comando. |
| `WITH CHECK` | Validar o pertencimento das linhas inseridas e das novas versões produzidas por uma atualização. |
| Grants | Conceder apenas as operações necessárias nas tabelas, schemas e demais objetos. |

No nosso exemplo, Bruno não pode ler/excluir uma linha de A, inserir em A ou mover uma linha de B para A pela conexão normal. Habilitar RLS sem política aplicável produz negação por padrão para o acesso sujeito a RLS. [Políticas PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

## Caminho de uma requisição

1. Better Auth autentica a pessoa.
2. O backend valida sua participação no tenant escolhido e sua permissão para a ação. Um ID enviado pelo navegador não comprova esse acesso.
3. O adaptador de persistência abre uma transação na conexão normal, com role restrita.
4. Define o tenant autorizado apenas naquela transação, por configuração local parametrizada, como `set_config(..., ..., true)`. O nome da configuração será definido na implementação.
5. As consultas usam a mesma conexão/transação e passam pelas políticas do banco.
6. Commit ou rollback encerra o contexto local. Testes verificam que o pool não reutiliza contexto de outro tenant; não haverá tenant privado padrão na sessão.

`SET LOCAL` e `set_config` com escopo local permitem limitar a configuração à transação. Não usar um `SET` persistente na sessão compartilhada. [SET](https://www.postgresql.org/docs/current/sql-set.html), [set_config](https://www.postgresql.org/docs/current/functions-admin.html)

Sem contexto válido, o acesso normal às linhas privadas deve ser negado, inclusive após falhas ou rollback. O adaptador exige contexto válido e as políticas não podem tratar contexto ausente como acesso global. Contexto malformado deve falhar sem liberar dados. Worker, relatórios, IA, exportações e API/MCP seguem a mesma autorização; um job não ganha acesso global por estar no servidor.

Better Auth autentica na aplicação. Usar PostgreSQL hospedado no Supabase não preenche automaticamente `auth.uid()` para nossas conexões Drizzle; a integração de identidade/contexto será explícita e testada.

## Roles e acesso administrativo

Exclusão de conta (D-49): a role web tem `DELETE` em `vintilha.tenants`, ainda sujeito à política de tenant, e as demais tabelas são apagadas por `ON DELETE CASCADE`, executado pelo dono da tabela. Ela segue sem `DELETE` nessas tabelas. Ver [painel administrativo](painel-administrativo.md#o-que-mudou-nas-barreiras-do-banco).

A role normal não será superusuária, não terá `BYPASSRLS`, não será dona das tabelas nem poderá assumir uma role administrativa. Owners normalmente ignoram RLS; `FORCE ROW LEVEL SECURITY` pode submetê-los às políticas, mas não impede que um owner autorizado altere a configuração. Superusuários e roles com `BYPASSRLS` ignoram RLS. [Limites do PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

Por isso, migrações e manutenção precisam de [credenciais separadas](administracao-e-manutencao.md). A conta de administrador do aplicativo continua usando o fluxo autorizado da aplicação; não usa a senha administrativa do banco no navegador.

Catálogos globais, autenticação e schema do pg-boss precisam de regras próprias. Aplicar políticas conforme o modelo de cada tabela, sem instalar uma política genérica em estruturas de terceiros. Revisar também views, funções privilegiadas e relacionamentos, para não criar caminhos alternativos de acesso.

## Relação com a criptografia

RLS controla o acesso às linhas. AES-256-GCM/envelope protege o conteúdo privado persistido, e o KMS protege as DEKs. No exemplo, o banco filtra pelo identificador operacional de tenant; o backend autorizado decifra o conteúdo retornado. A [classificação dos metadados](metadados-consultaveis.md) está aprovada; o schema físico e as políticas ainda não foram implementados.

RLS não cifra dados nem autoriza arquivos S3 ou operações KMS. Também não impede acesso por quem controla o backend: o contexto é definido pela aplicação e uma execução arbitrária com suas permissões pode alterá-lo. Permanecem necessários autorização, consultas parametrizadas, credenciais restritas, proteção dos processos e auditoria.

## Validação exigida

- Role real de execução, com dois tenants: consulta sem filtro não retorna linhas alheias.
- Inserção com tenant alheio, troca indevida de tenant e atualização/exclusão cruzada são recusadas ou não afetam linhas alheias, conforme o comando.
- Ausência de contexto, contexto inválido, erro, rollback e reuso do pool não liberam dados privados.
- Worker e demais fluxos mantêm o isolamento; runtime não tem ownership, `BYPASSRLS` ou caminho de elevação administrativa.
- Migrações, backup/restauração e manutenção preservam políticas e grants, conforme [administração](administracao-e-manutencao.md) e [aceite](entrega-e-aceite.md).
