# Row-Level Security (RLS)

RLS é uma barreira adicional de isolamento aplicada pelo PostgreSQL. As tabelas privadas atuais usam políticas com contexto transacional e roles de runtime separadas. A cobertura concreta está nas migrations e nos mapas de [módulos persistentes](modulos-persistentes.md), [módulos complementares](modulos-pendencias.md) e [worker](worker.md); qualquer tabela nova precisa acrescentar política, grants e testes.

## Fluxo de acesso

1. Better Auth autentica a pessoa; a aplicação identifica o espaço exclusivo e autoriza a ação.
2. O caso de uso abre uma transação usando role restrita e estabelece o tenant autorizado somente naquela transação.
3. Consultas também incluem escopo explícito. RLS filtra ou recusa operações inconsistentes com o contexto.
4. Commit ou rollback encerra o contexto, sem deixá-lo na conexão reutilizada pelo pool.

O worker cria uma autorização limitada ao proprietário, tenant e capacidades da tarefa, e revalida elegibilidade antes da persistência. Jobs não têm acesso global. Dados públicos compartilhados, como o catálogo de tickers, ficam em schema próprio sem `tenant_id` e não usam as políticas das tabelas privadas.

## Roles e administração

- Web e worker usam credenciais separadas, sem superuser, `BYPASSRLS`, ownership das tabelas, DDL ou capacidade de assumir roles administrativas.
- Migrations e manutenção usam processos e credenciais próprios. A conta admin do aplicativo não é uma credencial do banco.
- Exclusão de uma conta de acesso, conforme D-49, pode remover o tenant autorizado; as referências financeiras relacionadas são apagadas por `ON DELETE CASCADE`. A role runtime não recebe `DELETE` nas tabelas financeiras.
- Catálogos, identidade, fila e schemas operacionais exigem grants próprios. Não instalar política genérica em estruturas de terceiros, incluindo pg-boss.

## Limites de segurança

RLS não substitui a autorização dos casos de uso nem cifra conteúdo. AES-256-GCM/envelope protege valores financeiros persistidos; storage e chaves também têm controles próprios. RLS tampouco impede acesso por quem controla o backend autorizado, nem protege schemas sem tenant como se fossem privados.

## Requisitos para novas tabelas

- Toda tabela privada recebe `tenant_id REFERENCES vintilha.tenants(id) ON DELETE CASCADE`, RLS forçada e políticas adequadas a cada comando.
- Restrições relacionais impedem referências cruzadas entre tenants; a role recebe somente grants necessários.
- Contexto ausente, inválido, rollback e reuso de pool falham fechados.
- Testes de integração com PostgreSQL real cobrem pelo menos dois tenants, leitura sem filtro, escrita cruzada, atualização, exclusão e privilégios efetivos.

Não habilitar dados financeiros pessoais reais em produção antes do aceite de [segurança](seguranca-multitenant.md), [operação](administracao-e-manutencao.md) e [recuperação](entrega-e-aceite.md).
