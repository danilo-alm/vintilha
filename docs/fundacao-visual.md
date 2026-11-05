# Fundação visual e primeiro dashboard

> **Registro histórico:** a demo, seus fixtures e as rotas sandbox foram removidos em 02/11/2026 a pedido do usuário. Este documento registra o protótipo e não descreve o aplicativo atual.

Estado em 31/10/2026: scaffold executável, componentes visuais mínimos e dashboard funcional **somente com dados sintéticos**. É uma entrega parcial de RF-23 a RF-26 e uma apresentação de RF-06; não conclui esses requisitos nem as etapas financeiras. A stack segue a [arquitetura aprovada](arquitetura-tecnica.md), a paleta B segue [interface](interface-i18n.md), e detalhes provisórios estão nas [propostas do scaffold](decisoes-e-fontes.md#propostas-temporárias-usadas-no-primeiro-scaffold--31102026).

## Organização posterior em páginas

O pedido D-27 separou a demo em visão geral, contas, movimentações, cartões e preparação de investimentos. A entrada ficou compacta; a descrição da composição original abaixo é histórica. Rotas, limites, estado compartilhado e evidências desta mudança estão em [navegação por área](navegacao-por-area.md).

## Evolução posterior na mesma data

Este documento preserva o registro da fundação visual. O dashboard descrito abaixo agora está em `/demo`; `/` foi substituída pela entrada da [base de contas](base-aplicacao.md). As afirmações sobre ausência de casos de uso/tenants/Compose abaixo descrevem o scaffold original, não a fatia sintética posterior. As evidências atuais e os comandos Docker estão na base; o [plano](plano-implementacao.md) preserva o catálogo integral. Nenhum avanço autoriza dados privados reais.

## Executar e verificar

```sh
npm ci
npm run dev
```

Node.js LTS 22.22.3 está registrado em `.nvmrc`; `package.json` também aceita as linhas LTS 24/26. Acesse [localhost:3000/demo](http://localhost:3000/demo). Não é necessário `.env`, banco, RustFS, OpenAI, Pluggy, brapi ou credenciais. Fontes, ícones e estilos são locais; os exemplos não dependem de rede depois da instalação.

```sh
npm run lint
npm run typecheck
npm run check:messages
npm run format:check
npm run build
npm start
```

Para jornadas, instale uma vez o navegador com `npx playwright install chromium`, execute `npm run build` e `npm run test:e2e`. Alternativa com Chrome instalado: `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. Na fundação original, os testes iniciavam o servidor de produção local; a suíte atual inicia desenvolvimento para testar o sandbox e a imagem de produção é verificada separadamente. A suíte atual usa a porta 3100 (`PLAYWRIGHT_PORT` permite mudar), com uma cópia temporária sem `.env`, sem disputar o lock do Next no checkout. Relatório e capturas ficam em `playwright-report/` e `test-results/`, ignorados no Git.

Webpack é uma proposta temporária nos scripts: o Turbopack encontrou restrição de porta de subprocesso neste ambiente. A seleção de releases estáveis foi conferida no registro npm e as versões estão fixadas no lockfile. Isso não estabelece uma política permanente de versões, bundler ou deployment.

## O que existe

| Local | Responsabilidade |
| --- | --- |
| `src/app` | App Router, layout, composição de provedores, página, tokens de cor e Server Action exclusiva para a preferência de idioma. |
| `src/components/ui` | Button/card adaptados de shadcn/ui; o seletor nativo inicial foi substituído pelo [select personalizado](select-personalizado.md) em 01/11/2026. |
| `src/components/layout` | Estrutura responsiva, navegação por âncoras reais, preferências de idioma e tema. |
| `src/components/financial` | Valor já formatado com ocultação, métrica e identificação de instituição com ícone/nome. Sem SDK, regra financeira ou acesso a dados. |
| `src/i18n` e `src/messages` | next-intl, validação do idioma, catálogos pt-BR/en, fallback para pt-BR e tipagem de chaves. |
| `src/modules/dashboard/components` | Composição específica do dashboard, contas, cartões e lista responsiva de movimentações. |
| `src/modules/dashboard/demo` | Fixtures sintéticas separadas e tipos explícitos de apresentação. |
| `scripts/check-messages.mjs` | Paridade de chaves e mensagens não vazias nos dois idiomas. |
| `tests/e2e` | Jornadas, variações responsivas, teclado, persistência das preferências e análise automatizada de acessibilidade. |

O dashboard oferece dois meses, filtro de conta e filtro de tipo de movimentação. Período/conta alteram os resumos e a amostra recente. Contas e cartões mostram todos os exemplos do período, como informa a tela. O atalho de cada conta seleciona seu filtro e leva o foco ao controle. O estado vazio permite remover o filtro de tipo.

Os números e totais são escritos nas fixtures. A amostra recente não pretende compor o total mensal, não há reconciliação entre períodos e nenhuma regra financeira foi implementada. Faturas não se somam ao saldo ou às saídas. A visão de caixa exemplificada não fixa a visão padrão do produto.

Temas claro, escuro e sistema persistem em `localStorage`; idioma usa cookie validado com padrão pt-BR. Sem preferência, não há troca automática pelo idioma do navegador. Ocultar valores remove montantes e proporções visuais da apresentação, inclusive dos nomes acessíveis, e permanece durante filtros, navegação por seções e troca de idioma. A preferência de ocultação reinicia ao recarregar. Isso é privacidade visual, não autorização nem remoção dos dados enviados ao navegador.

Todas as mensagens de interface vêm dos catálogos. Instituições, apelidos de contas e descrições originais do exemplo são preservados nos dois idiomas; categorias e tipos de conta são localizados. BRL continua sendo BRL. Datas de negócio são formatadas em UTC para manter o dia, separadas do fuso inicial `America/Maceio`; não há simulação de sincronização. A formatação monetária converte apenas fixtures limitadas de duas casas para `Intl`; essa conversão não é contrato nem cálculo do domínio, que continuará usando precisão exata e políticas próprias.

Nomes institucionais permanecem visíveis. Acentos, procedência e fallback neutro estão em [identidade das instituições](identidade-instituicoes.md#recorte-da-primeira-interface). Nenhum logo foi desenhado, gerado ou incorporado. Cartões são superfícies temáticas de exemplo, sem atribuir variante comercial. Componentes shadcn incorporados têm aviso de licença em [THIRD_PARTY_NOTICES](../THIRD_PARTY_NOTICES.md).

## Limites e evolução

Não há autenticação, tenants, autorização, RLS, criptografia, banco, armazenamento financeiro, importação, cálculos, APIs privadas, jobs ou integrações reais. A única escrita no servidor é a preferência pública de idioma em cookie. O scaffold não deve receber dados privados enquanto as fronteiras de [segurança](seguranca-multitenant.md) não forem implementadas e verificadas. Módulos futuros estão identificados como não implementados; o catálogo de requisitos permanece integral.

Podem ser reaproveitados sem mudança estrutural os tokens, superfícies, botões, seletores, métricas, estrutura responsiva e catálogos. Esses componentes recebem conteúdo por propriedades e não importam fornecedores. O ponto de composição atual é `src/app/page.tsx`, que fornece fixtures ao dashboard.

Para dados reais, substituir a composição sintética por projeções autorizadas dos casos de uso. Os tipos `Demo*` são de apresentação: IDs, snapshots, saldo, base de caixa, produto, ciclo e origem não definem entidades ou política de domínio. A identidade dos produtos, exatidão de formatação para valores arbitrários, filtros remotos, estados assíncronos, contexto de tenant, limpeza de cache, persistência de preferências e detalhamento dos indicadores precisarão evoluir. Não foram criados repositórios vazios ou contratos especulativos para esses pontos.

## Verificação desta entrega

As evidências abaixo foram obtidas em 31/10/2026 no scaffold com dados sintéticos, usando Chrome local via Playwright; não representam validação do produto financeiro completo.

| Verificação executada | Resultado |
| --- | --- |
| `npm run build` | Aprovado com Webpack; compilação, tipagem e geração de rotas concluídas. Turbopack falhou por restrição local de porta de subprocesso. |
| `npm run dev -- --hostname 127.0.0.1` | Servidor local iniciou com Webpack. |
| `npm run lint`, `npm run typecheck`, `npm run format:check` | Aprovados, sem warnings de lint. |
| `npm run check:messages` | 103 chaves não vazias, com paridade pt-BR/en. |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` | 22 testes aprovados. |
| Matriz responsiva | 20 combinações: 360, 390, 768, 1024 e 1440 px × pt-BR/en × claro/escuro, sem overflow horizontal e sem erros de execução capturados. |
| axe | Sem violações nas regras WCAG 2 A/AA, 2.1 AA e 2.2 AA executadas em 390 e 1440 px, nos dois idiomas e temas. |
| Interações | Período/conta/tipo, estado vazio recuperável, foco pelo atalho da conta, skip link, teclado, reflow adicional a 320 px, idioma e tema persistentes após reload. |
| Privacidade e localização | Valores/barras ocultos durante filtros e mudança de idioma; BRL e nomes originais preservados ao alternar para inglês. |
| Inspeção visual | Capturas de celular, tablet e desktop nos dois temas; corrigidos corte do seletor de idioma e estrutura semântica da comparação mensal. |
| Links e diff | 166 links locais válidos; `git diff --check` sem problemas. |
| Dependências | `npm audit --omit=dev`: zero vulnerabilidades. Auditoria completa: 16 avisos moderados derivados de `minimatch` nas ferramentas de desenvolvimento; limite de compatibilidade do ESLint documentado nas propostas. |

Os cálculos de contraste dos tokens usados foram conferidos separadamente, incluindo texto, estados normal/hover/pressionado, preenchimentos semânticos e bordas/foco. As faixas de marca são decorativas e o texto permanece em superfície neutra. A análise automatizada não certifica conformidade WCAG. Não foram realizados testes manuais com leitor de tela, dispositivos físicos de toque, Safari/Firefox, zoom nativo ou jornadas de funcionalidades ainda inexistentes. Não foram testados isolamento, criptografia ou cálculos financeiros, pois não há tais implementações.

## Revisão visual da fundação

A revisão de interface mantém os tokens aprovados e refina a proposta de composição: navegação inferior fixa em celular/tablet, seção atual indicada visualmente e por `aria-current`, navegação lateral no desktop, tipografia nativa do sistema, saldo com maior destaque e métricas secundárias lado a lado no celular. Contas usam apresentação mais compacta com valores alinhados; a nota técnica sobre ausência de logos foi retirada da tela, mantendo sua documentação e o fallback institucional.

Build e lint aprovados após a revisão; os 22 testes Playwright passaram novamente, incluindo matriz de idiomas/temas/larguras e axe. Capturas da revisão foram inspecionadas em celular e desktop. Essas alterações refinam o design proposto e não implementam novos módulos financeiros.
