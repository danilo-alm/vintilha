# Arquitetura técnica

O Vintilha é um monólito modular TypeScript/Node.js. Web e worker são entradas distintas que compartilham domínio, casos de uso e composição de serviços. Desenvolvimento e homologação usam dados financeiros pessoais sintéticos; produção privada continua bloqueada até cumprir os [critérios de aceite](entrega-e-aceite.md).

## Stack

| Área                    | Tecnologia ou decisão                                           | Fronteira                                                                                                 |
| ----------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Runtime e interface     | Node.js LTS, TypeScript estrito, React, Next.js App Router      | Páginas e Route Handlers são entrypoints; não contêm regras financeiras.                                  |
| Componentes             | Tailwind CSS, shadcn/ui e Radix                                 | Componentes do produto aplicam o sistema visual e os requisitos de acessibilidade.                        |
| Formulários e contratos | React Hook Form, Zod                                            | Validar entradas nas fronteiras; domínio mantém tipos próprios.                                           |
| Localização e tabelas   | next-intl, TanStack Table/Query                                 | pt-BR e inglês; idioma não muda moeda, fuso ou regra de negócio.                                          |
| Persistência            | PostgreSQL, Drizzle e migrations SQL versionadas                | Repositórios ficam nos adaptadores. Valores financeiros são cifrados pela aplicação.                      |
| Isolamento              | Autorização por tenant e PostgreSQL RLS                         | RLS complementa o escopo explícito dos serviços; ver [guia](rls.md).                                      |
| Criptografia            | AES-256-GCM e envelope; Google Cloud KMS aprovado para produção | KeyProvider separa a chave de dados da aplicação. Estado e limites em [chaves](criptografia-e-chaves.md). |
| Fila e processamento    | pg-boss no PostgreSQL                                           | Worker executa jobs autorizados por tenant e finalidade. Ver [operação do worker](worker.md).             |
| Arquivos                | S3 compatível; RustFS local                                     | Anexos e PDFs são cifrados antes de persistir no storage.                                                 |
| Precisão financeira     | decimal.js e strings decimais nos contratos                     | Não usar ponto flutuante binário para valores financeiros.                                                |
| Autenticação            | Better Auth                                                     | Sessões e MFA; cadastro público permanece fechado.                                                        |
| Testes                  | Vitest, PostgreSQL/RustFS descartáveis e Playwright             | Seguir a [estratégia de testes](estrategia-de-testes.md).                                                 |

As versões concretas estão em `package.json` e `package-lock.json`; os arquivos de Compose e o `.env.example` descrevem os ambientes. Dependências externas não autorizam alterar a arquitetura sem decisão registrada.

## Organização do código

- `src/modules/<módulo>/domain`: entidades, invariantes e cálculos sem acesso a rede, banco ou SDK.
- `src/modules/<módulo>/application`: casos de uso e portas internas; cada operação privada recebe autorização explícita.
- `src/adapters/`: PostgreSQL/Drizzle, armazenamento, criptografia, filas e APIs externas.
- `src/bootstrap/`: composição de adaptadores e serviços para web e worker.
- `src/entrypoints/` e `src/app/`: tradução entre HTTP/interface e casos de uso autorizados.

Adaptadores falsos ficam restritos aos testes. Não reintroduzir rotas, APIs ou fixtures da antiga demo/sandbox.

## Persistência e autorização

O domínio depende de interfaces internas, nunca de Drizzle, PostgreSQL, pg-boss ou SDKs de fornecedores. Toda leitura ou escrita privada exige tenant e autorização no caso de uso, revalidada junto à persistência. Consultas incluem escopo explícito; RLS é uma barreira complementar e falha fechada sem contexto válido.

Web e worker usam roles restritas. Migrations, bootstrap e manutenção usam processos e credenciais separados. Nenhuma configuração normal pode elevar `DATABASE_URL` para uma role administrativa. Toda nova tabela com `tenant_id` referencia `vintilha.tenants(id) ON DELETE CASCADE`, declara política/grants apropriados e recebe testes de integração.

D-36 determina que somente valores financeiros sejam cifrados. Datas financeiras, categorias, nomes, descrições e demais metadados ficam em colunas legíveis para consulta. Valores, saldos, limites, custos, quantidades e agregados financeiros não ficam em claro. O backend autorizado pode decifrar; não há promessa de E2EE. Veja [segurança multi-tenant](seguranca-multitenant.md).

## Cache de consultas privadas no navegador

> Em transição (D-54): o modelo descrito abaixo, de projeções por tela e invalidação deduzida pela URL, será substituído por sincronização por entidades. Siga o plano em [sincronização por entidades](sincronizacao-por-entidades.md).

O layout autenticado de `/app` mantém um `QueryClient` do TanStack Query **somente na memória da aba**, escopado ao tenant autorizado. As consultas ficam frescas por 60 segundos e são removidas após 15 minutos sem uso. A migração cobre visão geral (`/app`), contas e saldos, movimentações, importações, cartões e encargos, todas as telas de `/app/planning`, investimentos, patrimônio líquido e detalhes de contas, movimentações, importações, cartões, encargos, ativos, conciliações, partilhas e relatórios. Cada tela privada lê seus dados por uma única consulta cliente; Server Components recebem apenas parâmetros e o skeleton inicial. As respostas são projeções dos campos e linhas exibidos, com limites explícitos para coleções extensas.

As leituras passam por Route Handlers que validam a sessão e pelos casos de uso que revalidam autorização e tenant. As respostas mantêm `Cache-Control: private, no-store`, e os `fetch` do navegador usam `cache: no-store`. As chaves incluem os IDs e filtros que alteram o resultado. Após uma escrita confirmada, somente os prefixos de consultas afetados são invalidados; consultas visíveis são relidas e resultados inativos removidos. Isso inclui dependências cruzadas, como saldos, pagamentos de cartões, projeções, sugestões de crédito em ativos, nomes de destinos de importação e `changedSince` dos relatórios. Visões salvas e anexos não alteram valores: invalidam só a lista de visões e o detalhe da movimentação. Pré-visualizações de importação, tarifas de cartão e cenários não invalidam dados. Toda rota privada de escrita precisa ter recursos mapeados em `privateMutationResources` ou uma isenção justificada no teste de cobertura (`tests/unit/private-query.test.ts`), para que uma rota nova não fique sem invalidação. A interface não recalcula saldos de forma otimista.

O cache não persiste em localStorage, IndexedDB nem service worker. Sair da conta, desmontar a área privada, trocar de tenant ou detectar sessão expirada limpa os resultados; avisos entre abas também descartam consultas e encaminham a tela para login ou troca de senha. Respostas `403 forbidden` por falta de permissão não são tratadas como sessão expirada. Veja [segurança multi-tenant](seguranca-multitenant.md).

## Integrações e jobs

Todos os fornecedores ficam atrás de conectores internos. Atualmente, a brapi fornece dados públicos de mercado com cache compartilhado; Polp (Open Finance via API v2/Celcoin) tem integração exclusivamente sandbox; OpenAI ainda não faz chamadas de produto. O adaptador Brevo está disponível no worker, mas nenhum fluxo está autorizado a enviar e-mail. Open Finance em desenvolvimento/homologação usa sandbox Polp, selecionado no bootstrap por configuração fechada; consentimento e prévia precedem a confirmação inicial, e o worker aplica a mesma importação idempotente. Produção real permanece bloqueada; testes automatizados usam servidor falso em loopback. Consulte [conectores](conectores-externos.md), [mercado](dados-de-mercado.md), [Open Finance](open-finance.md) e [e-mail](email-transacional.md).

Jobs precisam ser idempotentes, carregar somente referências e metadados mínimos e revalidar autorização no tenant. Falhas e diagnósticos não podem incluir segredos, tokens ou conteúdo financeiro. PDF é renderizado pelo worker com Chromium e salvo cifrado; o download entrega somente artefato pronto.

## Ambientes

- **Desenvolvimento:** Compose com web, worker, PostgreSQL, RustFS e Redis, volumes persistentes e bootstrap operacional separado. Use [ambiente de desenvolvimento](ambiente-desenvolvimento.md).
- **Homologação:** Compose isolado, builds otimizados, infraestrutura própria e dados pessoais sintéticos. As flags de homologação permitem o runtime privado e KEK local, mas não classificam os dados. Use [ambiente de homologação](ambiente-homologacao.md).
- **Produção:** serviços externos para PostgreSQL e storage, sem fallback para serviços locais. O uso financeiro privado só poderá ser habilitado após o aceite operacional e de recuperação; a aprovação do desenho de KMS não equivale à configuração/validação de produção.

Configuração, credenciais e comandos operacionais estão em [configuração](configuracao.md) e [operação self hosted](operacao-self-hosted.md). Não versionar `.env` real, senhas, chaves ou dados pessoais.
