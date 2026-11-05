# Redesign da interface — sistema visual e estados vazios

Entrega de 02/11/2026, a pedido do usuário: levar as páginas de módulo de protótipo a um padrão de produção. É apresentação: domínio, casos de uso, APIs e banco não mudaram. Continua valendo o limite de [módulos persistentes](modulos-persistentes.md): somente desenvolvimento, com dados inventados.

A [landing pública](landing-publica.md) reutiliza estes tokens, Inter, Lucide, botões e menus de preferência em uma composição editorial própria. O hero usa a visão geral com o modo Ocultar valores ligado, sem números financeiros; as imagens dos módulos são capturas estáticas de um tenant fictício, em alta densidade. Não substitui as páginas privadas por área.

## Decisão D-37: zero neutro

O usuário pediu que as telas nunca mostrem textos como "Indisponível" ou "Sem dados", e sim `R$ 0,00` ou `0%` neutros e placeholders estilizados. Isso substitui, **somente na apresentação**, a regra anterior de "não substituir ausências por zero".

- **Cálculo não muda.** Domínio e casos de uso seguem retornando `null`; totais nunca somam ausência como zero. Saldo sem referência e ativo sem cotação continuam fora dos totais.
- **Zero neutro é visualmente distinto.** `MoneyValue` com `null` usa cor secundária, `data-zero-state` e texto para leitor de tela ("valor ainda não calculado").
- **Sempre há o próximo passo.** O zero vem junto da ação que resolve a lacuna (`Informar saldo`, `Adicionar cotação`) ou de um aviso de cobertura parcial.
- **Valor ausente nunca é destaque.** O cartão principal (`primary`) só é usado quando o número existe; sem cálculo, a mesma métrica vira um cartão neutro.

Risco aceito: `R$ 0,00` pode ser lido como valor real. Os avisos acima reduzem esse risco, mas não o eliminam; custo desconhecido, por exemplo, aparece igual a custo zero, e só o formulário explica a diferença.

## Regras do sistema

| Tema              | Regra                                                                                                                                                                                                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipografia        | Inter (self-hosted por `next/font`, baixada no build; sem requisição ao Google em execução). Título de página 24/32 semibold, seção 15/20 semibold, painel 14/20 semibold, corpo 13/20, legenda 12/16, micro 11/16. Números sempre tabulares. Títulos com `text-wrap: balance` e texto com `pretty`. |
| Espaçamento       | Grade de 4 px. Conteúdo com 16–24 px laterais, largura máxima de 1280 px. Cartões com 14–16 px internos e 12 px entre si; seções com 24 px.                                                                                                                                                          |
| Alvos             | Toque mantém 44 px (decisão anterior). Com mouse (`pointer: fine`), controles têm 36 px e ações secundárias 32 px. Campos usam 16 px no celular para evitar zoom no iOS.                                                                                                                             |
| Cor               | Paleta B (D-20) preservada: violeta só para ação e destaque. Acréscimos abaixo. Cor da instituição continua identificando a origem.                                                                                                                                                                  |
| Iconografia       | Lucide em blocos tingidos (`IconTile`), decorativos: o texto carrega o significado.                                                                                                                                                                                                                  |
| Texto explicativo | D-42: explicações de conceitos, campos e componentes ficam em pop-ups acionados pelo ícone de ajuda junto ao rótulo ou título, sem deslocar o conteúdo. Erros, consequências de confirmação e avisos operacionais/de cobertura dos dados continuam visíveis.                                         |

### Tokens acrescentados

| Token                                                              | Claro                                      | Escuro                                     | Uso                               |
| ------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------ | --------------------------------- |
| `--subtle`                                                         | `#F1F5F9`                                  | `#273449`                                  | Faixas, hover, trilhas            |
| `--primary-soft`                                                   | `#F3EFFF`                                  | violeta 14%                                | Item ativo, ação suave            |
| `--success-soft`, `--warning-soft`, `--danger-soft`, `--info-soft` | tintas claras                              | semântica 12–13%                           | Selos e avisos                    |
| `--teal`, `--rose`, `--amber`, `--sky` (e `-soft`)                 | `#0F766E`, `#BE185D`, `#B45309`, `#0369A1` | `#5EEAD4`, `#F9A8D4`, `#FCD34D`, `#7DD3FC` | Identidade de métrica e área      |
| `--chart-income` / `--chart-expense`                               | `#0D9488` / `#E0527A`                      | `#14A89A` / `#D9446F`                      | Gráfico mensal                    |
| `--chart-category`                                                 | `#6D28D9`                                  | `#A78BFA`                                  | Gráfico de categorias (uma série) |

O par do gráfico mensal passou no validador de paleta nos dois temas, com separação para daltonismo na faixa 6–8. Por isso a legenda, a ordem fixa das barras e a tabela de valores são obrigatórias.

### Componentes (`src/components/ui`)

`PageHeader`, `Panel`, `Section`, `Stat`/`StatGrid`, `Badge`, `Notice`, `EmptyState`, `IconTile`, `Meter`/`Masked`, `SegmentedNav`, `Disclosure`, `Skeleton` e `TableFrame`, mais `MetricCard` e `InstitutionMark` em `components/financial`. Tabelas usam a classe `.data-table`. Formulários usam os [campos de formulário](#campos-de-formulário--03112026), com container queries para se adaptar à coluna em que estão.

Nenhuma dependência nova foi adicionada. Para tabelas com ordenação e paginação, usar TanStack Table, já aprovado na [arquitetura](arquitetura-tecnica.md).

### Estados vazios

| Situação                      | Tratamento                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------- |
| Valor monetário não calculado | `R$ 0,00` neutro + próximo passo                                                |
| Lista sem itens               | `EmptyState`: ícone, título que diz o que aparecerá ali, frase e ação           |
| Gráfico sem dados             | Moldura com linhas tracejadas e eixo em `0`; não inventa meses nem categorias   |
| Privacidade ativa             | Mesma moldura; `Meter` e percentuais derivados também são ocultados             |
| Carregando                    | `Skeleton` com a anatomia da página; gráfico antes da hidratação usa `Skeleton` |
| Campo opcional vazio          | Linha omitida, em vez de "Não informado"                                        |

## Revisão da lista de contas — 02/11/2026

> Registro histórico: `AccountListItem` e a edição na lista foram substituídos por [cards de coleção](#cards-de-coleção-e-movimentações--02112026).

Cada conta usa `AccountListItem`, com identidade e metadados, saldo rotulado e ações em áreas distintas. No desktop amplo, as ações ficam em uma coluna própria com divisor; em telas menores, passam a uma faixa abaixo da leitura. O saldo deixa de compartilhar uma pilha com o aviso e a edição. Nomes longos podem quebrar linha, mantendo o nome da instituição visível.

“Informar saldo” abre o formulário de referência diretamente na lista; “Editar conta” abre o cadastro existente. O link da área de leitura leva ao detalhe, sem sobrepor os botões. Ausência de referência mantém o zero neutro de D-37, os totais preservam seu cálculo e valores continuam sujeitos à preferência de privacidade. Os formulários reutilizam autorização, endpoints, foco e cancelamento existentes.

Critérios de aceite RF-01/D-06/D-07/D-37: identidade, saldo e ações legíveis sem sobreposição em celular, tablet e desktop; ações utilizáveis por teclado/toque; edição e referência sem sair da lista; equivalência em pt-BR/en e claro/escuro. A orientação para criação de novos componentes está em [AGENTS.md](../AGENTS.md).

Verificação desta revisão: lint e formatação dos dois arquivos de interface passaram; `check:messages` confirmou 1070 chaves equivalentes. Revisão automatizada temporária no Chrome com PostgreSQL descartável e dados sintéticos: nomes longos, conta com/sem referência, pt-BR/claro em 320/360/1440 px e inglês/escuro em 768/1024 px; sem overflow horizontal ou violações axe WCAG 2.2 AA. Conferidas capturas, abertura dos dois formulários, Esc/retorno de foco, gravação de referência pela lista e navegação ao detalhe. Links locais dos documentos alterados conferidos. O typecheck global apontou erros fora desta alteração em `scripts/provision-admin.mts`, `scripts/provision-user.mts` (resolução de `provisioning-cli`) e `tests/integration/postgres.test.ts` (possível `undefined`); nenhum nos arquivos de interface alterados. Não houve validação em dispositivo físico ou leitor de tela real.

## Revisão dos cards de movimentações — 02/11/2026

> Registro histórico: o botão de edição e a faixa inferior no celular foram removidos em [cards de coleção e movimentações](#cards-de-coleção-e-movimentações--02112026).

As linhas de `EntryList` seguem a mesma separação entre leitura e ações adotada nas contas. Ícone, descrição, pendência e contexto da operação compõem a identidade; valor e data têm área própria. Em telas maiores, identidade, valor/data e edição ficam em colunas; no celular, a faixa inferior posiciona valor/data e edição lado a lado. A coluna financeira usa apenas a largura necessária, limitada para valores extremos, sem disputar espaço com os metadados ou sobrepor o link para o detalhe.

A descrição tem limite visual de duas linhas; nomes de contas, categoria, favorecido e tags usam linhas resumidas. O texto integral permanece no DOM, em `title` e no detalhe. Transferências mantêm origem e destino em linhas distintas, com rótulos acessíveis. Não há separadores soltos; muitas tags não aumentam indefinidamente a altura. A descrição continua sendo o nome acessível do link; metadados, valor/data e pendência compõem sua descrição acessível. A edição reutiliza o formulário existente e preserva os filtros após salvar/cancelar. Cálculos, sinais, data/valor da ponta filtrada de uma transferência, privacidade e regras de domínio permanecem os mesmos. Valores grandes também podem quebrar linha nos indicadores de `LedgerSummary`, sem alterar os números.

Critérios de aceite RF-02/RF-03/D-06/D-07: cards compactos, sem sobreposição ou overflow com descrições, nomes e valores longos; origem/destino e pendência identificáveis; edição e navegação independentes por teclado/toque; filtros preservados; paridade em pt-BR/en, claro/escuro e celular/tablet/desktop. O refinamento foi delegado ao subagente Sol conforme [AGENTS.md](../AGENTS.md).

Verificação desta revisão: lint e formatação dos dois componentes, typecheck global e `check:messages` (1070 chaves) passaram; links locais deste documento conferidos. Revisão automatizada temporária no Chrome com banco descartável e dados inventados: receitas, despesas, pendências e transferências, textos longos e valor de R$ 123.456.789,99; sete combinações de pt-BR/en, claro/escuro e larguras de 320/360/768/1024/1440 px, sem overflow horizontal ou violações axe WCAG 2.2 AA. Capturas revisadas; edição via teclado, Esc/retorno de foco, gravação mantendo filtro, navegação ao detalhe, ocultação de valores e datas/sinais das duas pontas ao filtrar cada conta conferidos. Em contexto de toque de 320 px, acionador de edição com pelo menos 44 px e abertura por toque conferidos. Não houve validação em dispositivo físico ou leitor de tela real.

## Cards de coleção e movimentações — 02/11/2026

A pedido do usuário (D-40), para corrigir componentes apertados, com ações disputando espaço com os dados. Só apresentação: domínio, cálculos, APIs e schema não mudaram.

- **`CollectionCard` (`src/components/ui`):** anatomia fixa de faixa de acento, identidade, dado principal e rodapé alinhado à base. O card inteiro é o link, com hover e foco no contorno. Selos curtos, como favorita, ficam na linha do nome. Sem edição; admite uma única ação contextual de próximo passo (D-37). Usado em Contas e Cartões.
- **Contas:** grade com metade da largura a partir de 768 px, com o saldo logo abaixo da identidade. "Informar saldo" aparece só em conta sem referência.
- **Detalhe da conta:** o histórico de movimentações é o conteúdo principal, com filtros por `view` (todas, receitas, despesas, transferências, pendentes), as 20 mais recentes e "Ver todas" mantendo o filtro. O saldo fica em coluna lateral fixa a partir de `xl` e no topo nas demais larguras. Editar fica no cabeçalho; arquivar, no rodapé da página, junto da explicação.
- **`EntryList`:** um único layout em Movimentações e na conta. A linha inteira abre o lançamento; descrição e dados à esquerda, valor e data à direita. No celular, a descrição ocupa a largura toda e o valor fica ao lado dos dados. Na conta, o próprio nome não se repete; transferências mostram só a outra ponta, com seta de direção. A edição fica apenas no detalhe do lançamento.
- **Retorno:** um lançamento aberto a partir da conta volta à conta e ao filtro de origem. O destino é montado só a partir de um ID validado entre as contas autorizadas.
- **Histórico de revisões:** os painéis saíram do detalhe do lançamento e da conta. Os dados, o registro original e `GET /api/accounts/[id]/balance` permanecem. A nota em linha de "revisões anteriores preservadas" também saiu de Investimentos e Patrimônio; a ação de revisar uma declaração continua.

Critérios de aceite RF-01/RF-02/RF-03/D-06/D-07/D-37/D-40: cards e linhas sem botão de edição; edição acessível no detalhe de conta, cartão e lançamento; histórico da conta filtrável e com retorno ao contexto; sem overflow ou sobreposição com nomes longos e valores extremos; paridade em pt-BR/en, claro/escuro e celular/tablet/desktop.

A primeira implementação foi delegada a um subagente; a revisão integrada, com base nas capturas, refez as linhas de movimentação e o layout do detalhe.

Verificação desta revisão, com dados inventados e banco descartável:

- `npm run test:integration -- tests/integration/postgres.test.ts -t 'runs login and persistent account CRUD'`: **jornada aprovada**, com os demais 26 testes filtrados. Inclui a edição da conta no detalhe, os filtros do histórico, o retorno à conta e a ausência de edição nas listas. A suíte de integração completa não foi executada. Uma execução anterior excedeu 30 s em `/app/investments/net-worth`, com outro servidor de teste rodando em paralelo; não se repetiu na execução isolada.
- Revisão temporária no Chrome: 48 renderizações de contas, detalhe da conta (com movimentos, filtro de pendentes, sem referência e sem movimentos), cartões, movimentações e lançamento, em pt-BR/claro 320 e 360 px, en/escuro 768 e 1440 px, pt-BR/escuro 1024 px e pt-BR/claro 1440 px. Sem overflow horizontal ou violações axe WCAG 2 A/AA, 2.1 AA e 2.2 AA. Capturas inspecionadas em 360 e 1440 px; as de 1024 px e cartões foram inspecionadas antes do último ajuste nas linhas.
- `lint`, `typecheck`, `check:messages` (**1069 chaves equivalentes**) e formatação dos arquivos alterados passaram. `npm test`: **190 aprovados e as 2 falhas anteriores de logos** (`c6.svg` e `bb.svg`), fora desta revisão. `build` não foi executado. A remoção final da nota de revisões em Investimentos e Patrimônio passou por essas verificações, sem nova jornada de integração nem capturas.
- Limites: Chromium local, sem dispositivo físico, teclado virtual, Safari/Firefox ou leitor de tela manual.

## Campos de formulário — 03/11/2026

A pedido do usuário: os campos usavam a aparência do navegador (seletor de data do sistema, "Escolher arquivo", caixas `accent-*`, botão de limpar do WebKit, setas de número) e destoavam do Select aprovado. Só apresentação: regras financeiras, schemas, validação, nomes de campo, payloads e URLs não mudaram. Dinheiro continua texto com `inputMode="decimal"`.

**Fonte única:** `src/components/ui/field-styles.ts` define moldura, foco, hover, inválido, desabilitado, tipografia e alvos (44 px no toque, 36 px com mouse, 16 px de texto no celular para evitar zoom do iOS). O Select e o MultiSelect passaram a usar essa fonte. `transactions/components/styles.ts` foi removido.

| Componente                           | Uso                                                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Input`                              | Texto, e-mail, dinheiro, número. `leading`/`trailing`, `currency` (símbolo antes do valor), `inputClassName`. `className` vai para a moldura; `id` e `ref` vão ao `<input>`                                   |
| `Textarea`                           | Mesma moldura; `maxLength` obrigatório                                                                                                                                                                        |
| `DateField`, `MonthField`            | Máscara digitável na ordem do idioma, painel próprio (`calendar-panel`, `floating-panel`) e valor exatamente `YYYY-MM-DD`/`YYYY-MM`; ver [datas e meses](interface-i18n.md#datas-e-meses-digitados--03112026) |
| `Checkbox`, `Radio`, `RadioCard`     | `<input>` nativo com `appearance-none`, no visual do MultiSelect. `RadioCard` tem título e explicação                                                                                                         |
| `SegmentedControl`                   | Poucas opções curtas, sobre rádios nativos; mesma altura de um campo                                                                                                                                          |
| `SearchInput`                        | Ícone e limpar próprios; limpar dispara um evento `input` real                                                                                                                                                |
| `FileInput`                          | Área compacta com ação, arquivo escolhido, troca, remoção e soltar                                                                                                                                            |
| `PasswordInput`                      | `Input` com alternar visibilidade                                                                                                                                                                             |
| `Field`, `FieldError`, `FieldLegend` | Rótulo, ajuda (`help`, para `HelpPopover`, D-42), controle, dica e erro. Passa `id`, `aria-describedby` e `aria-invalid` ao controle por contexto                                                             |

Decisões para revisão do usuário:

- **Erro além da cor:** moldura em vermelho e ícone dentro do campo, inclusive no Select, onde o ícone é o único acréscimo visual. O texto do erro não repete o ícone e passou a `text-xs` em todos os campos.
- **Select no celular:** o texto do campo fechado passou de 14 para 16 px no celular, para ficar igual aos demais campos, que precisam de 16 px contra o zoom do iOS. Tamanhos, menu e comportamento não mudaram.
- **Calendário só pelo botão:** tocar no campo abre o teclado numérico; o ícone abre o painel. Seta para baixo no campo também abre.
- **Seis semanas fixas:** o painel mantém a altura entre um mês e outro. Dias de outros meses aparecem esmaecidos e podem ser escolhidos.
- **Anexos:** o botão "Anexar" no topo do painel virou a área compacta dentro do painel, com soltar arquivo.

Painéis abertos a partir de um campo usam `fixed` e montam dentro do `<dialog>` mais próximo, para não serem cortados pela rolagem do diálogo e entrarem na mesma camada modal. Foram mantidos nativos, por motivo: `<input type="hidden">`, a busca interna do MultiSelect (sem moldura, dentro do menu) e o `<input>` real dentro de cada componente acima.

Teclado do calendário: setas, Home/End (semana), PageUp/PageDown (mês), Shift+PageUp/PageDown (ano), Enter/Espaço, Esc fecha só o painel e devolve o foco ao botão, Tab circula no painel. No painel de mês, setas movem pela grade de três colunas e PageUp/PageDown mudam o ano.

Compatibilidade verificada na tela: `register` (incluindo valores iniciais e `setFocus` em data), `Controller`, foco por `getElementById` no `ResourceForm`, formulários GET de Server Components com `name`/`defaultValue`, `form.reset()` e `fieldset disabled`.

Verificação desta revisão, com usuário e dados sintéticos, no Chrome local em `localhost:3000`:

- Jornadas por script: máscara, data inválida e bissexta, teclado do calendário, gravação de lançamento e compra com valor conferido na requisição, edição com valor inicial, filtros GET, `form.reset()`, limites `min`, fusos Honolulu, Tóquio e Kiritimati, en (`mm/dd/yyyy`), arquivo por escolha e por soltar, alturas de 44/36 px. 68 de 69 verificações passaram; a restante media o fechamento do diálogo da compra em 1,5 s durante a recompilação, e em execução isolada ele fechou logo após a resposta 201.
- Axe WCAG 2 A/AA, 2.1 AA e 2.2 AA: 14 telas em 390/claro e 1440/escuro, incluindo os dois painéis abertos, sem violações e sem overflow horizontal. A última execução antecede só o acréscimo das classes de foco em `forced-colors`.
- Capturas em 390, 820 e 1440 px, claro e escuro, inspecionadas por amostragem; cores forçadas e redução de movimento conferidas no Chromium.
- `lint`, `typecheck` e `check:messages` (2537 chaves equivalentes) passaram. `npm test`: 305 aprovados, incluindo os 26 de `calendar-date`, e 2 falhas fora desta revisão (`administration`, `public-home`: esperam `/app/accounts`, o destino atual é `/app`). A jornada `runs login and persistent account CRUD` para no mesmo ponto, logo após o login, por isso **não** validou estes formulários. `build` não foi executado.
- Não testados: Safari, Firefox, dispositivo físico, teclado virtual e leitor de tela real.

Limites conhecidos: `min`/`max` são comparados como valor ISO, sem hora. O painel de data não permite pular anos distantes em um único gesto além do passo de mês e ano. Navegador sem `Intl.Locale.getWeekInfo` usa domingo como início da semana.

## Por página

Altura da página inteira em 1440 px, com os mesmos dados sintéticos, antes → depois. Páginas que cabem na janela medem 900 px.

| Página        | Altura                       | Estrutura na primeira entrega (cadastros revistos abaixo)                                                                            |
| ------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Visão geral   | 1542 → 932                   | Quatro métricas, filtros recolhidos, dois gráficos, atalhos por área                                                                 |
| Contas        | 900 → 900                    | Três métricas e lista em linhas, com saldo à direita                                                                                 |
| Conta         | 1269 → 900                   | Na primeira entrega, saldo e revisões à esquerda. Atual: saldo em coluna lateral e histórico de movimentações (ver revisão de cards) |
| Movimentações | 5033 → 1978                  | Busca e filtros, seis métricas, gráficos recolhidos, lista em linhas                                                                 |
| Evidências    | 2083 → 1196                  | Métrica e lista em linhas                                                                                                            |
| Lançamento    | —                            | Valor, pontas e dados em um único cartão; edição no cabeçalho                                                                        |
| Organização   | Medição anterior: 1163 → 925 | Abas de categorias/tags, busca por nome e cartões editáveis; cadastro em painel sob demanda (revisão abaixo)                         |
| Cartões       | 913 → 900                    | Cartões com faixa da instituição e limite, depois as três bases                                                                      |
| Cartão        | 2827 → 1533                  | Limite no topo, faturas à esquerda, registro à direita                                                                               |
| Planejamento  | 900 → 900                    | Quatro métricas, próximos eventos e orçamentos                                                                                       |
| Orçamentos    | 2144 → 1146                  | Grade de dois cartões com medidor e seis valores                                                                                     |
| Agenda        | 4100 → 1492                  | Linha do tempo à esquerda; sugestões e séries à direita                                                                              |
| Metas         | 2494 → 1025                  | Grade de dois cartões, reservas por conta, criação recolhida                                                                         |
| Projeção      | 1575 → 1315                  | Métricas, tabela por conta, cenários em duas colunas                                                                                 |
| Investimentos | 1384 → 900                   | Três métricas, tabela de posições, criação recolhida                                                                                 |
| Patrimônio    | 1747 → 900                   | Cinco métricas, bens e dívidas lado a lado                                                                                           |
| Ativo         | 2711 → 900                   | Posições e proventos à esquerda; cotações à direita                                                                                  |
| Módulos       | 1921 → 1191                  | Grade de três colunas com selo de estado                                                                                             |

## Verificação de 02/11/2026

- `lint`, `typecheck`, `format:check`, `check:messages` (881 chaves equivalentes), `build`: passaram. `test`: 121 testes. `test:integration`: 22 testes, incluindo axe WCAG 2.2 AA e overflow em 14 páginas, e uma nova verificação de D-37.
- Auditoria adicional em banco temporário com dados sintéticos: 264 renderizações (26 rotas com dados e 18 vazias, em seis combinações de idioma, tema e largura de 360 a 1440 px), sem violação axe, sem overflow e sem os textos proibidos.
- Conferidos em navegador: gráficos dentro de área recolhida, privacidade em valores, medidores e percentuais, e criação de orçamento pela interface.
- Corrigidos no caminho: `id`s do construtor de cenários que causavam erro de hidratação, e valores não mascarados em "Dívida de cartão considerada" e no valor original de dívidas.

Não testados: leitor de tela real, Safari/Firefox, dispositivos físicos. Permanecem sem máscara de privacidade os valores em rótulos de botão ao vincular crédito (`linkCredit`, `linkTo`) e na lista de compras do estorno; é anterior a esta entrega. O `next build` agora precisa de acesso à rede para baixar a fonte.

## Revisão de Organização — 02/11/2026

A pedido do usuário, o formulário fixo foi substituído por um cadastro sob demanda. A página prioriza a coleção, com abas **Categorias** e **Tags**, contagens, busca por nome sem distinção de acentos e cartões que abrem a edição. Na aba de categorias, a busca também considera o nome da categoria superior. Cada aba explica seu uso e oferece uma ação contextual de criação.

- **Cadastro:** nome e ícone lado a lado, prévia do resultado e ações de cancelar/salvar. Tags não exibem tipo nem categoria superior. Categorias permitem escolher uma superior, excluindo o próprio item e seus descendentes na edição; o servidor continua revalidando os relacionamentos.
- **Texto simplificado:** por refinamento do usuário, o cadastro de categoria começa diretamente nos campos, sem o parágrafo "Escolha um nome e um ícone…". A legenda da prévia é "Vai aparecer assim:", com equivalente em inglês.
- **Ícones:** há uma opção padrão. O catálogo só abre ao clicar no ícone; cada opção mostra apenas o símbolo, com nome acessível e tooltip. Escolher um ícone preenche o nome apenas se estiver vazio.
- **Responsividade:** cadastro como painel inferior no celular e diálogo central no desktop; catálogo de ícones central, com largura e altura limitadas à janela. Rolagem interna, área segura inferior e alvos de toque de 44 px.
- **Teclado:** setas/Home/End nas abas, foco inicial no nome, foco contido nos diálogos, Esc para fechar o painel ativo e retorno ao acionador. O seletor de categoria superior monta seu menu dentro do diálogo para participar da mesma camada modal.
- **Resultado:** gravação usa os endpoints existentes e mantém controle de versão, autorização por tenant e vínculos. Erros preservam os campos; sucesso fecha o painel e atualiza a coleção. Busca e aba permanecem durante a edição. Não há alteração de schema, cálculo ou política financeira.

Critérios de aceite RF-02/D-06/D-07: criar/editar categorias, subcategorias e tags; manter nomes personalizados ao trocar ícones; cancelar sem gravar; impedir escolha de descendente como superior; pesquisar com/sem acentos; ausência de overflow e foco utilizável em celular/desktop, pt-BR/en e claro/escuro.

Verificação desta revisão, com dados inventados:

- `npm run test:integration`: **22/22 aprovados**. A jornada acrescentada cria categorias/subcategorias/tags, confirma persistência após recarga, edita tags, verifica busca sem acentos, exclusão de descendentes das opções de categoria superior, setas nas abas, Esc e retorno de foco. Cobre inglês/escuro/1440 px e português/claro/360 px, com axe no cadastro de tag e no catálogo de ícones. A regressão existente mantém autenticação, isolamento, cifra e a matriz de 14 páginas nos dois recortes.
- `lint`, `typecheck`, `check:messages` (**914 chaves equivalentes**) e `build` passaram. Formatação dos arquivos alterados e `git diff --check` passaram. Os 12 links locais/âncoras dos três documentos alterados foram conferidos.
- A suíte unitária teve **122 aprovados e duas falhas anteriores em instituições**, sem arquivos desse módulo alterados nesta revisão: o teste de nome de arquivo não aceita o dígito de `c6.svg`, e o teste de SVG recusa namespaces de edição de `bb.svg`. O `format:check` global também aponta formatação anterior em `src/modules/institutions/catalog.ts`.
- Quatro capturas (coleção e criação de tag, celular/claro e desktop/escuro) foram inspecionadas. O código foi sincronizado com a web de desenvolvimento em `localhost:3000`, preservando banco e volumes. Sem teste manual com leitor de tela, Safari/Firefox, teclado virtual ou dispositivo físico.

Após o refinamento textual solicitado pelo usuário, lint, tipagem, formatação dos arquivos alterados e paridade de **913 mensagens** passaram. A suíte de integração acima foi executada antes desse ajuste de texto.

## Cadastros em pop-ups nos módulos financeiros — 02/11/2026

O usuário aprovou o padrão de Organização e pediu sua aplicação às telas existentes, citando o cadastro de ativo e o construtor de cenários. Três subagentes Sol revisaram e implementaram Investimentos, Planejamento e Contas/Cartões/Lançamentos; a integração e a validação compartilham o mesmo componente de diálogo.

As páginas priorizam métricas, coleções e consulta. Ações de criar/editar abrem um pop-up contextual; o formulário só monta quando aberto. Filtros GET, tabelas, detalhes consultivos e ações diretas de arquivar/restaurar mantêm sua função na página. Isso reorganiza apresentação e navegação, sem alterar cálculos, payloads, schema financeiro, controle de versão ou autorização por tenant.

| Área          | Fluxos em pop-up                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Visão geral   | Nova conta e novo lançamento, usando o recorte atual                                                                                           |
| Contas        | Criar na coleção; editar no detalhe; informar saldo na coleção e no detalhe; revisar referência no detalhe                                     |
| Movimentações | Criar no recorte e editar no detalhe; favorecido, tags e notas em "Mais detalhes", com abertura automática quando necessário para mostrar erro |
| Cartões       | Criar/editar; compras, encargos e estornos; pagamentos por fatura                                                                              |
| Investimentos | Criar/editar ativo; posições, proventos e cotações; criar/atualizar bens e dívidas                                                             |
| Planejamento  | Criar/editar orçamentos, metas e recorrências; reservas/aportes, exceções, sugestões e vínculos; criar/editar/executar cenários                |

### Componente e comportamento

`FormDialog`/`FormDialogCancel` e seu contexto estão em `src/components/ui/`. Usam `<dialog>` nativo para foco contido e fundo inerte, painel inferior no celular, diálogo central no desktop, largura limitada e rolagem interna. Cabeçalho com ação de fechar, nome acessível único, foco inicial no primeiro controle e retorno ao acionador ao cancelar. Português/inglês e temas usam os catálogos/tokens existentes.

`ResourceForm` e os formulários próprios integram cancelamento, bloqueio de fechamento durante envio, campos preservados após falha e fechamento somente após sucesso. O Select monta seu portal dentro do diálogo ativo. A validação de `ResourceForm` foca o primeiro campo inválido e associa sua mensagem ao controle.

Ao salvar em um pop-up da coleção, a rota, os filtros e o contexto permanecem; os dados são atualizados e há mensagem de sucesso. As URLs dedicadas `/new` e `/edit` continuam acessíveis e abrem o formulário em diálogo, com cancelamento para sua origem e navegação após salvar conforme o fluxo anterior. Simular um cenário mantém o resultado no diálogo; salvar o cenário fecha o cadastro e atualiza a coleção. Executar um cenário salvo abre o resultado sob demanda.

Critérios RF-01/02/05/07/08/09/10/11/23/24/25: criação/edição acessíveis nas coleções; erro não descarta o rascunho; envio não pode ser interrompido pelo fechamento do diálogo; sucesso mantém o recorte; Esc fecha só a camada ativa; seletores abrem na camada correta; cadastro, cancelamento, foco e rolagem utilizáveis em celular/tablet/desktop, pt-BR/en e claro/escuro.

### Verificação dos cadastros

- Jornada financeira isolada aprovada com `npm run test:integration -- tests/integration/postgres.test.ts -t 'runs login and persistent account CRUD'`: **1 cenário amplo aprovado**, demais testes filtrados. Verifica cadastro/edição de conta, referência de saldo, cartão/compra, meta, ativo, lançamento com filtro preservado e criação/execução de cenário. Uma resposta 503 mantém o ativo preenchido e permite tentar novamente; envio pendente bloqueia fechar/Esc; simular mantém o resultado aberto e salvar atualiza a coleção.
- Matriz de **26 apresentações de pop-ups em dez fluxos**: os dez cadastros em en/escuro/1440 e pt-BR/claro/360; ativo, cenário e compra de cartão também em en/claro/768 e pt-BR/escuro/320. Confere limites da janela, overflow, foco contido, retorno ao acionador, menu do Select e cancelamento sem navegação. Axe WCAG 2 A/AA, 2.1 AA e 2.2 AA executado nos dez diálogos em 360/1440 px. Mantida a regressão de 14 páginas e de Organização no mesmo cenário.
- `lint`, tipagem, paridade dos catálogos, build, formatação dos arquivos da interface alterados e `git diff --check` passaram. Conferidos 18 links locais/âncoras nos documentos desta revisão. O build antecedeu os ajustes finais de disposição de botões/rótulos, que passaram na tipagem, lint e jornada final.
- A execução ampla inicial teve 22 aprovados e duas falhas: a jornada de interface foi corrigida/verificada na execução isolada acima; a criação de usuário na administração respondeu 409 em trabalho paralelo fora deste redesign. A suíte unitária executada teve 131 aprovados e as duas falhas anteriores de logos documentadas acima. Não se declara a suíte completa aprovada.
- Execuções paralelas disputavam a porta fixa do teste; o servidor financeiro passou a usar uma porta temporária. As expectativas de interface usam 15 s para incluir compilação das rotas do servidor de desenvolvimento; não há espera fixa para esconder falhas. Capturas de ativo e cenário foram inspecionadas em celular/tablet/desktop. Componentes e telas financeiros foram sincronizados com a web local, preservando banco e configuração.
- Limites: Chromium local, dados inventados, sem dispositivo físico, teclado virtual, Safari/Firefox ou leitor de tela manual. Não houve integração financeira externa ou implantação em produção.

## Ajuda contextual — 03/11/2026

D-42, a pedido do usuário: textos auxiliares que explicam conceitos, campos ou componentes aparecem apenas após interação com um ícone de interrogação junto ao rótulo ou título. O exemplo de “Provisão: despesa futura com vencimento…” fica na ajuda de **Tipo** no cadastro de meta.

`HelpPopover` usa um popover nativo em camada superior, posicionado junto ao acionador e limitado à janela. Abertura por clique, toque, Enter ou Espaço; fechamento pelo mesmo ícone, botão de fechar, clique fora ou Esc. Esc/botão de fechar devolvem o foco ao ícone. Dentro de um cadastro, Esc fecha só a ajuda. A explicação não abre apenas por foco e não ocupa espaço no fluxo ao abrir. O nome acessível identifica o contexto e os catálogos têm equivalência em pt-BR/en; aparência usa os tokens dos temas.

O padrão está nos títulos de página/painel/seção, descrições de métricas, dicas de `Stat`, descrições de cadastros e dicas dos campos de `ResourceForm` (incluindo seleção múltipla e checkbox). Os formulários próprios de contas, saldos, cartões, lançamentos, câmbio, conciliação, acertos, importação, notificações e senhas reutilizam o componente. O desenho/implementação do componente e das integrações compartilhadas foi delegado conforme [AGENTS.md](../AGENTS.md), com revisão integrada.

Erros de validação continuam ao lado do campo, com associação acessível e alerta. Confirmações mantêm as consequências visíveis; estados vazios, status e avisos operacionais/de cobertura dos dados permanecem em seu contexto. Esta revisão trata da apresentação, sem alterar cálculos, persistência, payloads ou autorização.

Critérios RF-23/RF-24/RF-25: texto inicialmente oculto; acionamento por teclado, mouse e toque; ajuda legível dentro da janela em celular/tablet/desktop; abertura sem deslocar o formulário; Esc preserva o cadastro e retorna o foco; clique fora/mesmo ícone fecham; paridade pt-BR/en e claro/escuro. A jornada de integração inclui verificações da ajuda de Tipo em Metas e capturas nas quatro combinações de viewport/idioma/tema.

## Navegação móvel em drawer — 03/11/2026

D-43, a pedido do usuário: em telas estreitas, a navegação inferior é substituída por um botão de menu no canto superior esquerdo, fechado por padrão. Ao acionar, abre-se um drawer modal pela esquerda, dimensionado para manter os rótulos legíveis sem ocupar espaço além do necessário; ele reutiliza os módulos, ícones, títulos e agrupamentos da sidebar desktop. Em tablets com espaço suficiente, pode-se manter a sidebar desktop. A seleção ativa acompanha a URL. Navegar por um item fecha o drawer; fechamento por Escape, botão e clique no fundo restaura o foco ao acionador. A lista de módulos continua rolável sem scrollbar visível no drawer e na sidebar desktop; overscroll nas bordas fica contido no menu.

Critérios RF-23/RF-24/RF-25: acionador acessível por teclado e toque; modal bloqueia a interação com o fundo e mantém foco; botão de fechar claramente identificado; área de itens rola independentemente em telas baixas, sem scrollbar visível, e rolagem além dos limites não afeta a página; toque fecha e navega; foco retorna ao acionador; drawer sem overflow horizontal, com largura suficiente para títulos e módulos legíveis em pt-BR/en e temas claro/escuro. A sidebar desktop mantém a rolagem funcional sem mostrar a scrollbar. Conferir capturas em celular, tablet e desktop.

Verificação desta revisão:

- Cenário focado `npm run test:integration -- tests/integration/postgres.test.ts -t 'shows contextual help'`: aprovado com PostgreSQL descartável e Chrome, sem acessar o banco do operador. Abrange pt-BR/claro/360 px, en/escuro/1440 px, en/claro/768 px e pt-BR/escuro/320 px; nomes longos e valor extremo digitados sem gravar; quatro capturas inspecionadas. Confere ausência de deslocamento do formulário e de overflow, limites do pop-up, teclado, acionador, botão de fechar, clique fora, Esc e retorno de foco. Axe WCAG 2 A/AA, 2.1 AA e 2.2 AA sem violações nesses quatro recortes. Contexto de toque de 390 px verifica acionamento por toque e alvo de 44 px. A execução final também passou com a ajuda do título da página e os erros de validação do cadastro visíveis e associados ao campo inválido.
- Lint dos arquivos da alteração, paridade pt-BR/en, formatação e `git diff --check` passaram. Links locais/âncora de ajuda conferidos. A tipagem passou antes de surgirem alterações paralelas no checkout; na verificação posterior, aponta `src/components/ui/date-field.tsx:160` (`string` incompatível com `"text"`), fora desta revisão. O restante do checkout continua em trabalho paralelo.
- A jornada financeira ampla foi tentada, mas não é declarada aprovada: primeiro encontrou expectativas antigas de destino do login/CTA; após alinhamento temporário, parou em um seletor antigo de cadastro de compra. Esses ajustes de navegação foram retirados do diff e a ajuda recebeu cenário próprio. A suíte completa e o build não foram executados nesta revisão.
- Limites: Chrome local com dados inventados; sem Safari/Firefox, leitor de tela manual ou dispositivo físico. O componente já consta no container web de desenvolvimento pelo fluxo de sincronização existente.

## Assistente em formato de conversa — 04/11/2026

A página `/app/assistant` reutiliza tokens, componentes de campo, botões, ajuda contextual e aviso de serviço do projeto. `AssistantConversation` mantém uma coluna central, com mensagens em sequência e campo de escrita na base. A conversa rola independentemente, sem sobrepor o campo; o espaço acompanha a janela visível. Mensagens do usuário e respostas têm identidade textual, hierarquia e apresentação distintas; evidências e hipóteses ficam junto da resposta correspondente. O desenho e a implementação foram delegados a subagente conforme `AGENTS.md`, com revisão integrada por capturas.

Enter envia, Shift+Enter quebra linha e composição de caracteres não dispara envio. O campo cresce até um limite e tem orçamento de 1.000 caracteres. Envios simultâneos são bloqueados; falha preserva a pergunta e oferece nova tentativa sem duplicá-la. A chegada de resposta não desloca quem está lendo mensagens anteriores, e há uma ação para voltar às últimas mensagens. O histórico não é uma região de anúncios contínuos: estados são anunciados separadamente sem conteúdo financeiro, e erros permanecem visíveis. O modo de privacidade substitui as mensagens e remove evidências da apresentação.

D-41 permanece: disponibilidade consultada no endpoint privado existente; envio bloqueado enquanto o conector não estiver disponível ou não puder ser verificado. O aviso operacional fica visível; a ajuda explica atalhos e limites sem ocupar uma faixa adicional. Não foram acrescentados SDK, provedor, persistência de conversas nem ferramentas financeiras. Ver [escopo e critérios RF-19](ia-insights-relatorios.md#interface-de-conversa--04112026) e [conectores](conectores-externos.md#interface-de-conversa--04112026).

Em janelas de pouca altura, incluindo paisagem, o campo, a ajuda e o envio ficam lado a lado; rótulo e contador permanecem acessíveis. A área de leitura mantém pelo menos 96 px. Em alturas extremas, o fluxo da página pode rolar para preservar o acesso aos controles, sem cortar o conteúdo.

Refinamento visual solicitado em 04/11/2026, com referência do campo de conversa do GPT: o rótulo “Sua pergunta” fica apenas para leitores de tela, a área de escrita perde a moldura interna e o envio usa um botão circular. Há uma única moldura externa, que também recebe o indicador de foco do teclado. Ajuda e contador ficam junto das ações, sem uma linha de título própria.

Verificação desta revisão:

- `npm run test:integration -- tests/integration/postgres.test.ts -t 'runs the assistant conversation'`: cenário focado aprovado, com 39 cenários filtrados; PostgreSQL descartável e Chrome, sem acessar o banco do operador. Confirma conector real indisponível/503 e ausência de envio pela interface nessa condição. Doubles exclusivos do teste exercitam envio, resposta com evidência/hipótese, falha, nova tentativa sem duplicação, payload inválido, disponibilidade não confirmada, privacidade, descarte do histórico ao recarregar e rolagem preservada durante leitura anterior.
- Estados vazios em pt-BR/claro/360, en/escuro/1440, en/claro/768 e pt-BR/escuro/320; conversa longa em 1440/768/320 e paisagem 667×320. Conferidos overflow, campo dentro da janela, área de leitura mínima e capturas com nomes/textos longos, palavra sem espaços, valor extremo sintético e seções opcionais presentes/ausentes. Axe WCAG 2 A/AA, 2.1 AA e 2.2 AA sem violações nesses recortes e na resposta com evidências. Contexto móvel de toque em 390 px verifica escrita, ajuda, preservação do rascunho e alvo de envio de 44 px. Capturas de celular, tablet, desktop e paisagem inspecionadas; a inspeção de paisagem motivou a composição compacta.
- Dois testes unitários existentes de conectores passaram. Lint geral, tipagem, build, paridade das 2.557 chaves pt-BR/en, formatação dos arquivos desta alteração e `git diff --check` passaram. Conferidos 69 links locais/âncoras dos documentos relacionados. A suíte completa não foi executada nesta revisão.
- Limites: Chrome com dados inventados e respostas controladas em teste; sem leitor de tela manual, teclado virtual/dispositivo físico ou outros navegadores. Nenhum funcionamento da OpenAI, cálculo financeiro novo, persistência de conversa ou liberação de produção foi validado.

## Movimento e skeletons — 04/11/2026

D-46, a pedido do usuário: a aplicação ganha skeleton por módulo, animação breve ao abrir e fechar pop-ups, blur na página atrás deles e animações discretas onde couberem.

- **Skeletons:** cada rota de `src/app/app` tem um `loading.tsx` próprio, composto com `src/components/ui/page-skeleton.tsx`, que reproduz a estrutura da página sem texto nem valores. Não existe mais `src/app/app/loading.tsx`: ele envolvia todas as rotas e fazia a Visão geral aparecer antes do skeleton do módulo. A Visão geral fica no grupo `src/app/app/(overview)`. Rota nova sob `/app` precisa do seu `loading.tsx`.
- **Pop-ups:** modais, sheet e drawer ficam montados durante a saída com `data-state="closing"`; `src/lib/use-exit-animation.ts` lê as animações CSS do próprio elemento e só então desmonta, sem repetir duração em TypeScript. `HelpPopover` usa transição discreta do popover nativo. Menus (`Dropdown`) animam na entrada e na saída; listas de `Select` e calendário (`FloatingPanel`) só na entrada.
- **Blur:** modais e drawer usam `.modal-backdrop` (6 px e escurecimento). A ajuda contextual usa 1 px e escurecimento leve, porque explica algo que a pessoa continua lendo. Menus e painéis de campo não têm blur.
- **Demais animações:** entrada do conteúdo da página (`.page-stage`), cards de coleção em sequência com elevação no hover, pressão de botão, barra de `Meter`, revelação de gráficos, `Notice`, `Disclosure` e turnos do assistente. Trocar parâmetros de busca pode repetir a entrada da página, sem alterar o layout. Valores monetários não são animados.
- **Regras:** entrada de 140 a 240 ms, saída de 100 a 150 ms (barra de `Meter` 500 ms, gráficos 600 ms), só `opacity` e `transform`, salvo o `clip-path` dos gráficos e o fundo do popover; nenhum `transform` permanece em repouso, porque transformaria o diálogo no bloco de contenção dos painéis fixos. `prefers-reduced-motion` desliga tudo, inclusive `::backdrop`, e a saída termina na hora.

## Revisão do layout móvel — 04/11/2026

A pedido do usuário, todas as rotas de `/app` foram revisadas em 320, 360 e 390 px, com dados sintéticos variados, e os avisos de overflow conferidos também em 768 px. Padrões que passam a valer:

- **Busca:** placeholder curto e ação na mesma linha do campo. O que a busca considera fica na ajuda contextual da página.
- **Abas e tabelas largas:** `SegmentedNav` e `TableFrame` usam `ScrollFade`, que esmaece a borda com mais conteúdo; em `SegmentedNav`, ele também centraliza a aba atual.
- **Cabeçalho da página:** com três ações ou mais, ou com `.page-action-compact`, as secundárias com contorno mostram só o ícone no celular e o texto continua como nome acessível.
- **Tabelas principais:** `.data-table-stack` transforma linhas em pares rótulo/valor no celular. Cada célula declara `data-label`.
- **Valores monetários:** um número nunca quebra no meio. `.metric-value` reduz a fonte com o tile e, em valor grande, só quebra entre a moeda e o número. Abaixo de 360 px, os tiles ocupam uma coluna.
- **Selos:** contas e cartões ativos não mostram selo de estado no cabeçalho; só o arquivado aparece.

Verificação: Chrome com emulação móvel e dados inventados, sem Safari, Firefox ou dispositivo físico. Formulários em pop-up foram vistos apenas nas rotas `new` e `edit`.

## Simplificação de Novo acerto — 04/11/2026

O usuário pediu refatorar o pop-up porque a escolha do tipo, os campos de direção e o formulário simultâneos tornavam o cadastro complexo e confuso. O fluxo passa a usar revelação progressiva: primeiro duas ações de escolha; depois, somente o formulário escolhido. Selecionar o tipo abre o formulário diretamente, sem uma confirmação intermediária. A ação compacta **Trocar tipo** volta à escolha e preserva os rascunhos enquanto o diálogo permanece aberto; fechar/cancelar ou salvar encerra esse rascunho. O título identifica o formulário atual, e as explicações ficam na ajuda contextual do cabeçalho.

No valor avulso, **Vou receber / Vou pagar** define a direção com um único campo para a outra pessoa: **Quem te deve? / A quem você deve?**. O usuário não precisa preencher ou inverter um campo fixo com seu próprio nome. Valor, pessoa, descrição e data formam o conteúdo principal; o contrato continua enviando devedor/recebedor explícitos e não cria caixa no cadastro.

A divisão mantém valor total, participantes, quem pagou, métodos e prévia exata. O vínculo opcional com lançamento fica sob demanda. O desenho e a implementação foram delegados conforme `AGENTS.md`, com revisão integrada por capturas; nenhum comportamento financeiro ou fronteira de persistência foi alterado por esta refatoração.

Os dois formulários seguem a mesma ordem: o dinheiro vem em destaque com o símbolo da moeda (**Total** ou **Valor**), seguido de descrição e data. Os métodos de divisão ocupam a largura toda em uma só linha. Nas linhas de participante, as partes ficam alinhadas à direita; em telas estreitas, nos métodos com campo de valor, o nome ocupa a primeira linha e o valor a seguinte. O espaço do botão de remover só é reservado quando há o que remover.

Correção em `DialogSurface`, válida para todos os pop-ups: a área rolável passou a ser `relative`. Sem isso, conteúdo `sr-only` escapava dela e criava rolagem no próprio `<dialog>`; em telas baixas, abrir **Dividir uma despesa** tirava da tela o título e o botão de fechar e deixava uma faixa vazia embaixo. A altura interna também desconta a borda de 2 px. A jornada de Acertos agora verifica que o diálogo não rola e que o título segue visível.

Critérios: escolha e cadastro têm hierarquia distinta; um só formulário visível; rascunhos preservados ao trocar tipo e descartados ao fechar; direção inequívoca nas duas línguas; preenchimento, validação, foco, Escape e toque funcionais; ausência de overflow/cortes em celular, tablet e desktop, temas claro/escuro. Regras de divisão, vínculo opcional e pagamentos existentes continuam cobertos pela jornada de Acertos. Ver [RF-13](requisitos-funcionais.md#rf-13--espaço-pessoal-exclusivo-isolamento-e-acertos) e [implementação](modulos-pendencias.md#acertos-com-dois-tipos-de-registro--04112026).

## Foco programático sem aspecto de seleção — 04/11/2026

Pop-ups, drawer, alertas e títulos recebem foco por script para que o leitor de tela os acompanhe, mas ninguém chega a eles com Tab. A regra global de `:focus-visible` os pintava como selecionados: no drawer móvel, por exemplo, sobrava só a linha roxa à direita. Os navegadores divergem sobre quando isso ocorre (WebKit após um clique, Chromium após uma tecla), e por isso o defeito parecia ocasional e voltava a cada correção feita em um só componente.

A exceção agora fica em `globals.css`: `dialog`, `[popover]` e elementos com `tabindex="-1"` não exibem o anel, salvo controles (`a`, `button`, campos, `summary` e papéis `menuitem*`, `option`, `tab`), que usam `tabindex="-1"` para foco itinerante e continuam mostrando onde o teclado está. Não acrescente `outline-none` em componentes para esse caso.

Critérios: abrir um pop-up ou o drawer por ponteiro ou teclado não contorna a superfície; alerta focado após erro também não; itens de menu, links e botões mantêm o anel no teclado. Teste em `tests/e2e/focus-surfaces.test.ts`.

## Tela de login — 04/11/2026

Pedido do usuário durante o redesign da [landing](landing-publica.md), para que a entrada acompanhe a mesma linguagem. Só apresentação: autenticação, segundo fator, código de recuperação, destinos e beta fechado (D-39) não mudam.

- **Formulário primeiro:** sem card, centrado na coluna, com título maior e botão de largura total. O texto do aviso passa a ser direto: o beta é fechado e a conta é criada pelo administrador.
- **Painel a partir de 1024 px:** repete a mensagem da landing e mostra a visão geral real com o modo Ocultar valores (`overview-private`), sem métricas financeiras, com legenda de dados sintéticos. Largura limitada a 768 px, a nativa da captura, para manter a nitidez. A imagem é cortada dentro do painel e a página não rola por causa dela.
- **Abaixo de 1024 px:** só o formulário. A imagem é lazy dentro de um painel oculto e não é baixada.
- **Topo:** a marca leva a `/`; idioma e tema continuam disponíveis (D-48).
- **Foco do erro:** o aviso de falha recebe o foco depois de aparecer, em `useEffect`. O `requestAnimationFrame` anterior não dava esse resultado de forma confiável, e `tests/e2e/session.test.ts` falhava por isso.

Aceite, coberto por `tests/e2e/login.test.ts`: pt-BR/en × claro/escuro × 320/390/768/1024/1440 px sem overflow, sem rolagem vertical em altura de 900 px e sem violações do axe; botão de entrar visível; nenhuma captura baixada no celular; em densidade 2, ao menos 1,9 pixel do arquivo por pixel CSS em 1024/1440/1920 px; marca volta à página pública; confirmação de senha alterada visível sem tirar o formulário da tela.

Validação de 04/11/2026: `tests/e2e/login.test.ts`, `session`, `focus-surfaces`, `public-boundaries` e `page-audit` com 167 testes aprovados; o teste do foco no erro, antes falho também sem esta mudança, passou a passar. `npm test`, `typecheck`, `lint` e `format:check` aprovados. Inspeção de telas em celular, tablet e desktop nos dois temas e idiomas representados. Sem leitor de tela real, aparelhos físicos ou Safari/Firefox.
