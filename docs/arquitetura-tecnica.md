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

O layout autenticado de `/app` mantém um `QueryClient` do TanStack Query **somente na memória da aba**, escopado ao tenant autorizado. A migração cobre as contas e seus saldos em `/app/accounts`, a lista filtrada de lançamentos em `/app/transactions`, as coleções de importações em `/app/imports` e cartões em `/app/cards`. As coleções de importações e cartões usam uma única consulta HTTP autorizada por tela: a primeira reúne os campos exibidos dos lotes e só os campos mínimos dos destinos referenciados; a segunda reúne o resumo de cartões, as três bases do mês e somente os identificadores e apelidos das contas ativas. O caso de uso de cartões deriva os dados de uma leitura consistente dos cartões e uma leitura do razão para obter pagamentos; o recorte mensal é calculado no servidor. Na primeira visita, o servidor entrega o skeleton do módulo enquanto o navegador busca os dados; uma revisita recente usa o resultado em memória. As leituras usam Route Handlers de sessão, com autorização por tenant nos casos de uso e respostas `Cache-Control: private, no-store`. Chaves distintas incluem todos os filtros da consulta. Escritas confirmadas de cartões, contas, movimentos e importações invalidam a coleção de cartões quando podem afetá-la; prévias não invalidam dados. O cache não persiste em localStorage, IndexedDB nem service worker e é apagado ao sair da conta, desmontar a área privada ou trocar de tenant. Mudanças de sessão são sinalizadas às outras abas para limpar seus caches privados.

Após uma mutação confirmada pelo servidor, as consultas privadas relacionadas são invalidadas: consultas visíveis são relidas e resultados inativos são removidos para não mostrar valores antigos na próxima visita. Mudanças de importações, contas ou cartões invalidam a coleção de importações, para atualizar tanto os lotes quanto o nome e a instituição do destino. Linhas e agregados financeiros vêm novamente dos casos de uso; a interface não recalcula saldos de forma otimista. As páginas de visão geral, planejamento, detalhes de importação e outras páginas de detalhe continuam com leituras em Server Components e não fazem parte desta migração. A expansão deve levar cada leitura exibida para uma única fonte de dados, preservar o carregamento inicial e medir o custo de navegação antes de remover leituras do servidor.

## Integrações e jobs

Todos os fornecedores ficam atrás de conectores internos. Atualmente, a brapi fornece dados públicos de mercado com cache compartilhado; Polp (Open Finance via API v2/Celcoin) tem integração exclusivamente sandbox; OpenAI ainda não faz chamadas de produto. O adaptador Brevo está disponível no worker, mas nenhum fluxo está autorizado a enviar e-mail. Open Finance em desenvolvimento/homologação usa sandbox Polp, selecionado no bootstrap por configuração fechada; consentimento e prévia precedem a confirmação inicial, e o worker aplica a mesma importação idempotente. Produção real permanece bloqueada; testes automatizados usam servidor falso em loopback. Consulte [conectores](conectores-externos.md), [mercado](dados-de-mercado.md), [Open Finance](open-finance.md) e [e-mail](email-transacional.md).

Jobs precisam ser idempotentes, carregar somente referências e metadados mínimos e revalidar autorização no tenant. Falhas e diagnósticos não podem incluir segredos, tokens ou conteúdo financeiro. PDF é renderizado pelo worker com Chromium e salvo cifrado; o download entrega somente artefato pronto.

## Ambientes

- **Desenvolvimento:** Compose com web, worker, PostgreSQL, RustFS e Redis, volumes persistentes e bootstrap operacional separado. Use [ambiente de desenvolvimento](ambiente-desenvolvimento.md).
- **Homologação:** Compose isolado, builds otimizados, infraestrutura própria e dados pessoais sintéticos. As flags de homologação permitem o runtime privado e KEK local, mas não classificam os dados. Use [ambiente de homologação](ambiente-homologacao.md).
- **Produção:** serviços externos para PostgreSQL e storage, sem fallback para serviços locais. O uso financeiro privado só poderá ser habilitado após o aceite operacional e de recuperação; a aprovação do desenho de KMS não equivale à configuração/validação de produção.

Configuração, credenciais e comandos operacionais estão em [configuração](configuracao.md) e [operação self hosted](operacao-self-hosted.md). Não versionar `.env` real, senhas, chaves ou dados pessoais.
