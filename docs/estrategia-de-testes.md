# Estratégia de testes

Toda feature ou correção acompanha testes na mesma alteração (D-47). O que testar em cada tipo de mudança e os comandos obrigatórios estão em [AGENTS.md](../AGENTS.md#testes); este guia descreve a suíte e como rodá-la sem perder tempo.

## Camadas

| Camada | Pasta | Comando | Escopo |
| --- | --- | --- | --- |
| Unidade | `tests/unit` | `npm test -- <arquivos>` | Domínio, casos de uso, helpers e convenções |
| API | `tests/api` | `npm test -- <arquivos>` | Handlers com aplicação dublê e contrato comum de rotas |
| Componentes | `tests/components` | `npm test -- <arquivos>` | Formulários, diálogos, navegação, acessibilidade e valores |
| Integração | `tests/integration` | `npm run test:integration -- <arquivo>` | PostgreSQL, RLS, cifra, migrações e adaptadores |
| Navegador | `tests/e2e` | `npm run test:e2e -- <arquivos>` | Jornadas, autenticação, responsividade e acessibilidade |
| Aplicativo | `mobile/tests` | `cd mobile && npm test` | Lógica própria do app, sem React Native; as telas são conferidas no simulador |

A integração usa PostgreSQL, RustFS e Redis descartáveis. E2E usa servidor Next, worker e Chromium locais, com dados criados pela API. Adaptadores de fornecedores usam dublês em loopback; nenhuma suíte chama provedores externos. A CI não executa navegador; rode os E2E relevantes localmente.

## Contratos compartilhados

- `tests/api/route-contract.test.ts` cobre autenticação, origem, sessão, validação do corpo, erros sanitizados e escopos da API pública. Rota nova entra automaticamente pelo discovery do filesystem.
- `tests/unit/app-conventions.test.ts` verifica paridade pt-BR/en, `loading.tsx` por rota de `/app` (D-46), fronteiras de arquitetura, ausência de conexões hardcoded e logos existentes.
- `tests/components/render.tsx` fornece catálogos reais, dublê de fetch e navegação. Foco, top layer e animações reais ficam nos E2E.
- `tests/e2e/support/seed.ts` cria dados sintéticos pela API. `signedIn()` cria pessoa e tenant próprios; o teste de administração é o único que cria admin.
- `tests/e2e/page-audit.test.ts` audita páginas listadas em `pageUrls`. Rota nova precisa ser adicionada à cobertura e aos dados de seed.

## Cobertura e confiabilidade

`npm run test:coverage` aplica os limites de `vitest.config.mts` às suítes unitária, API e de componentes. Os limites são catraca contra regressão e só sobem; não representam correção dos comportamentos executados.

Não configure repetição automática para esconder instabilidade. Erros de navegador e hidratação reprovam o cenário. Guarde capturas e logs em `test-results/`, nunca dados privados ou segredos.

Os testes de integração e navegador devem usar dados sintéticos e infraestrutura descartável; não conectar ao banco ou storage persistente do operador. Para alterações de tela, inspecione também capturas em celular, tablet e desktop, pois lint e testes não detectam espaço visual mal distribuído. `npm run capture:screens` fotografa todas as telas em 390 e 320 px, com toque, e mede ações que deixam a linha vazia, alvos pequenos e texto cortado; o uso está em [revisão de interface](revisao-de-interface.md).

## Rodar os testes de navegador

- **Uma execução de E2E por vez na máquina.** Cada uma sobe servidor Next, worker, PostgreSQL, RustFS, Redis e Chromium próprios. Antes de iniciar, confira se outro agente já está rodando.
- **Agrupe os arquivos na mesma execução.** `scripts/e2e-server.mjs` compila uma cópia descartável do app (cerca de 30 s) antes do primeiro teste e serve essa versão, como em produção. Isso se repete a cada execução.
- `vitest.e2e.config.mts` roda três arquivos por vez (`VINTILHA_E2E_WORKERS` muda o número), sem repetição automática. `worker.test.ts` roda antes, sozinho, porque a fila é uma só para todos; `administration.test.ts` roda por último, sozinho, porque confere o único administrador e listas de toda a instalação. Os demais arquivos não podem depender de contagens globais: cada teste cria a própria pessoa.
- `VINTILHA_E2E_DEV=true` volta ao servidor de desenvolvimento, muito mais lento, com as mensagens completas do React. Use em um arquivo só, para investigar uma falha.
- **Não multiplique idioma, tema e largura.** Use `displays` de `support/harness.ts`, que passa uma vez por cada um. Combinação extra só quando a mistura muda o que é testado, como as capturas da landing.

## Armadilhas

- **Nome acessível:** o jsdom não reproduz o nome que o Chrome calcula quando há `sr-only` posicionado. Se o nome importa, confirme em E2E.
- **Foco, camada modal e animação** só são reais no navegador.
- **Formatação:** rode prettier só nos arquivos editados. `docs/*.md` está fora do `format:check`, e formatá-los gera ruído no diff.

## Open Finance

As suítes usam provedor falso em loopback. O E2E injeta o transporte (`support/fake-polp.ts`) na cópia descartável e exige exatamente uma substituição: mudar a formatação ou o bootstrap desse trecho interrompe a preparação, e `tests/unit/e2e-polp-transport.test.ts` protege a fronteira. Na integração, use `-t "Open Finance"`.
