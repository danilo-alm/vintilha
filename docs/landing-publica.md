# Landing pública do Vintilha

Implementação solicitada pelo usuário em 02/11/2026. A rota `/` apresenta o produto e substitui o redirecionamento automático para `/login`. É uma página pública de apresentação; não consulta contas, saldos, posições ou outros dados financeiros de quem a visita. Não libera o produto para dados reais em produção e não reintroduz `/demo`, `/sandbox` ou APIs sintéticas.

Redesign solicitado em **04/11/2026**. A primeira versão do dia, com abas e capturas em densidade 1×, foi refeita depois que o usuário relatou imagens borradas e em baixa definição. Esta versão reorganiza a mensagem em torno das perguntas do produto, com novas capturas de alta densidade e animação restrita a elementos secundários. O desenho e a implementação foram delegados a um subagente orientado como designer de UI/UX sênior; outro subagente criou os dados sintéticos e as capturas; a revisão do resultado integrado está registrada abaixo. As evidências de 02/11 ao final são históricas.

## Conteúdo e apresentação

A espinha da página são as perguntas do [contrato do produto](../agent.md): onde está meu dinheiro, quanto já comprometi, quanto posso gastar, o que mudou e o que merece atenção.

1. **Header fixo** com CTA, âncoras, idioma e tema (D-48); marca oficial (D-44).
2. **Hero:** H1 descritivo, benefício concreto, CTA, estado do beta e tela real. A visão geral aparece com o modo Ocultar valores ligado, em janela e celular sobrepostos: mostra o produto, demonstra um recurso real e respeita a decisão de 02/11 de não exibir métricas financeiras no hero.
3. **Fatos curtos** verificáveis: várias contas, regras brasileiras, cifra e exportação.
4. **Cinco perguntas**, ligadas pela trilha de marca (vintém + trilha), cada uma com resposta direta, três pontos e sua tela: `accounts`, `card-detail`, `budgets`, `overview` e `review`. Substituem as abas: nada exige clique para ser visto.
5. **Resto do produto:** `goals`, `investments` e itens curtos sobre acertos, relatórios, importação, moedas, ocultar valores e API/MCP, indicados como parciais. No celular, a pedido do usuário, cada título curto fica na mesma linha do ícone, sem quebra, com a descrição abaixo.
6. **Regras dos números:** sem contagem dupla, ausência não vira zero, caminho até o registro.
7. **Proteção e limites lado a lado**, com o mesmo peso visual: o que existe e o que não é prometido, inclusive que não há E2EE, que metadados são legíveis, que conexão bancária, IA e cotações automáticas não operam (D-41) e que dados reais em produção dependem do aceite operacional.
8. **FAQ** em `details`/`summary` nativos, com oito dúvidas sobre acesso, banco, proteção, quem vê os dados, saída dos dados, IA, dispositivos e preço.
9. **Fechamento** com acesso ao beta; cadastro fechado e contas provisionadas pelo administrador (D-39). **Rodapé** com aviso de dados inventados.

Não há depoimentos, parcerias, contagens de clientes, taxas de conversão, resultados financeiros, dependência ou fornecedor novos. Tipografia Inter, violeta da paleta B e tokens existentes.

## Pesquisa e decisões de conversão — 04/11/2026

Pesquisa breve, consultada em 04/11/2026. Os princípios foram adaptados ao beta fechado: a conversão disponível é entrar para quem já tem acesso e, para os demais, entender e avaliar o produto. Não se adicionaram lista de espera, cadastro, preços ou rastreamento.

| Fonte | Orientação | Aplicação |
| --- | --- | --- |
| [NN/g — Homepage Design: 5 Fundamental Principles](https://www.nngroup.com/articles/homepage-design-principles/) (15/03/2024) | Dizer o que o produto faz em linguagem do usuário, sem presumir que conhecem a marca; não animar logo, tagline ou título; sem pop-ups. | H1 descritivo em vez de metáfora; estado do beta acima da dobra; título e logo estáticos. |
| [NN/g — Scroll-Triggered Text Animations Delay Users](https://www.nngroup.com/articles/scroll-animations/) (16/04/2017) | Sites financeiros têm público orientado a tarefa; animar só conteúdo secundário e só na primeira passagem. | Revelação apenas em molduras e trilha, uma vez, com 14 px e 520 ms. |
| [NN/g — F-Shaped Pattern](https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/) (12/11/2017, revisado em 19/08/2026) | Títulos visíveis, com as palavras mais informativas primeiro. | Seções em forma de pergunta, com resposta direta logo abaixo. |
| [NN/g — Trustworthiness in Web Design](https://www.nngroup.com/articles/trustworthy-design/) (08/05/2016) | Qualidade visual, transparência antecipada e conteúdo correto sustentam a credibilidade; depoimentos do próprio site valem menos que fontes externas. | Limites com o mesmo peso visual das proteções; sem selos ou provas sociais. |
| [web.dev — Optimize LCP](https://web.dev/articles/optimize-lcp) (31/03/2025) | Nunca usar lazy load na imagem principal; `fetchpriority="high"` em no máximo uma ou duas. | Hero no HTML inicial, `eager`, com prioridade alta para as versões clara e escura. |
| [W3C — Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) (16/09/2025) e [C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39) | Movimento não essencial precisa poder ser desligado. | Preferência de movimento reduzido suprime as revelações, inclusive durante a visita. |
| [Creditas/Opinion Box, via Let's Money](https://www.letsmoney.com.br/noticias/pesquisa-creditas-brasileiro-controle-financeiro-2026/) (06/04/2026) | 54% têm organizar as finanças como prioridade; só 39% dizem ter sensação de controle. Pesquisa encomendada, amostra não informada. | Mensagem centrada em organização e clareza do mês. |
| [Lina Open X/MindMiners, via Let's Money](https://www.letsmoney.com.br/noticias/5-anos-open-finance/) (19/02/2026) e [resumo](https://www.letsmoney.com.br/noticias/pesquisa-open-finance-juros/) (11/03/2026) | 75,2% gostariam de reunir as contas em um único aplicativo; para 56,3%, segurança e medo de golpes são a principal preocupação com meios digitais. 1.000 respondentes; pesquisa de empresa do setor. | H1 "em um só lugar"; seção própria de proteção e limites. |
| [Banco Central — Cidadania Financeira](https://www.bcb.gov.br/cidadaniafinanceira/indexcidadaniafinanceira), do primeiro ciclo de pesquisa | Contexto brasileiro de orçamento, obrigações e objetivos. Não implica recomendação ou vínculo do BC com o Vintilha. | Linguagem de faturas, parcelas e compromissos, sem promessa de poupança ou retorno. |

Os números de mercado orientam a mensagem e **não aparecem na página**: descrevem o público, não o Vintilha. Blogs de fornecedores com benchmarks de conversão foram consultados e descartados, porque seus números divergem entre si (por exemplo, medianas de 2,35% e 6,6% para o conjunto dos setores).

São hipóteses de melhoria de compreensão e conversão orientadas por essas fontes. Não há teste A/B, pesquisa com visitantes do Vintilha ou aumento de conversão comprovado nesta entrega.

## Sessão e fronteira pública

`src/entrypoints/public-home.ts` lê os cookies no servidor e verifica a sessão pelo acesso de identidade existente. Usa o mesmo resolvedor de destino do login, preservando a separação administrativa e a troca obrigatória de senha acrescentadas ao app. Somente o destino sai dessa fronteira; identidade e dados financeiros não são enviados ao componente público. As páginas e APIs privadas continuam revalidando titularidade e capacidades financeiras.

| Situação | CTA | Destino |
| --- | --- | --- |
| Visitante, sessão inválida/revogada ou identidade bloqueada | Entrar / Sign in | `/login` |
| Sessão de participante sem pendência de senha | Abrir meu espaço / Open my workspace | `/app`, a visão geral, com autorização financeira revalidada no destino |
| Administrador autenticado (D-39) | Abrir meu espaço / Open my workspace | `/admin`, conforme o fluxo central de acesso |
| Sessão com troca obrigatória de senha | Abrir meu espaço / Open my workspace | `/change-password`, antes de acessar o espaço |
| Runtime privado indisponível | Entrar / Sign in; apresentação continua pública | `/login` |

A leitura de headers é dinâmica; não há cache compartilhado do resultado de autorização. Links de entrada têm prefetch desabilitado. Login, segundo fator, troca obrigatória de senha, papéis administrativos, APIs e RLS preservam seus controles próprios; a landing não concede acesso. A política global de não indexação do beta foi preservada.

## Preparação das capturas

As **160 imagens WebP** em `public/product/` são artefatos públicos deliberados: oito telas de uso, com mais duas mantidas no manifesto para reposição, × dois idiomas × dois temas × quatro arquivos. Substituem as 60 anteriores, cujo borrão foi relatado pelo usuário em 04/11/2026. A causa eram capturas em densidade 1× exibidas em telas de densidade maior e recomprimidas pelo otimizador do `next/image`.

| Arquivo | Viewport | Densidade | Pixels |
| --- | --- | --- | --- |
| `{tela}-{idioma}-{tema}.webp` | 1280 × 800 | 2× | 2560 × 1600 |
| `{tela}-{idioma}-{tema}-1280.webp` | derivado | — | 1280 × 800 |
| `{tela}-{idioma}-{tema}-tablet.webp` | 768 × 1024 | 2× | 1536 × 2048 |
| `{tela}-{idioma}-{tema}-mobile.webp` | 390 × 844 | 3× | 1170 × 2532 |

As capturas nativas são WebP sem perdas, menores que a qualidade 90 nas amostras comparadas; o derivado usa qualidade 90 com `smartSubsample`. O conjunto soma cerca de 12 MB, e o maior arquivo tem cerca de 116 KB. `ProductImage` serve os arquivos sem otimizador, em `<picture>` com `srcset`/`sizes`; o hero é `eager` com `fetchpriority="high"`. Nenhuma imagem é gerada com IA, usa fotografia de banco ou depende de imagens externas.

Foi criado um PostgreSQL descartável em Docker, em tmpfs e acessível somente por loopback, independente dos volumes/banco do operador. Roles de migração, web e worker separadas; migrations normais; chaves aleatórias temporárias fora do Git; identidades `landing@synthetic.invalid` e `landing.en@synthetic.invalid` em tenants próprios, um por idioma, para os textos saírem em inglês nas imagens `en`. O servidor Next temporário recebeu apenas a conexão web restrita. Login Better Auth normal e endpoints autorizados criaram cerca de seis meses de histórico fictício: 6 contas, 2 cartões, 156 movimentações, 7 orçamentos, 6 recorrências, 4 metas e 4 ativos. Nenhuma leitura financeira de outro tenant, bypass de autorização ou alteração de RLS foi usada.

Nomes de contas, estabelecimentos e ativos são plausíveis e inventados, a pedido do usuário; o caráter sintético fica no dataset, nas identidades `.invalid`, nas legendas e nos textos alternativos. Não há marcas bancárias ou alegação de parceria, então as telas mostram "Sem instituição / outra". Senha, tokens, IDs de tenant, URLs de conexão e chaves não são incorporados às imagens nem aos arquivos versionados. O [dataset sintético](../artifacts/landing/synthetic-data.json) registra os dados; o [utilitário de autoria](../scripts/capture-product.mts) é executado somente pela linha de comando (`node --import tsx scripts/capture-product.mts`), não pelo runtime web. Não há seed ou endpoint público. Ele gera suas próprias credenciais aleatórias, não lê `.env`, cria infraestrutura descartável e encerra os recursos ao terminar. A [procedência das capturas](../artifacts/landing/README.md) descreve o processo e seus limites.

A reprodução exige um `npm run build` prévio com a Inter real disponível. Como o runtime financeiro é bloqueado no bundle de produção, a autoria privada permanece em desenvolvimento/teste. Somente a cópia temporária usa `next/font/local` com os mesmos bytes WOFF2 da Inter variável Latin obtidos do build; isso elimina a dependência de um novo download durante cada captura. O layout do checkout, o bloqueio de produção e os controles de acesso não são modificados. A captura exige a fonte real carregada, além do conteúdo e layout prontos. A matriz da landing pode executar o bundle público diretamente com `VINTILHA_E2E_PRODUCTION=true`, usando uma cópia permitida de `.next/server`, assets e manifestos, sem cache, `standalone`, `.env` ou dados privados.

## Critérios de aceite

1. `/` responde publicamente sem redirecionar, inclusive sem infraestrutura privada configurada. Hero sem indicadores financeiros do visitante.
2. Os três CTAs usam o mesmo destino decidido no servidor; sessão inválida ou revogada nunca abre dados privados. O HTML não contém identidade ou conteúdo financeiro do visitante.
3. Login e acesso direto a `/app/*` continuam sujeitos à autorização existente; nenhuma API sintética é reaberta.
4. Conteúdo sempre visível, sem abas; acionar teclado, toque e mouse não é necessário para ver as telas. Texto e capturas acompanham idioma/tema; imagens são estáticas e identificadas como fictícias, inclusive no texto alternativo.
5. Página sem overflow global de 320 a 1440 px. A imagem não deforma; **pode ser recortada pela base ou pela lateral** para ganhar legibilidade, desde que o texto recortado não seja a única fonte de uma afirmação da página.
6. Conteúdo distingue entregas parciais de recursos futuros e informa o beta fechado acima da dobra.
7. FAQ responde às principais dúvidas, aceita Enter/Espaço e funciona sem JavaScript; foco visível e títulos mantêm hierarquia semântica.
8. Títulos e parágrafos nunca animam nem dependem de animação para aparecer. Só molduras de captura e a trilha decorativa revelam durante a rolagem, uma única vez. Sem JavaScript, API de animação ou com movimento reduzido, tudo permanece visível; a mudança de preferência durante a visita também suprime o movimento.
9. Capturas vêm da aplicação real com dataset sintético documentado e não contêm credenciais, identificadores de sessão, dados pessoais, marcas de bancos ou finanças reais. Há versões pt-BR/en, claro/escuro e celular/tablet/desktop.
10. **Nitidez:** em tela de densidade 2, toda captura visível entrega ao menos 1,9 pixel do arquivo por pixel CSS renderizado, e nenhuma passa pelo otimizador `/_next/image`. O hero mostra somente `overview-private`, sem valor monetário, percentual ou eixo numérico.

A matriz roda no bundle de produção, com a Inter real, por `npm run build` seguido de `VINTILHA_E2E_PRODUCTION=true npm run test:e2e tests/e2e/public-home.test.ts`. A variável chega apenas ao servidor próprio da landing; o servidor privado da suíte continua em desenvolvimento.

Resultados executados e limitações estão registrados abaixo. Estes critérios não constituem certificação WCAG nem aceite operacional de produção.

## Arquivos desta entrega

- Entrada e composição: `src/app/page.tsx`, `src/entrypoints/public-home.ts`.
- Apresentação: `landing.module.css`, `product-image.tsx`, `product-shot.tsx` e `scroll-reveal.tsx` em `src/components/landing/`. As abas de `product-showcase.tsx` foram removidas.
- Conteúdo: namespace `Landing` em `src/messages/pt-BR.json` e `src/messages/en.json`; 160 capturas em `public/product/`, dataset, manifesto e procedência em `artifacts/landing/`, utilitário em `scripts/capture-product.mts`.
- Verificação: `tests/e2e/public-home.test.ts` (matriz, nitidez e movimento), `tests/components/product-image.test.tsx`, `tests/unit/product-captures.test.ts`, `tests/unit/landing-copy.test.ts`, `tests/unit/public-home.test.ts` e `tests/e2e/session.test.ts` (home com sessão real).
- Contratos e rotas: este documento, `agent.md`, `docs/redesign-interface.md` e `docs/decisoes-e-fontes.md`.

Outros arquivos de administração, autenticação, formulários e migrations foram alterados em trabalho paralelo no mesmo checkout; não fazem parte do escopo desta landing.

## Validação do redesign — 04/11/2026

Executado sobre o estado final do código, sem outros processos concorrendo:

- `npm run test:e2e`: 18 arquivos e **330 testes aprovados**, inclusive as auditorias de páginas e diálogos.
- `npm run build` e `VINTILHA_E2E_PRODUCTION=true npm run test:e2e tests/e2e/public-home.test.ts`: 19 de 19 no bundle de produção, com a Inter real. Cobre 20 combinações de idioma, tema e largura (360 a 1440 px), axe nas regras WCAG 2.2 A/AA verificadas, teclado, ausência de requisições privadas, nitidez em densidade 2 e movimento.
- `npm run test:coverage`: 1.995 testes em 40 arquivos, sem violar limites. `npm run typecheck`, `npm run lint`, `npm run format:check` e `npm run check:messages` (2.654 chaves equivalentes): aprovados. Links locais dos documentos alterados: nenhum destino ausente.
- **Nitidez:** o teste decodifica os bytes do arquivo e reprovou com `sizes` subestimado (razão 1,18, com a escolha do arquivo `-1280`). `tests/unit/product-captures.test.ts` reprovou ao receber um arquivo de 1280 px no lugar do original de 2560 px.
- **Movimento:** amostragem a cada quadro, com preferência normal, mostrou a moldura indo de opacidade 0 a 1 e o título sempre em 1; ao voltar à mesma captura, ela não anima de novo.
- **Inspeção visual:** desktop em densidade 2 (pt-BR claro), celular (pt-BR claro), tablet (en escuro), 320 px (en claro) com a Inter real e 1024 px (pt-BR escuro), além de folhas de contato da matriz de 12 combinações. A 320 e 1024 px, sem overflow global nem elementos cortados.

Duas execuções anteriores do e2e falharam (3 e 72 testes) enquanto outro processo rodava testes no mesmo checkout. Os logs do servidor mostram a conexão com o PostgreSQL descartável sendo encerrada no meio da suíte (`Connection terminated unexpectedly`, depois `ECONNREFUSED`). A execução isolada acima não repetiu o erro; o que encerrou o container não foi determinado.

Limitações: sem leitor de tela real, aparelhos físicos, Safari/Firefox ou Core Web Vitals de campo. `npm run test:integration` não foi executado, porque a entrega não altera persistência. Não há publicação em produção, teste A/B nem comprovação de aumento de conversão. Quem não tem conta não dispõe de caminho para pedir acesso; isso depende de decisão de produto.

## Validação do primeiro redesign — 04/11/2026 (histórico)

Registra a versão com abas e capturas em densidade 1×, substituída no mesmo dia pela versão acima. O caso `keeps the public home isolated` citado abaixo foi movido depois para `tests/e2e/session.test.ts`.

- `npm run build`: aprovado, com `/` dinâmica no servidor. TypeScript do build e `npx tsc --noEmit` passaram.
- `npm run check:messages`: 2.614 chaves não vazias equivalentes em pt-BR/en. Revisão editorial dos textos da landing nos dois idiomas, preservando grafia do produto, moeda das contas e limites atuais.
- ESLint focal em página, componentes, utilitário e teste da landing, Prettier dos arquivos próprios, links locais da documentação de landing/procedência e `git diff --check`: aprovados.
- Sete testes de `tests/unit/public-home.test.ts` aprovados: visitante sem runtime, participante, admin, troca obrigatória de senha, sessão inválida, acesso negado e infraestrutura privada indisponível.
- `npx vitest run --config vitest.e2e.config.mts tests/e2e/public-home.test.ts`: matriz de **20 combinações** de pt-BR/en × claro/escuro × 360/390/768/1024/1440 px. Confere ausência de overflow global, marca de 112 px, três CTAs consistentes, carregamento e fonte responsiva de cada imagem, legendas sintéticas visíveis, setas/Home/End nas abas, FAQ com Enter/Espaço, idioma real e ida ao login. Execução final aprovada em 54,66 s, sem exceções JavaScript ou erros de console. Nenhuma violação detectada pelo axe nas regras WCAG 2.2 A/AA verificadas, inclusive com todas as respostas da FAQ abertas. Sem consulta a endpoints financeiros pela landing.
- A mesma suíte verifica animação após a rolagem, conteúdo final legível, supressão ao mudar para movimento reduzido durante a visita e conteúdo/FAQ/CTA legíveis com JavaScript desabilitado.
- A matriz também passou no bundle público de produção, com `VINTILHA_E2E_PRODUCTION=true npx vitest run --config vitest.e2e.config.mts tests/e2e/public-home.test.ts` (22,15 s). As 20 combinações confirmam explicitamente a face Inter carregada, além dos controles, imagens, animações, acessibilidade e ausência de erros de console. O runtime financeiro de produção continua bloqueado; esse modo serve somente à verificação da página pública neste trabalho.
- `npm run test:integration -- tests/integration/postgres.test.ts -t 'keeps the public home isolated'`: aprovado com PostgreSQL descartável e autenticação real. O HTML público não contém nome, e-mail, conta, ID nem valor do tenant; os CTAs autorizados chegam a `/app`; replay do cookie após logout não recupera acesso. Foram executados somente esse caso e sua preparação, com os outros 43 casos do arquivo ignorados.
- As **60 capturas novas** têm dimensões, conteúdo de cada rota, Inter real aplicada e layout verificados, sem skeletons ou overflow. O lote com Inter foi rejeitado ao final por duas mensagens distintas de erro de console, sem exceções JavaScript. A causa não foi reproduzida: uma passagem diagnóstica pelos 60 cenários e quatro recargas focadas de Cartões terminaram sem erros. Duas imagens com indicador de diagnóstico do Next foram substituídas por capturas estáveis reais. Essa limitação e os hashes dos arquivos finais estão na [procedência](../artifacts/landing/README.md) e no [manifesto](../artifacts/landing/captures.json); o lote original não é declarado livre de erros. As imagens finais totalizam cerca de 2,23 MB. Quatro folhas de contato em `test-results/product-contact-{locale}-{theme}.png` foram inspecionadas, cobrindo todas as imagens; as duas substituições foram revistas individualmente.
- Capturas da landing em `test-results/landing-{locale}-{theme}-{390|768|1440}.png` (12 combinações, ignoradas pelo Git) e prévia `test-results/landing-preview.png`. Inspeção visual em celular, tablet e desktop, com os dois idiomas e temas representados, além de navegação no navegador integrado, troca de idioma e exploração dos módulos. A captura de página inteira aguarda a imagem lazy da aba selecionada para evitar um espaço em branco apenas no artefato de QA.
- Navegadores, servidores de autoria/prévia/teste, container sintético e chaves temporárias foram encerrados/removidos. O Compose e os dados existentes do operador não foram usados para a autoria.

Limitações: verificações automatizadas e inspeção em Chrome/navegador integrado, sem leitor de tela real, aparelhos físicos, Safari/Firefox ou medição de Core Web Vitals de campo. Não foi repetida a suíte global do repositório; os testes acima são os relevantes a esta alteração. Não há publicação em produção, teste A/B nem comprovação de aumento de conversão. O beta continua restrito a desenvolvimento com dados sintéticos.

## Validação executada em 02/11/2026

- `npm run build`: aprovado na retomada final; `/` aparece como rota dinâmica renderizada no servidor. `npm run typecheck` e `npx tsc --noEmit`: aprovados.
- `npm run check:messages`: aprovado, com 1.036 chaves não vazias equivalentes (inclui mensagens do trabalho paralelo).
- `npx vitest run tests/unit/public-home.test.ts`: sete testes aprovados, cobrindo visitante sem runtime, sessão de participante, sessão administrativa, troca obrigatória de senha, sessão inválida, acesso negado e falha da infraestrutura privada.
- `npx vitest run --config vitest.e2e.config.mts tests/e2e/public-home.test.ts`: aprovado novamente na retomada final (81,81 s). Servidor sem banco/chaves/runtime privado, cookie inválido, 20 combinações de pt-BR/en × claro/escuro × 360/390/768/1024/1440 px; imagens reais decodificadas para cada aba, sem overflow global, sem erros JavaScript e sem violações detectadas pelo axe WCAG 2.2 AA. Inclui setas/Home/End, foco/seleção das abas, menus reais de idioma/tema e CTA até o login.
- `npm run test:integration -- tests/integration/postgres.test.ts -t 'keeps the public home isolated'`: aprovado (32,41 s de teste; 24 casos alheios ao filtro ignorados). PostgreSQL descartável, autenticação real, tenant próprio, conta e referência de saldo fictícios persistidos pelos endpoints autorizados. Em pt-BR claro/360 px e inglês escuro/360 px e claro/1440 px, os três CTAs abrem `/app/accounts` e cabem horizontalmente. O HTML público não contém nome, e-mail, conta, ID ou valor financeiro desse tenant. Depois de sair, o replay do cookie emitido não restaura acesso: a home mostra Entrar e a API financeira responde 401. Essa verificação foi separada da jornada ampla de formulários, sem duplicar a matriz visual pública.
- Servidores dos testes da landing e da jornada autenticada usam portas temporárias exclusivas e tratam finalização de processo já encerrado, após conflitos observados entre execuções paralelas. Esses ajustes não alteram o servidor normal do aplicativo.
- Prettier nos arquivos da landing/testes próprios e no snapshot de servidor; `git diff --check`: aprovados. 200 links locais nos documentos revisados, sem destino ausente.
- Inspeção visual no navegador integrado: desktop escuro, celular claro em pt-BR e inglês, troca de tema/idioma e aba de Investimentos. Inspecionadas também as imagens reais de Organização, Contas e Metas e a captura final da landing desktop. Evidências em `test-results/landing-1440.png` e `test-results/landing-390.png` (ignoradas pelo Git).

**Suítes globais não declaradas aprovadas:** a execução global anterior de `npm run test` teve 127 aprovações e duas falhas em `institutions.test.ts` (regex que rejeita `c6.svg` e namespaces XML tratados como conteúdo externo ativo). A última execução focal da jornada ampla de contas/formulários avançou pela home e pelos módulos, mas parou ao procurar o botão de edição de uma categoria em Organização. Esses fluxos e a administração continuam sujeitos às validações de seu trabalho paralelo. Os dois testes de navegador próprios da landing e os sete testes de destino acima passaram; isso não representa aprovação global do produto.

Não verificados: leitor de tela real, dispositivos físicos, zoom nativo, Safari/Firefox e ambiente de produção. Capturas estáticas não são uma demo interativa. A página não usa dados privados reais nem valida o aceite operacional do produto completo.
