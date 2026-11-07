# Estratégia de testes

Toda feature ou correção acompanha testes na mesma alteração (D-47). As instruções de execução e cobertura obrigatória estão em [AGENTS.md](../AGENTS.md#testes); este guia descreve a organização da suíte.

## Camadas

| Camada | Pasta | Comando | Escopo |
| --- | --- | --- | --- |
| Unidade | `tests/unit` | `npm test -- <arquivos>` | Domínio, casos de uso, helpers e convenções |
| API | `tests/api` | `npm test -- <arquivos>` | Handlers com aplicação dublê e contrato comum de rotas |
| Componentes | `tests/components` | `npm test -- <arquivos>` | Formulários, diálogos, navegação, acessibilidade e valores |
| Integração | `tests/integration` | `npm run test:integration -- <arquivo>` | PostgreSQL, RLS, cifra, migrações e adaptadores |
| Navegador | `tests/e2e` | `npm run test:e2e -- <arquivos>` | Jornadas, autenticação, responsividade e acessibilidade |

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

Os testes de integração e navegador devem usar dados sintéticos e infraestrutura descartável; não conectar ao banco ou storage persistente do operador. Para alterações de tela, inspecione também capturas em celular, tablet e desktop, pois lint e testes não detectam espaço visual mal distribuído.

## Open Finance sandbox — 07/11/2026

`tests/unit/open-finance.test.ts` cobre configuração fechada, prévia sem gravação financeira, associação, confirmação, repetição, preservação de edições e tombstones, pendente→efetivado, conflitos, revogação, backoff e retomada de cursor. `tests/unit/polp-connector.test.ts` exercita REST v2 em loopback, normalização exata, campos ausentes, erro sanitizado, vínculo de recurso, recuperação por referência opaca, cartão e investimentos. O harness E2E injeta o transporte na cópia descartável e exige exatamente uma substituição; mudanças de formatação/bootstrap que impeçam a injeção encerram a preparação. O teste `e2e-polp-transport.test.ts` protege essa fronteira.

A seleção `Open Finance|applies the versioned migration repeatedly` em `tests/integration/postgres.test.ts` valida migração, prévia cifrada, RLS com dois tenants, importação de contas/cartões/investimentos, revogação após cascata e sync autônoma do worker com dados novos, mantendo correções manuais. O teste de navegador `tests/e2e/open-finance.test.ts` usa o provedor falso `support/fake-polp.ts`; nenhum teste usa credenciais ou dados bancários reais. A UI também tem testes de componente com catálogos reais pt-BR/en e capturas em celular, tablet e desktop.
