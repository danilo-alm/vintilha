# Estratégia de testes

Atualização em **05/11/2026**: o [worker](worker.md#resultado-da-validação--05112026) acrescenta testes de serviço por tenant, fila real, publicação/recuperação de PDF e isolamento das chaves. Integração prepara PostgreSQL/RustFS e usa Chromium como adaptador de geração de PDF, sem jornadas de interface. A suíte E2E continua exclusivamente local, com worker separado e dados criados pela API; o CI não executa essas jornadas.

Atualização em **05/11/2026** ([dados de mercado](dados-de-mercado.md#verificação)): `test:integration` e `test:e2e` também sobem um **Redis** descartável em loopback (`VINTILHA_TEST_REDIS_URL`). O E2E fornece à web um dublê da brapi em loopback (`tests/e2e/support/fake-brapi.ts`), com tickers sintéticos e contagem de chamadas por símbolo. Nenhum teste chama a brapi real.

D-47, a pedido do usuário em 04/11/2026: **toda feature ou correção vem acompanhada de teste na mesma alteração**. A regra operacional está no [AGENTS.md](../AGENTS.md#testes); aqui ficam as camadas, as convenções e o estado medido.

O [e-mail transacional](email-transacional.md#testes) usa dublê de fornecedor em loopback na integração. Nenhuma camada envia e-mail real.

## Camadas

| Camada | Pasta | Ambiente | Como rodar | Serve para |
| --- | --- | --- | --- | --- |
| Unidade | `tests/unit` | Node | `npm test` | Domínio, casos de uso (com `SyntheticWorkspace` e `MemoryState`), helpers, convenções |
| Contrato de API | `tests/api` | Node | `npm test` | Handlers de `src/app/api` com a aplicação substituída por um dublê |
| Componentes | `tests/components` | jsdom | `npm test` | Formulários, diálogos, navegação e exibição de valores, com os catálogos reais |
| Integração | `tests/integration` | PostgreSQL temporário | `npm run test:integration` | RLS, cifra, chaves, migrações e adaptadores reais, sem navegador |
| Navegador | `tests/e2e` | PostgreSQL temporário, `next dev` e Chrome | `npm run test:e2e` | Comportamento na tela, autenticação real, acessibilidade (axe) e responsividade |

`npm run test:coverage` roda as três primeiras e aplica os limites de `vitest.config.mts`. Integração e navegador não entram nesse número.

## O que existe para não ser repetido

- **`tests/api/route-contract.test.ts`** descobre as rotas pelo disco. Uma rota nova entra sozinha nas verificações: sem credencial responde 401 sem chegar ao caso de uso; mutação com cookie exige a própria origem; a sessão do chamador é o primeiro argumento de todo caso de uso; erro inesperado não vaza detalhe; corpo inválido é recusado; a API por token é só leitura, restrita por escopo e igual ao OpenAPI publicado.
- **`tests/unit/app-conventions.test.ts`** verifica catálogos pt-BR/en (chaves, placeholders ICU, toda chave literal usada no código), `loading.tsx` por rota de `/app` (D-46), fronteiras de arquitetura (fornecedores fora de domínio e aplicação; nada de servidor em componente cliente), conexões hard-coded e existência dos logos (D-38).
- **`tests/components/render.tsx`** oferece `renderUi` (catálogos reais; chave ausente derruba o teste), `stubFetch`, `sentBody` e o dublê de navegação. `setup.tsx` simula `<dialog>` e popover, que o jsdom não implementa. Foco preso, top layer e animação reais ficam em `tests/e2e`.

## Testes de navegador

Cada arquivo de `tests/e2e` trata de um assunto, e cada teste verifica um comportamento: uma falha não impede os outros de rodar, e um teste pode ser repetido sozinho com `npm run test:e2e tests/e2e/cards.test.ts`.

- **Um servidor por rodada, já compilado.** `support/global-setup.ts` cria o banco, sobe o servidor e compila todas as rotas antes do primeiro teste. Uma compilação lenta falha como compilação, e os testes medem só a aplicação. Não usa build de produção porque, sem as flags exclusivas de homologação, o runtime privado é bloqueado de propósito com `NODE_ENV=production`.
- **Isolamento por pessoa.** `signedIn()` cria uma pessoa com tenant próprio. Dados vêm de `support/seed.ts`, pela API real, com datas relativas a hoje. Só `administration.test.ts` cria o administrador, porque a instalação admite um único.
- **Sem repetição automática.** `retry: 0` de propósito: um teste instável deve ser corrigido, não escondido.
- **Erro no navegador reprova o teste.** Exceção não tratada e erro de hidratação fazem falhar o teste em que ocorreram.
- **Evidência.** Em caso de falha, a tela vai para `test-results/e2e/failures/` e o log do servidor para `test-results/e2e/server-<porta>.log`.
- **Sem rede externa.** `support/google-fonts-mock.cjs` substitui o download da fonte, usando o mecanismo de teste do próprio Next. Nas telas de teste a Inter é trocada pela fonte alternativa.
- **Todas as páginas são auditadas.** `page-audit.test.ts` visita cada página de `/app` com dados e vazia. Uma página nova faz o teste falhar até entrar em `pageUrls`, em `support/seed.ts`.
- **Um `notFound()` responde 200 em página com `loading.tsx`**, porque o streaming já começou. Por isso os testes verificam o conteúdo, não o status.

## Integração contínua

O workflow [CI](../.github/workflows/ci.yml) roda as verificações e os testes de unidade, API, componentes e integração em pull requests para `main`, pushes em `main` e tags `v*`. Pull requests também constroem a imagem Docker de produção sem publicá-la; pushes publicam no GHCR após os checks passarem, usando `GITHUB_TOKEN` com permissão restrita ao job. Não são necessários segredos configurados pelo usuário. Commits em `dev` não disparam o CI.

A pedido do usuário, por causa da cota de Actions, **os testes de navegador não rodam no CI**. Devem ser executados localmente com `npm run test:e2e` antes de levar para a `main` qualquer mudança em tela, fluxo ou autenticação; nada no repositório impede que isso seja esquecido.

## Limites do que é medido

- A cobertura é um catraca contra regressão, não uma meta: os limites ficam logo abaixo do valor medido e só sobem.
- `app/api` aparece alto porque o contrato percorre todo handler. Isso prova autenticação e propagação de sessão, não a lógica de cada rota, que é testada nos casos de uso.
- Os testes de navegador rodam em um servidor Next separado, então páginas e componentes que eles exercitam não contam na medição.
- `adapters/postgres` e `adapters/identity` são exercitados na integração e aparecem baixos na medição unitária.

## Lacunas conhecidas

Medido em 04/11/2026. Nada disso está coberto de forma automatizada:

- **Componentes de módulo**: cerca de 95 de 112 arquivos sem teste, com destaque para o assistente de importação, planejamento, investimentos e compartilhamento.
- **Rotas com arquivo**: PDF e CSV de relatório e exportação integral têm cabeçalhos testados, não o conteúdo pela rota.
- **Sensibilidade a carga**: `provisioning.test.ts` falhou uma vez com a máquina ocupada e passou nas repetições.

## Defeitos conhecidos

Nenhum em aberto. Um defeito ainda não corrigido entra como `it.fails`, para a suíte acusar quando for resolvido, e o teste passa a ser `it` junto com a correção. Os três encontrados na análise de 04/11/2026 foram corrigidos no mesmo dia: edição de operação de investimento sem validar a conta de destino, edição que deixava posição negativa na conta de origem e fórmula iniciada por sinal e dígito no CSV de relatório.
