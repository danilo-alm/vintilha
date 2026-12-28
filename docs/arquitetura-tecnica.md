# Arquitetura técnica

O Vintilha é um monólito modular TypeScript/Node.js. Web e worker são entradas distintas que compartilham domínio, casos de uso e composição de serviços. Desenvolvimento e homologação usam dados financeiros pessoais sintéticos; a produção é usada só pelo dono (D-69), e abri-la a outras pessoas depende dos [critérios de aceite](entrega-e-aceite.md).

## Stack

| Área | Tecnologia ou decisão | Fronteira |
| --- | --- | --- |
| Runtime e interface | Node.js LTS, TypeScript estrito, React, Next.js App Router | Páginas e Route Handlers são entrypoints; não contêm regras financeiras. |
| Componentes | Tailwind CSS, shadcn/ui e Radix | Componentes do produto aplicam o sistema visual e os requisitos de acessibilidade. |
| Formulários e contratos | React Hook Form, Zod | Validar entradas nas fronteiras; domínio mantém tipos próprios. |
| Localização e tabelas | next-intl, TanStack Table/Query | pt-BR e inglês; idioma não muda moeda, fuso ou regra de negócio. |
| Persistência | PostgreSQL, Drizzle e migrations SQL versionadas | Repositórios ficam nos adaptadores. Valores financeiros são cifrados pela aplicação. |
| Isolamento | Autorização por tenant e PostgreSQL RLS | RLS complementa o escopo explícito dos serviços; ver [guia](rls.md). |
| Criptografia | AES-256-GCM e envelope; chave em arquivo no servidor | KeyProvider separa a chave de dados da aplicação. Estado e limites em [chaves](criptografia-e-chaves.md). |
| Fila e processamento | pg-boss no PostgreSQL | Worker executa jobs autorizados por tenant e finalidade. Ver [operação do worker](worker.md). |
| Arquivos | S3 compatível; Garage local | Anexos e PDFs são cifrados antes de persistir no storage. |
| Precisão financeira | decimal.js e strings decimais nos contratos | Não usar ponto flutuante binário para valores financeiros. |
| Autenticação | Better Auth | Sessões e MFA; cadastro público pelo caso de uso próprio (D-59). |
| Testes | Vitest, PostgreSQL/Garage descartáveis e Playwright | Seguir a [estratégia de testes](estrategia-de-testes.md). |

As versões concretas estão em `package.json` e `pnpm-lock.yaml`. O gerenciador é o pnpm (D-100): a raiz, `mobile/`, `tools/homolog-runtime` e `tools/worker-runtime` instalam separados, cada um com o próprio lock e `pnpm-workspace.yaml`, que aqui só guarda configurações; os arquivos de Compose e o `.env.example` descrevem os ambientes. Dependências externas não autorizam alterar a arquitetura sem decisão registrada.

## Organização do código

- `src/modules/<módulo>/domain`: entidades, invariantes e cálculos sem acesso a rede, banco ou SDK.
- `src/modules/<módulo>/contracts`, `commands` e `read-models`: validação, regras de escrita e de leitura, puras e compartilhadas ([código único](sincronizacao-por-entidades.md#código-único-regra-obrigatória)).
- `src/modules/<módulo>/application`: casos de uso e portas internas; cada operação privada recebe autorização explícita.
- `src/adapters/`: PostgreSQL/Drizzle, armazenamento, criptografia, filas e APIs externas.
- `src/bootstrap/`: composição de adaptadores e serviços para web e worker.
- `mobile/`: aplicativo Expo, que importa o código compartilhado de `src/` ([aplicativo para celular](app-mobile.md)).
- `src/entrypoints/` e `src/app/`: tradução entre HTTP/interface e casos de uso autorizados.

Adaptadores falsos ficam restritos aos testes. Não reintroduzir rotas, APIs ou fixtures da antiga demo/sandbox.

## Persistência e autorização

O domínio depende de interfaces internas, nunca de Drizzle, PostgreSQL, pg-boss ou SDKs de fornecedores. Toda leitura ou escrita privada exige tenant e autorização no caso de uso, revalidada junto à persistência. Consultas incluem escopo explícito; RLS é uma barreira complementar e falha fechada sem contexto válido.

Web e worker usam roles restritas. Migrations, bootstrap e manutenção usam processos e credenciais separados. Nenhuma configuração normal pode elevar `DATABASE_URL` para uma role administrativa. Toda nova tabela com `tenant_id` referencia `vintilha.tenants(id) ON DELETE CASCADE`, declara política/grants apropriados e recebe testes de integração.

O que é cifrado e o que fica legível: [segurança multi-tenant](seguranca-multitenant.md#o-que-é-protegido).

## Dados no navegador

As telas de `/app` calculam no navegador, a partir de entidades mantidas só na memória da aba, com os mesmos modelos de leitura do servidor. Como funciona: [sincronização por entidades](sincronizacao-por-entidades.md). O que pode ficar no navegador e quando é limpo: [segurança](seguranca-multitenant.md#dados-no-navegador).

## Integrações e jobs

Todo fornecedor fica atrás de um conector interno, com a implementação em `src/adapters/connectors` e a escolha em `src/bootstrap`. O estado de cada um está em [conectores](conectores-externos.md).

Jobs precisam ser idempotentes, carregar somente referências e metadados mínimos e revalidar autorização no tenant. Falhas e diagnósticos não podem incluir segredos, tokens ou conteúdo financeiro. PDF é renderizado pelo worker com Chromium e salvo cifrado; o download entrega somente artefato pronto.

## Ambientes

[Desenvolvimento](ambiente-desenvolvimento.md) e [homologação](ambiente-homologacao.md) têm Compose próprio, com todos os serviços e só dados sintéticos. [Produção](operacao.md) sobe web e worker; PostgreSQL e storage são fornecidos pelo operador. Variáveis em [configuração](configuracao.md).
