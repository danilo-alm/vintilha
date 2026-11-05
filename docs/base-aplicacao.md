# Registro da primeira fatia: contas sintéticas

> **Registro histórico:** as rotas `/demo`, `/sandbox` e `/api/sandbox` e a aplicação sintética descritas nesta página foram removidas em 02/11/2026. O fluxo atual é persistente e está descrito em [fundação persistente](fundacao-persistente.md).

**Atualização em 01/11/2026:** o [ciclo local de contas e lançamentos](ciclo-local-contas-lancamentos.md) acrescentou movimentos manuais e resultados calculados. Os [cenários reutilizáveis](cenarios-sinteticos.md) permitem carregar conjuntos fictícios pela interface sem cadastro repetido. O conteúdo abaixo registra a entrega histórica de 31/10; não descreve todos os fluxos atuais. A autorização do usuário permite avançar em memória sem aguardar a etapa B, mantendo bloqueado o uso de dados privados reais.

Estado em 31/10/2026: implementação parcial de RF-01, RF-23 a RF-28, exclusivamente sintética e sem persistência. O [plano revisável](plano-implementacao.md) foi registrado antes de alterar código e mantém RF-01 a RF-30 no escopo. Nenhuma etapa financeira está concluída.

A atualização de 01/11/2026 integra os fluxos funcionais à mesma composição visual da demo e acrescenta gráficos calculados com evidências. Consulte [interface funcional e matriz atual](interface-funcional.md). As evidências abaixo descrevem a base anterior, não o total de testes do novo ciclo.

## Organização posterior em páginas

O pedido D-27 separou a demo em visão geral, contas, movimentações, cartões e preparação de investimentos. A entrada ficou compacta; a descrição da composição original abaixo é histórica. Rotas, limites, estado compartilhado e evidências desta mudança estão em [navegação por área](navegacao-por-area.md).

## O que está implementado

- `/`: entrada honesta, sem valores fictícios apresentados como saldos reais. Oferece criar espaço de teste quando habilitado; explica os limites e o que vem depois.
- `/demo`: dashboard anterior preservado, com números definidos nas fixtures e privacidade visual própria.
- `/modules`: catálogo completo agrupado, distinguindo implementação parcial de requisito futuro.
- `/sandbox`: resumo da quantidade de contas do espaço, sem zeros financeiros inventados.
- `/sandbox/accounts`, `/new`, `/[id]`, `/[id]/edit`: lista ativa/arquivada, criação, detalhe, edição, favorito e arquivo/restauração. Apelido fictício, instituição opcional, tipo e BRL. Favoritas vêm primeiro, sem prioridade por instituição. Sem logo usa ícone/nome; cores só onde já validadas.
- Endpoints `/api/sandbox/session`, `/api/sandbox/accounts` e `/api/sandbox/accounts/[id]`: token opaco no cookie HttpOnly/SameSite Strict; verificação no servidor em cada operação. Tenant/ator/capacidades não são aceitos do cliente. Repositório confere contexto emitido pelo adaptador, escopo, expiração e revogação.
- Validação Zod de entradas estritas, limite de corpo de 4 KiB, proteção de origem em mutações, erros sanitizados, respostas sem IDs internos de tenant/ator e `Cache-Control: private, no-store` na API. Versão de conta impede sobrescrita silenciosa entre abas; conflito preserva o formulário e aponta à versão atual.
- Vazio, validação de campo com foco/erro associado, carregamento, erro recuperável, conta indisponível e espaço expirado/encerrado. Mensagens pt-BR/en equivalentes, preferências de idioma/tema existentes e reflow responsivo.

O token dá acesso somente aos próprios exemplos daquele espaço. **Não é autenticação de usuário ou autorização de produção.** Não há senha, cadastro, Better Auth, MFA, participação familiar, admin real, RLS ou criptografia. Não transportar essa identidade sintética para o adaptador de produção.

Cada espaço usa tenant/ator aleatórios no servidor e dura até duas horas. Encerrar remove o espaço e faz navegação completa para descartar estado cliente. Reinício pode perder todos os exemplos; HMR pode preservar a instância em memória, mas não há garantia. Limites operacionais temporários: 100 espaços simultâneos por processo e 50 contas por espaço. Não representam limite do produto nem do Meu Pluggy. Um processo, sem réplicas; não são políticas definitivas de sessão, armazenamento ou permissões.

Não há saldo inicial, cálculo financeiro, livro de movimentos, importação, sincronização, anexos, fila ou chamada de IA/mercado/banco. Não foram gravados dados em PostgreSQL, S3 ou disco de aplicação. Preferências públicas de idioma/tema continuam cookie/localStorage; o sandbox usa memória do processo. Não inserir dados reais nos formulários.

## Organização e arquivos

| Caminho                                                                     | Responsabilidade                                                                 |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `src/modules/accounts/domain/account.ts`                                    | Identificação da conta e projeção mínima, sem saldos ou fornecedor.              |
| `src/modules/accounts/application`                                          | Casos de uso, validação e contrato de repositório.                               |
| `src/modules/access/application/access.ts`                                  | Porta de acesso/capacidades desta fatia e falhas internas.                       |
| `src/adapters/synthetic/workspace.ts`                                       | Identidade/escopo temporários, repositório em memória, revogação e concorrência. |
| `src/bootstrap/synthetic.ts`, `src/entrypoints`                             | Composição server-only e tradução HTTP/páginas para casos de uso.                |
| `src/app/sandbox`, `src/app/api/sandbox`, `src/modules/accounts/components` | Entradas Next.js e interface de contas.                                          |
| `src/components/layout/workspace-shell.tsx`                                 | Navegação e preferências compartilhadas.                                         |
| `src/modules/institutions/catalog.ts`, `src/modules/roadmap/catalog.ts`     | Catálogos públicos de identificação e escopo, sem vínculos privados.             |
| `src/app/page.tsx`, `src/app/demo`, `src/app/modules`, `src/messages`       | Entrada, demo separada, catálogo e traduções.                                    |
| `Dockerfile`, `.dockerignore`, `compose.yaml`, `compose.production.yaml`    | Empacotamento web e desenvolvimento com live reload.                             |
| `tests/unit`, `tests/e2e`, `vitest.config.mts`, `playwright.config.ts`      | Verificações da fatia e regressão da demo.                                       |

## Executar sem Docker

```sh
npm ci
VINTILHA_SANDBOX_ENABLED=true npm run dev
```

Acesse [localhost:3000](http://localhost:3000). O sandbox é opt-in: sem a variável, só a entrada/catálogo/demo ficam disponíveis. `NODE_ENV=production` o recusa mesmo com a flag habilitada. `.env` local é opcional e ignorado no Git; o [.env.example](../.env.example) distingue variáveis usadas e contratos futuros. Não copie nem preencha as variáveis de infraestrutura para esta etapa.

## Docker e configuração atual

As instruções de Compose desta primeira fatia são históricas. A aplicação persistente agora tem seu próprio fluxo de desenvolvimento, descrito em [fundação persistente](fundacao-persistente.md#executar-a-primeira-fatia-persistente). Não use os comandos sintéticos desta página para iniciar o fluxo atual.

Para serviços de desenvolvimento em Docker, use `npm run dev:up`; para iniciar com Compose Watch, use `npm run dev:watch`; para parar, use `npm run dev:down`; e para consultar, use `npm run dev:status`. Esses comandos passam por `scripts/development.mjs`, que prepara/verifica `.secrets/development` antes de chamar Compose. Essa pasta contém configuração por serviço e arquivos de credenciais/chaves locais; mantenha-a privada e fora do Git. A preparação é idempotente e se recusa a regenerar chaves ausentes quando encontra volumes persistentes. Configurações públicas de portas e endpoints locais podem ser ajustadas no `.env` baseado em `.env.example`; o wrapper impede que o Compose carregue o `.env` implicitamente e passa os valores validados de forma controlada.

O Compose de produção não é um instalador operacional: o uso de dados financeiros reais em produção continua bloqueado até a validação operacional e de recuperação descrita em [fundação persistente](fundacao-persistente.md). Não deduza configuração de produção a partir do fluxo local.

Fontes consultadas em 31/10/2026 para o empacotamento: [Next instalado: output standalone](../node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md), [imagem oficial Node](https://github.com/nodejs/docker-node), [Compose Watch](https://docs.docker.com/compose/how-tos/file-watch) e [especificação Develop](https://docs.docker.com/reference/compose-file/develop/). Não houve mudança de condição de Pluggy, OpenAI, brapi, Supabase ou KMS a validar nesta fatia sem integração.

## Verificações locais reproduzíveis

```sh
npm run test
npm run lint
npm run typecheck
npm run check:messages
npm run format:check
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
```

Playwright usa uma cópia temporária permitida de código/configuração, sem `.env`, Git ou dados pessoais; `node_modules` é um symlink local, sem nova instalação. O servidor roda na porta 3100, alterável por `PLAYWRIGHT_PORT`, com sandbox e origem explícitos. Não disputa o lock do Next que estiver aberto no checkout; o diretório temporário é removido ao encerrar. A suíte usa desenvolvimento porque produção recusa o sandbox. `playwright-report/` e `test-results/` guardam relatório/capturas ignorados no Git; a verificação da imagem de produção é separada.

## Aceite e próxima etapa

Aceite da fatia: operações de metadados utilizáveis; entrada ausente/expirada e IDs de outro espaço recusados; contexto forjado não acessa repositório; escrita com contexto somente leitura falha; duas abas não sobrescrevem versões; arquivo/restauração preservam identificação; erros permitem recuperar; tradução não muda BRL/instituição; temas/reflow/axe verificados no recorte; imagens iniciam com usuário sem root, live reload funciona e produção recusa sandbox.

Próxima etapa recomendada: B do [plano](plano-implementacao.md), fechando usuário/tenant/espaço, capacidades/sessões/bootstrap, formato criptográfico/DEKs e metadados, RLS/roles/pools. Só então implementar Better Auth e persistência cifrada com testes de integração reais. As demais decisões financeiras, S3, fornecedores, administração e recuperação continuam em seus documentos. Nenhum requisito futuro é dado como concluído.

## Verificações executadas

Executadas em 31/10/2026, com dados sintéticos. As evidências não validam segurança de produção nem o catálogo financeiro completo.

| Verificação                             | Resultado e limite                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test`                          | 7 testes Vitest passaram: dois tenants, IDs cruzados, contextos forjados/somente leitura, expiração/revogação de grants, versões concorrentes, validação de entrada e cobertura RF-01 a RF-30 do catálogo.                                                                                                                                     |
| Lint, typecheck, mensagens e formatação | Passaram; catálogos pt-BR/en com 201 chaves não vazias e equivalentes. TypeScript também passou no build final da imagem.                                                                                                                                                                                                                      |
| `npm run build` e build Docker final    | Compilação e tipagem aprovadas em Node local/macOS e imagem Linux arm64, com Next/Webpack e standalone. Não foi testada outra arquitetura.                                                                                                                                                                                                     |
| Playwright/Chrome local                 | 45 cenários distintos verificados. A execução completa teve 44 aprovados e uma falha axe por título transitório durante troca de idioma. Após manter o nome do produto como título estático, o cenário restante e dois cenários representativos passaram na reexecução direcionada (3/3). Não houve nova execução integral após essa correção. |
| Matriz de contas                        | 20 combinações: 360, 390, 768, 1024 e 1440 px × pt-BR/en × claro/escuro. Cadastro, edição/favorito, arquivo/restauração e encerramento; reflow conferido na entrada, formulário e detalhe. Sem erros de execução capturados.                                                                                                                   |
| axe                                     | Sem violações nas regras WCAG 2 A/AA, 2.1 AA e 2.2 AA executadas para home/formulário/detalhe em 390/1440, idiomas e temas da matriz; catálogo em inglês a 360 px após troca de idioma. Regressão da demo mantém sua matriz e axe. Não é certificação de conformidade.                                                                         |
| Acesso/HTTP                             | API recusou sessão ausente, IDs de outro espaço, escrita cruzada, escopo extra no payload, corpo excedente, origem externa e edição com versão antiga; cabeçalho no-store e cookie HttpOnly/SameSite conferidos. Redirecionamento sem espaço e recuperação após falha de rede testados.                                                        |
| I18n/teclado                            | Skip link e foco, erro de campo/foco, troca pt-BR/en sem alterar nome/Itaú/BRL; regressão da demo verifica filtros, ocultação e preferências persistentes.                                                                                                                                                                                     |
| Inspeção visual                         | Capturas da home pt-BR clara em 390 px e formulário inglês escuro em 1440 px inspecionadas. Sem cortes observados nesse recorte.                                                                                                                                                                                                               |
| Docker/Compose                          | Dois modelos validados com `docker compose config --quiet`; targets development/production construídos. Desenvolvimento respondeu HTTP 200 como UID 1000. Compose Watch sincronizou uma rota temporária e recompilou sua edição sem reinício; rota e containers de teste removidos.                                                            |
| Imagem de produção                      | Home/demo/catálogo responderam 200; API/página do sandbox e POST de criação recusados com 404 mesmo com flag true. UID 1000; sem `.env`, `.git`, `.secrets` ou árvore `src` na imagem final. Não recebeu banco/storage/credenciais operacionais. Container temporário encerrado após teste.                                                    |
| Dependências                            | `npm audit --omit=dev`: zero vulnerabilidades reportadas. A instalação reportou os 16 avisos moderados já conhecidos na cadeia de desenvolvimento; nenhuma correção forçada de versões foi aplicada. Não foi feita análise de CVEs da imagem de sistema.                                                                                       |
| Documentação                            | 206 links locais e sete âncoras válidos; referências RF, configuração e consistência das decisões conferidos; `git diff --check` sem erros.                                                                                                                                                                                                    |

O envio prematuro do formulário foi encontrado pelos testes e corrigido com POST e bloqueio dos controles antes da hidratação. O tratamento de falhas usa marca interna compartilhada porque Next dev/HMR carrega cópias de classes em bundles diferentes; não depende de `instanceof` entre essas cópias. O título estático preserva Vintilha em todos os idiomas e evita aguardar metadata assíncrona para identificar a página.

Não foram testados Better Auth/MFA, RLS/pools, cifragem/KMS, PostgreSQL, RustFS/S3, importação repetida, cálculos financeiros, integrações, worker, backup/restauração ou deploy: não existem nesta fatia. Não houve teste manual com leitor de tela, dispositivo físico de toque, Safari/Firefox ou zoom nativo. O teste em memória não demonstra essas proteções futuras.
