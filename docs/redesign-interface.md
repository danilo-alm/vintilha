# Design da interface

Regras atuais para as telas do Vintilha. A implementação deve reutilizar componentes e tokens existentes; esta página descreve o comportamento visual, não o estado dos módulos.

## Direção: a conta que fecha

O Vintilha se apresenta como um extrato bem impresso, não como um kit de cards. O elemento marcante é a **soma visível** (`Sum`): parcelas com sinal, valores alinhados à direita, um traço e o total. Todo o resto é silencioso para que ela apareça.

- **Cor tem função.** Papel azulado frio, tinta azul-escura e violeta só para ação principal, área atual, links e foco. Verde e vermelho só quando significam algo, sempre com sinal ou texto. Não use blocos grandes de violeta nem cor decorativa em ícones.
- **Superfícies planas.** Botão em pílula; os outros cantos seguem a [escala](#cantos-d-63). Sem contorno nem sombra em repouso e sem levantar no hover; só o que flutua (menu, ajuda, diálogo) tem borda e sombra. Ver [superfícies](#superfícies-d-61).
- **Uma família de letra.** IBM Plex Sans 400, 500 e 600, com algarismos tabulares nos valores. Nada abaixo de 12px, nada em caixa-alta espaçada; campos usam 16px no toque para o iOS não ampliar a página.

### A trilha (D-80)

O dinheiro no tempo tem um desenho só, igual em gráfico, lista e meta:

- **Linha cheia** (`trail`) é o que aconteceu; **pontilhada** e **bolinha vazada** são o que está previsto; o ponto violeta (`today`) é hoje, e o anel violeta é o destino. Vermelho é atraso, sempre com a palavra.
- **Barra:** parte cheia é o gasto, parte vazada com contorno é o previsto (`planned` do `ShareBar`).
- **Peças** (`src/components/financial`): `TrailChart` (saldo ao longo dos dias), `Timeline` (lista por data), `GoalTrail` (quanto falta de uma meta), `ColumnsChart` (meses), `StateDot`.
- As marcas do gráfico vêm do modelo de leitura, que escolhe o que importa; o componente não decide nem calcula.
- **Cada ponto do `TrailChart` responde** ao mouse, ao toque e às setas do teclado (`detail`): o dia, o saldo e o que entrou ou saiu, com sinal. O dia mostra os quatro maiores e conta os outros. No toque o detalhe fica até tocar fora; Esc fecha. Quem usa leitor de tela percorre os mesmos pontos em uma frase. Os eventos vêm de `events` em `balanceTrail`, `freeTrail` e `trailAhead`; o texto, de `useTrailDetail`. Transferência própria entre contas da mesma soma não aparece, e o que já venceu fica em hoje, porque o dinheiro ainda não saiu. No modo privado não há o que percorrer.
- Valem para Início, Lançamentos, Favorecidos, Contas, Câmbio, Cartões e Planejamento. As outras áreas usam as peças comuns e ainda não têm desenho próprio.

## Superfícies (D-61)

O cartão se separa da página só pela própria cor, com pouca diferença: `#f7f9fc` e `#ffffff` no claro, `#101624` e `#141b2a` no escuro.

- **Cartão:** `Card`, `Panel`, `CollectionCard`, `Disclosure` com `variant="card"` ou `EmptyState`. A borda usa o token `outline`, transparente no contraste padrão. Não escreva `border-divider` em um cartão.
- **Grupo dentro de cartão:** `inset` (`src/components/ui/card.tsx`), na cor da página, em vez de outro cartão ou de uma moldura.
- **Linhas de um cartão:** classe `rows`. O fio para antes da borda, com recuo em `--row-inset` (1rem), porque um fio até a borda desenha a moldura que o cartão não tem.
- **Mantêm borda visível:** campo, botão, item selecionável, diálogo, menu, ajuda e `Toaster`. Seleção, erro e foco têm cor e forma próprias; nenhum depende da borda do cartão.
- **O que abre algo** tem seta sempre visível e, com o mouse, fundo suave (`subtle` a 60%) e nome em violeta.
- **`CollectionCard`:** valor e barra começam sob o nome. Abaixo de 22,4rem (320 px) passam a ocupar a largura do cartão, para o valor não quebrar.
- **Título de `Panel`** tem 16px e não tem ícone nem fio embaixo. `mark` põe um ícone só quando o bloco pede atenção (`warning` ou `danger`).

## Azul-noite: a âncora da página

O azul-noite (`#0b1222`, classe `night`) marca a moldura (sidebar, drawer e, no celular, as barras de cima e de baixo) e **um único bloco por página**: `Anchor`, com o número que a página existe para responder. Se tudo for escuro, nada se destaca; painéis, cartões, listas e formulários ficam no claro. Página sem uma resposta única (agenda, revisão, configurações) não ganha o bloco.

- `.night` redefine os mesmos tokens semânticos, então componentes não têm variante escura própria. No tema escuro a navegação é quase preta (`#060a12`) e o bloco principal é um azul-noite mais claro que os cartões (`mainOnDark`, em `tokens.ts`), sem contorno (D-80).
- `data-1` a `data-4` são a família de azuis das partes de um todo; `data-soft` é a superfície secundária. Eles não têm significado próprio; receita, despesa e estado têm as suas cores.
- Violeta continua só em ação, lugar atual e foco.

## Ver em vez de ler

A resposta principal de cada tela se entende em cerca de três segundos, sem ler uma frase.

- **Forma antes de texto.** `ShareBar` com `Breakdown` mostra um todo e suas partes; `TrailChart` mostra o caminho de um saldo; `BudgetBar` e `LimitBar` mostram gasto, previsto (vazado) e o que sobra. O valor fica sempre escrito ao lado: a barra é decorativa para leitores de tela e a cor nunca é o único sinal. Toda parte desenhada tem marca, nome e valor em `Breakdown`: em Contas, a barra separa dinheiro e investimento, e a parte de cada conta no total fica no cartão dela.
- **Proporções nascem no domínio** (`transactions/domain/shares.ts`) e nos modelos de leitura. São escala de desenho, nunca viram valor. Parte negativa ou ausente não tem tamanho.
- **Modo privado** esvazia barras e gráficos: proporção também revela valor.
- **Zero não ocupa linha** em lista de partes, e regra comum aparece uma vez. Explicação de conceito vai para `HelpPopover`; erro, confirmação e aviso de cobertura continuam visíveis.
- **Uma linha por elemento.** Em 320 e 390, dentro de cartões e linhas de lista, título, rótulo, metadado, selo e valor ocupam uma linha cada. Encurte ou tire o texto antes de recorrer às reticências: só nome dado pela pessoa trunca, com o nome completo em `title` e para leitores de tela, e valor nunca trunca nem quebra. Datas usam `useDayMonth` ou `useRecordDay`, que só mostra o ano quando não é o atual.
- Em inglês, a fatura do cartão é sempre “statement”.

## Tokens

[`src/design/tokens.ts`](../src/design/tokens.ts) é a única fonte de cores, raios, espaços, tipografia e alvos de toque. É TypeScript sem dependência de CSS, para o app React Native ler o mesmo arquivo. `npm run tokens` gera `src/app/tokens.css`, que não se edita à mão. `tests/unit/design-tokens.test.ts` falha se o CSS estiver desatualizado, se um par de texto ficar abaixo de 4,5:1 ou se um contorno de controle ficar abaixo de 3:1. Componentes não trazem cor hexadecimal própria.

### Contraste nas preferências

A pessoa escolhe **Automático**, **Padrão** ou **Maior** no menu “Tema e contraste” do topo, que também existe sem login, ou nas preferências de exibição. Automático segue `prefers-contrast: more`; uma escolha explícita prevalece sobre o sistema.

- `src/lib/contrast.ts` guarda a escolha em `localStorage`, como o tema, e põe `data-contrast="more"` em `<html>`. O mesmo código vai na página como script e roda antes da primeira pintura, para não piscar.
- `moreContrast` em `tokens.ts` tem as quatro paletas (página e noite, em claro e escuro). O teste exige 7:1 no texto, 3:1 no contorno do cartão, nos fios e em cada parte de uma barra, e 1,6:1 entre partes vizinhas.
- `track` é o fundo de uma barra. No Maior ele tem a cor do cartão e ganha contorno, para a menor fatia continuar visível. Toda fatia maior que zero tem pelo menos 4px.
- O foco passa de 2 para 4px. Componente novo não precisa de código para o Maior se usar os tokens.
- Com cores forçadas pelo sistema (`forced-colors`), cartões e botões recebem a borda do sistema, o item atual ganha contorno, e as barras e a logo mantêm as próprias cores.

Gráficos usam `chart-income` (azul) e `chart-expense` (terracota), par validado para daltonismo nos dois temas; medidas neutras usam `data`. Cor de gráfico não repete a cor de estado. Mês em eixo usa `chartMonth` (“dez/26”), que o gráfico não quebra em duas linhas, e os eixos vêm de `src/components/ui/chart-axis.ts` (`bandAxis` sob barras, `lineAxis` sob linhas, `valueAxis`, `chartMargin`). `lineAxis` guarda dentro do desenho meio rótulo em cada ponta: o primeiro não encosta no valor do outro eixo e o último aparece inteiro em qualquer largura. Quando não cabem todos, os rótulos pulam sempre o mesmo número de pontos, contando a partir do último. Só as marcas surgem, por opacidade; o eixo está completo desde o primeiro quadro. Gráficos lado a lado usam a mesma altura. Os valores exatos ficam numa tabela só para leitor de tela (`chartValues`), sem botão na tela; quem chega a ela pelo teclado a vê. Clicar num mês ou numa categoria do gráfico filtra os registros (`pickedPoint`): a faixa inteira do ponto responde, não só a barra. O gráfico de despesas permite ocultar “Sem categoria”, e a escolha vale até sair da página (provisório).

## Ícones

As áreas e os conceitos financeiros usam a família própria de `src/components/icons`: grade de 24, traço 1,75, pontas redondas e uma única parte cheia por desenho. Os desenhos ficam como dados em `shapes.ts`, reaproveitáveis com `react-native-svg`. `lucide-react` fica para sinais de utilidade (setas, fechar, buscar, editar). `IconComponent` aceita os dois. Um ícone que só repete o rótulo não entra; por isso `MetricCard` não tem ícone.

Cada categoria inicial e cada tipo de conta tem desenho próprio. Categoria nova recebe o ícone sugerido pelo nome (`suggestedLabelIcon`), no formulário até a pessoa escolher e na API quando nenhum é enviado; entre os que servem, vem primeiro o que ainda não está em uso, e o formulário avisa quando o ícone se repete. O ícone de categoria sai de `label-icon.tsx`; o de conta, de `accountIcon` em `src/modules/accounts/components/account-type-icon.ts`, usado quando não há logo de instituição. “Sem categoria” tem o seu e não divide desenho com nenhuma categoria.

Além dos desenhos próprios, categorias e tags escolhem entre desenhos do Tabler Icons (MIT), guardados como dados em `src/components/icons/catalog-shapes.ts`, sem dependência de pacote. O catálogo, com grupos e termos de busca, fica em `src/modules/transactions/domain/label-icon-catalog.ts`; o nome de cada ícone é `icon_<id>` em `LedgerFlow`. Para incluir um, acrescente o traço, a linha no grupo e o nome nos dois idiomas; os testes acusam o que faltar. Ficam de fora os que repetem um desenho próprio e os técnicos demais para nomear uma categoria. O id é gravado na categoria: não o renomeie nem o reaproveite. Áreas e conceitos do produto continuam só com a família própria.

## Telas públicas

A landing, o cadastro e o login usam os mesmos tokens e a mesma letra do aplicativo. A landing mostra telas reais (D-68) ao longo da trilha (D-82): a abertura fica sobre `band`, um azul mais claro que o `night`, para a tela se destacar; o fechamento, a barra e o painel lateral do acesso ficam em `night`. O login traz a soma do aplicativo em corpo maior (`Sum` com `size="display"`, sem cartão em volta). A logo na faixa é a variação para noite (`BrandLogo night`) e não muda de lugar entre as três telas. Regras de conteúdo, estados e capturas em [landing, cadastro e login](landing-publica.md).

## Visão geral

Abre com o que está livre para gastar e a trilha que leva até o próximo recebimento. Depois vêm o que vence, o mês, limites, metas e patrimônio, cada um com um link para a própria área.

- Comparação é seta e valor. Com o mês em andamento a seta não tem cor nem percentual, porque a diferença reflete contas que ainda não venceram; a frase completa fica para leitores de tela.
- Fatura vencida e “Vence hoje” têm selo; as outras mostram só o vencimento.
- O detalhe do cartão abre na fatura atual com as compras à vista (D-78). As que pedem pagamento também ficam à vista; as pagas, atrás de “faturas anteriores”, e as futuras, em outra linha. Um link para uma fatura (`?invoice=`) abre a linha onde ela está.
- O detalhe do cartão tem uma busca por nome, estabelecimento, categoria ou valor (`searchCard`). O resultado toma o lugar das listas, com a soma e a escolha entre “Nesta fatura” e “Todas”, que já dizem quantos há em cada uma; sem nada nesta, abre em todas. Em “Todas”, a compra parcelada aparece uma vez, com o valor inteiro. A busca fica no endereço, para o Voltar encontrá-la.
- Uma conta vazia mostra o primeiro passo, não uma página de zeros.

### No celular (D-90)

Abaixo de 640 px, o Início mostra os mesmos assuntos em cartões mais curtos, cerca de 2,4 alturas de tela com dados comuns. O que só muda de tamanho usa `max-sm:`; o que muda de conteúdo ou de ordem usa `usePhone` (`src/lib/use-phone.ts`), para o código, a leitura e o foco seguirem a ordem da tela.

- Ordem: livre para gastar, itens para conferir, “O que vem agora”, “Onde gastou”, limites, metas e patrimônio, mês, mês a mês.
- Abrem no lugar, com um toque: a conta do valor livre; os itens de “O que vem agora” além do terceiro, com nomes de conta e cartão; a comparação e a parte do cartão no mês; a escala do mês a mês. O botão fica no título e não perde o foco.
- Na lista curta, a fatura leva o nome do cartão, em até duas linhas; atraso e “Vence hoje” seguem com selo.
- “Onde gastou” é igual ao do computador, com as seis linhas, a troca para favorecido e a legenda. Encurtar nunca tira a legenda de uma barra.
- Metas e Patrimônio dividem uma linha (`GoalsAndWorth`): o total guardado e a direção do patrimônio (`Sparkline`). O cartão inteiro abre a área; quando o valor não cabe, um vai para baixo do outro.
- Em “itens para conferir”, a segunda linha só aparece quando diz algo específico, como a diferença de um saldo.

## Cantos (D-63)

A escala fica em `radii`, nos tokens. O canto de dentro é sempre menor que o de fora, e a pílula é só para o que se aperta ou se escolhe.

| Classe            | px     | Onde                                                                          |
| ----------------- | ------ | ----------------------------------------------------------------------------- |
| `rounded-control` | pílula | Botão, link com cara de botão, alternador, filtro, item do menu lateral, seta |
| `rounded-2xl`     | 20     | Diálogo                                                                       |
| `rounded-xl`      | 14     | Cartão, bloco principal, aviso flutuante, ajuda                               |
| `rounded-lg`      | 10     | Campo, `Select`, menu suspenso, aviso, caixinha de ícone, linha clicável      |
| `rounded-md`      | 6      | Item de menu, dia do calendário                                               |
| `rounded-sm`      | 4      | Selo, barra de gráfico                                                        |

Botão só com ícone vira círculo. Campo não vira pílula: nele se escreve, e o canto o separa do botão ao lado. Não escreva raio à mão.

## Planejamento

As páginas têm um título só e a faixa abaixo dele (`PlanningArea`): Agenda, Limites, Metas e Projeção. `/app/planning` leva à Agenda. No computador, mês, visão e botão ficam na linha da faixa; abaixo de `lg`, em uma linha própria.

- **Agenda:** em seções, primeiro até a véspera do próximo recebimento e depois por mês (`agendaSections`), com o que entra e sai em cada uma. As duas primeiras ficam abertas; cada uma das seguintes é uma linha que abre (`AgendaFold`). Na lista, o dia do fechamento entra na linha da própria fatura (`joinClosings`); sem a fatura na lista, ele mantém a linha própria. A linha diz por que a data mudou (“Dia 10 é domingo”). O calendário mostra cinco semanas, com o fechamento no dia dele. As séries mensais ficam em “Todo mês”, com a soma das despesas fixas, recolhido no celular. O que parece se repetir se resolve na Revisão.
- **Limites:** o que ainda cabe no mês, com a marca de hoje na barra; cada categoria é uma linha com “Acima” ou “Perto”, que abre os detalhes. O gasto em categoria sem limite aparece somado no fim (`withoutLimit`).
- **Envelopes:** o dinheiro sem destino hoje, seja qual for o mês na tela, com a conta que chega nele (`unassignedMoney`): contas do dia a dia, menos metas, faturas e envelopes. Sem saldo conhecido, `R$ 0,00` neutro e o caminho para informar o saldo. Sem nenhum envelope, sugere começar por um dos limites (`envelopeIdeas`).
- **Metas:** do prazo mais perto ao mais longe, com o que é preciso guardar por mês na mesma linha do guardado. Ao lado, onde o dinheiro está e quanto de cada conta ainda não tem meta. Tocar no nome abre detalhes e edição.
- **Projeção:** no topo, os próximos 60 dias das contas do dia a dia (`trailAhead`), que não mudam com o período escolhido; abaixo, o valor na data e a conta que chega nele (`projectionLines`), que fecha sempre: cada movimento, ou cada série, ou só os tipos em período longo. Sem saldo conhecido nas contas do dia a dia, o gráfico não aparece e o valor é o bloco azul-noite.

## Valores, vazios e avisos (D-37)

Ausência de cálculo permanece `null` no domínio e não entra nos totais. Na interface, um valor não calculado aparece como zero neutro acompanhado do próximo passo; não use esse zero como destaque nem para afirmar que a pessoa tem saldo disponível. A mesma regra vale para percentuais.

- Lista vazia: `EmptyState` explica o que aparecerá e oferece a ação pertinente.
- Gráfico vazio: mantém a moldura e eixos sem inventar pontos, meses ou categorias.
- Campo opcional vazio: omite a linha.
- Carga: usa o skeleton com a grade e a ordem da página carregada, um só por tela (`loading.tsx` e a primeira leitura no navegador usam o mesmo componente).
- Falta de cobertura, erro de operação e consequência de confirmação permanecem explícitos.
- “Serviço indisponível” é aviso de ações que dependem de conector; não substitui o estado neutro dos valores.

Modo privado mascara texto sensível, valores derivados, gráficos e conteúdo acessível em todas as larguras.

## Componentes e composição

Use os componentes existentes em `src/components/ui` e `src/components/financial`: `PageHeader`, `Panel`, `Section`, `StatGrid`, `Notice`, `EmptyState`, `IconTile`, `Meter`, `Masked`, `AreaNav`, `SegmentedNav`, `FilterNav`, `MonthSwitcher`, `PeriodBar`, `TableFrame`, `MetricCard`, `Sum`, `Anchor`, `Breakdown`, `ShareBar`, `TrailChart`, `Timeline`, `GoalTrail` e `InstitutionMark`. Formulários usam os estilos compartilhados de campos e os componentes Select existentes.

`CollectionCard` é o padrão para coleções; evite criar outra variação de card. O card e as linhas de movimentação são links completos. No card, valor e barra começam na coluna do nome; a seta fica junto do nome a partir de `md` e no fim da linha no celular. Edição fica na página de detalhe. Na linha de lançamento do celular, conta e categoria aparecem inteiras: o que não cabe ao lado da data ocupa mais uma linha. Uma ação compacta de próximo passo só aparece quando necessária.

Mantenha próximos a identidade, o nome, o estado e o dado principal. No desktop, prefira grade de duas colunas a linhas estreitas de largura total. O detalhe do item também mostra o que está ligado a ele: o do lançamento lista os últimos do mesmo favorecido ou, sem nenhum, os da mesma categoria no mês e, por fim, os da mesma conta mais próximos na data (`related` em `read-models/entry-detail.ts`). Não mostre painéis ou contagens de histórico de revisões.

Cartões de alturas diferentes que se leem em sequência, como as tabelas do relatório, usam `Columns`: duas colunas independentes a partir de `lg`, cada cartão sob a mais curta até ali (`sizes`), sem linha comum a esperar. Um cartão nunca começa acima do anterior no código, então leitura, foco e celular têm a mesma ordem. Pares comparados lado a lado, como os do Início, continuam em grade com a mesma altura. Cartão sozinho ocupa a largura toda.

A lista de sugestões (`useFloatingPlacement` com `list`) para antes da borda do diálogo ou passa dela com folga, e, quando rola, termina no meio de uma opção e com sombra (`more-below`).

## Cadastros por fluxo (D-66)

Um cadastro pergunta uma coisa por vez, e um registro existente muda um dado por vez. Formulário com muitos campos num diálogo é o que este padrão substitui. Continuam em formulário comum os que são curtos ou de conferir e confirmar (aporte, envelope, categoria, quitação, ocorrência). O lançamento, a ação mais frequente, tem [desenho próprio](#lançamento), em uma tela só.

Contas, cartões e planejamento usam **uma tela só** (D-80): `OneScreenForm` (`src/components/forms`), com o valor grande, até quatro opções em pílulas (`PillLine`) e o resto em linhas que abrem menu, dia ou texto (`answer-lines.tsx`). No computador os campos ficam em dois por linha. Só a escolha que muda o formulário inteiro, como o banco ou o objetivo da meta, vem numa etapa antes.

| Cadastro | Ao criar | Ao editar |
| --- | --- | --- |
| Conta | O banco (D-67), e depois tipo, nome e saldo em uma tela | A mesma tela. A moeda é só leitura |
| Cartão | O banco, e depois dias da fatura, limite, conta que paga e a figura | A mesma tela. Os dois dias mudam juntos e pedem a partir de qual fatura |
| Recorrência | Uma frase que se completa: a parte tocada se responde logo abaixo, e “Continuar” abre a próxima lacuna. Completa, diz quando a primeira aparece e por quê | A mesma frase. **Alterar a série futura** pede também a partir de quando |
| Meta, provisão e reserva | O objetivo, e depois tudo em uma tela, com quanto guardar por mês. Na reserva, um mês da pessoa sai das categorias, pela média, ou de um valor digitado | A mesma tela |
| Limite | Categoria em pílulas, o valor e o que a pessoa costuma gastar, com um toque para usar | A mesma tela |
| Bem ou dívida | Fluxo genérico: cada resposta vira linha e decide a próxima pergunta | Linhas. O valor muda junto da data, que começa em hoje |
| Ativo, operação, posição, provento, evento, cotação | Genérico. Código escolhido na busca responde nome, tipo e bolsa | Linhas, onde há edição |
| Parcelar fatura ou rotativo | Genérico, com total e encargos na conferência | Não há |
| Acerto | Genérico: despesa dividida ou valor entre duas pessoas; trocar o tipo não perde o que foi digitado | Não há |
| Conciliação, câmbio, regra | Genérico, em uma ou duas perguntas | Linhas, só na regra |

Peças, em `src/components/forms`:

- `useStepFlow` conduz as etapas e `StepFrame` mostra a da vez. A ordem, o que uma resposta desfaz e o caminho de volta são dados puros em `src/modules/flows/domain/step-flow.ts`; as respostas de cada cadastro e o que vai para o servidor ficam em `read-models` do módulo.
- `ChoiceGrid` e `DayGrid` respondem em um toque. As setas andam pelas opções e Tab passa por elas em uma parada só.
- `InstitutionQuestion` (`src/components/financial`) pergunta o banco: poucas sugestões, a busca sempre à vista e a lista completa só para quem pede. As [sugestões](identidade-instituicoes.md#sugestões-do-cadastro-d-67) vêm de `src/modules/institutions/suggestions.ts`.
- `QuestionForm` é o fluxo genérico: recebe as etapas, como cada uma é perguntada e as linhas que ficam em **Ajustar**, recolhidas, porque já têm um valor usual.
  - `known` marca o que já começa com a resposta usual e só é perguntado se a pessoa tocar nele; `answered` abre na conferência; `lead` troca a lista de respostas por outra leitura, como a frase da recorrência.
  - O que o contrato recusa ao salvar reabre a pergunta daquele dado, com a mensagem nela.
- `RecordForm` junta os dois: `QuestionForm` sem registro, linhas que salvam sozinhas com registro.
- `DataLines` mostra os dados como linhas editáveis. O que falta vira um botão no fim (“+ Bandeira”), nunca uma linha vazia. Linha de uma escolha só é um `Select`: o toque abre o menu e o que se escolhe já vale, ao criar e ao editar. As outras viram campo no lugar, sem botões próprios ao criar: o valor vale ao sair do campo. `end` põe o botão que salva o conjunto na mesma linha dos outros. Na edição, cada linha salva sozinha e confirma ali mesmo (`LineSaved`), porque o `Toaster` fica atrás do diálogo.
- `CardFigure` é a figura do cartão, no layout do Vintilha e nunca imitando o cartão do banco (D-38). Usa `night` dentro do diálogo: é a única exceção à regra de um bloco por página, e a página atrás está coberta.

Regras:

- **Validação:** quem recusa é o contrato que o servidor aplica (`contractProblems`), e a mensagem aparece ao lado do dado. Não copie a regra para a tela.
- **Rascunho:** fechar no meio não perde nada. O que foi preenchido fica só na memória da aba, preso ao `EntityStore` de quem está na sessão (D-36), e volta com “Seus dados continuam aqui” e **Recomeçar**. Salvar apaga o rascunho. A chave da criação acompanha o rascunho.
- **Reenvio:** criar usa `create` de `useMutation`, que manda o mesmo id em `X-Entity-Ids` a cada tentativa. Se só a resposta se perdeu, o servidor recusa o segundo pedido e a tela segue para o item que já existe.
- **Frase:** a da recorrência é uma mensagem inteira por idioma, com lacunas; nunca é montada de pedaços traduzidos.
- **Média de gasto:** `recentSpending` (`planning/domain/budget.ts`) usa os três últimos meses completos e a mesma conta dos limites. Os dados já estão no `EntityStore`; não há rota para isso.
- **Altura:** o diálogo tem a altura do conteúdo, em qualquer largura; `expectNoLeftover` mede a sobra nos E2E. Onde ele flutua, o topo não muda de lugar entre as etapas. No celular, buscar não encolhe o painel.
- **Explicação de campo** fica no “?” ao lado do rótulo; sob o campo só entram erro e leitura curta do que foi digitado.
- **Linha aberta:** nunca se perde em silêncio. Ela sobrevive ao fechar o diálogo e entra junto quando o conjunto é salvo; se tiver erro, nada é enviado e o foco vai para ela. Onde cada linha salva sozinha (`saves`), a que se digita tem “Salvar” e “Cancelar”, e abrir outra pede antes salvar ou cancelar: nada é gravado sem a pessoa mandar.
- **Voltar do aparelho:** cada etapa tem uma entrada no histórico, no mesmo endereço (`src/lib/back-steps.ts`). Voltar desfaz uma etapa e, na primeira, fecha o diálogo. Fechar ou salvar retira as entradas; para ir a outra página de dentro de um fluxo, use `leave` do `useFormDialog`, não `router.push`.
- **Nome sugerido** vale enquanto a pessoa não escreve outro e acompanha o que o originou.
- Valor grande usa `BigMoney`, que diminui a letra para nenhum dígito sair da vista.

### Lançamento

Adicionar e editar usam `MovementForm` (`src/modules/transactions/components`), para despesa, receita, transferência, ajuste, reembolso e tudo de cartão. `EntryForm` e `ChargeForm` só dizem de onde ele foi aberto. As respostas, o que elas seguem e o que vai para o servidor são funções puras em `read-models/movement-answers.ts`.

- **À vista:** o que aconteceu (Gastei, Recebi, Transferi, Outro), valor, descrição, de onde saiu, categoria e data. O foco começa no valor; Enter vai para a descrição, e dela salva.
- **De onde saiu:** contas e cartões na mesma lista, porque para a pessoa é a mesma pergunta. Escolher um cartão registra uma compra pelo contrato de compras e mostra a fatura; só então aparece **Parcelar**, com o valor exato de cada parcela. Editar não troca conta por cartão.
- **O que já vem respondido:** o lugar mais usado nos dez últimos registros digitados daquele tipo, a data de hoje e a categoria da regra ou, sem regra, da última vez. Escolher um nome ao descrever responde também o favorecido, que só aparece se for diferente da descrição. Nada disso troca o que a pessoa escolheu, nem muda um registro existente.
- **Transferência:** chega no mesmo dia, e sem descrição leva o nome do destino. Escolher a mesma conta nas duas pontas inverte as pontas.
- **Mais:** divisão, favorecido, tags, notas, pendente, “chegou em outro dia” e, em compra parcelada, só uma parcela. Cada um aparece no lugar, com o foco nele.
- **Salvar** fica na linha de **Parcelar** e **Mais**.
- O rascunho e o reenvio seguem as regras acima; editar não guarda rascunho.

## Ajuda e navegação

### Ajuda contextual (D-42)

Explicações de conceitos, campos e componentes abrem por `HelpPopover`, junto ao rótulo ou título. A pop-up se sobrepõe sem deslocar o conteúdo; fecha por Escape, acionador ou clique fora e devolve o foco. Erros, confirmações e avisos operacionais continuam visíveis sem abrir ajuda.

### Navegação móvel (D-43)

Abaixo de `lg`, uma barra inferior mostra as áreas de uso frequente com rótulo visível: Início, Lançamentos, Cartões, Planejamento e **Mais**. Navegação escondida é menos encontrada e usada, por isso o caminho principal não depende de menu. “Mais” abre o drawer, fechado por padrão, com os mesmos módulos e títulos da sidebar; fechar devolve o foco ao botão.

Uma área entra na barra ao declarar `tab` em `NavigationItem`; o rótulo inteiro deve caber em 360px. A barra respeita a área segura do aparelho e define `--bottom-bar`, que conteúdo fixo ou de altura cheia desconta. Sem nenhuma área com `tab`, o botão do drawer volta ao topo. Tablets com espaço suficiente podem usar a sidebar desktop.

### Deslizar entre áreas (D-62)

A faixa de áreas fica sob o título, sobre o fundo claro, em qualquer largura. Cada aba tem a largura do nome, uma só marca corre sob a página atual e o que não cabe rola. `short`, em `AreaItem`, dá um nome menor para o celular.

No mesmo layout, deslizar a página para o lado abre a área vizinha. A regra (eixo, vizinha, resistência nas pontas, distância ou velocidade para trocar) é pura e fica em `src/lib/area-swipe.ts`, para o app React Native usar. `AreaSwipe` só ouve o dedo, já vem dentro de `AreaNav` e `AreaTabs` e termina na mesma navegação do toque na faixa: endereço, voltar, título e `loading.tsx` não mudam.

- Enquanto o dedo anda, a vizinha aparece com o esqueleto dela, entregue por `AreaPreviews` no `layout.tsx` da área. Página nova em uma área entra nesse mapa.
- Não troca sobre gráfico (`data-chart-graphic`), campo, conteúdo que rola para o lado, faixa, borda da tela, texto selecionado, zoom, menu ou diálogo aberto, nem com formulário alterado e não salvo. `data-no-swipe` exclui um caso novo.
- Com menos movimento pedido no sistema, a troca acontece ao soltar, sem animação.
- Alternadores dentro da página (`SegmentedNav`) não ganham o gesto.

### Controles da página: área, visão, período e filtro

Cada controle pertence ao bloco que ele muda. Há um componente e um lugar por nível, iguais em todas as telas:

| Nível   | O que é                                                                                  | Componente                                                                | Lugar                                                                                           |
| ------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Área    | Páginas de uma área (Planejamento, Relatórios, Configurações, Notificações, Organização) | `AreaNav`; `AreaTabs` quando as partes não têm endereço. No celular, [desliza](#deslizar-entre-áreas-d-62) | Sob o título da área (`AreaHead`), igual em todas as páginas dela ([movimento](#movimento-d-65)) |
| Período | O mês a que os números respondem                                                         | `MonthSwitcher`                                                           | Cabeçalho do bloco que ele filtra: `period` do `Anchor`, ou `PeriodBar` em um card              |
| Visão   | Outra forma ou parte da mesma lista                                                      | `SegmentedNav`                                                            | Na linha do título da lista (`actions` de `Section`); `iconsOnly` dentro de `PeriodBar`         |
| Filtro  | O que estreita o bloco                                                                   | `MultiSelect` com `compact` e `onCommit`; `FilterNav` para o tipo de item (Revisão); formulário longo fica recolhido | À direita do período, abaixo do título ou recolhido no cabeçalho do conteúdo                                     |

- **No máximo um andar de controles** entre o título e o primeiro conteúdo em 390 px. Em Limites são dois: o mês e a escolha entre Limites e Envelopes não cabem na mesma linha.
- Nenhum nível quebra linha. O que não cabe rola, com o próximo item cortado na borda e o atual trazido à vista (`ScrollFade`). Rótulos de área têm uma palavra quando possível.
- Visão usada raramente, como arquivados, fica no menu “⋯” do título e abre com título próprio e volta.
- Trocar mês, visão ou aba preserva os outros filtros. Filtro fora de formulário aplica ao fechar, sem botão “Aplicar”.
- `data-control` marca o nível; `tests/e2e/page-controls.test.ts` mede linhas e andares em 320 e 390 px. Página nova com controles entra na lista desse teste.

### Confirmação e ação principal

- Confirmação de algo que já aconteceu usa `notify()` (`src/lib/notify.ts`) e aparece no `Toaster` do shell, sobre a página: nada muda de lugar. `FormDialog` já faz isso em `complete(mensagem)`. Erro continua junto do que o causou, nunca no `Toaster`; a única exceção é o Desfazer que falha.
- O aviso não cobre a coluna de valores nem a barra inferior: fica no início da linha em qualquer largura e, abaixo de `lg`, acima da barra. `notify(mensagem, { label, run })` acrescenta Desfazer, só quando existe um comando que desfaz. Apagar lançamento usa `useEntryRemoval`, que pede ao servidor a [restauração](modulos-persistentes.md#desfazer-a-remoção-de-um-lançamento).
- Uma ação principal por página, no cabeçalho. No cartão com fatura a pagar, a principal é o pagamento da primeira fatura, e as outras viram secundárias. Na conta sem saldo, é “Informar saldo inicial”; com saldo, “Novo lançamento”; “Conciliar conta” só aparece com lançamentos; na conta arquivada resta “Restaurar conta”. Nenhuma ação aparece duas vezes na página.
- No celular a ação principal do detalhe tem rótulo curto (`triggerShort` de `FormDialog`), nunca só o ícone. Estado também tem texto: fatura paga mostra “Paga” ao lado do visto. Em painéis, o botão secundário é `soft`; no cabeçalho, `outline`.
- Abaixo de `sm`, duas ou mais ações em fila dividem a linha toda (D-75): `action-row`, em `globals.css`, já presente em `PageHeader`, `Section`, `Panel` e nos rodapés de formulário. Ao lado de um título que cabe na mesma linha, os botões mantêm o tamanho. Uma ação sozinha também. `npm run capture:screens` lista em `medidas.jsonl` as filas que ainda deixam sobra.
- Botão principal desativado fica cinza e legível, em vez de violeta apagado. O que está gravando (`aria-busy`) mantém a cor.
- Tabela com três ou mais colunas vira rótulo e valor no celular (`data-table-stack`, com `data-label` em cada célula): valor cortado num relatório pode ser lido errado. Totais, categorias e estabelecimentos do relatório dispensam o rótulo: nome, valor e uma barra na largura da linha, com os períodos uma vez só no cabeçalho.
- Na página do ativo, operação, cotação e provento abrem o detalhe ao tocar na linha; a edição fica lá. Tipos de registro ainda vazios dividem um cartão.
- Tela de “não encontrado” traz um botão para onde continuar, além do voltar.
- Lista longa abre em etapas com `useGradualList`; contagem, totais e seleção usam o resultado inteiro.

## Carga, diálogos e movimento (D-46)

Toda rota sob `/app` possui `loading.tsx` próprio com `page-skeleton`. Uma rota nova precisa do seu skeleton.

Diálogos, drawers e pop-ups usam `DialogSurface`, `HelpPopover` ou `useExitAnimation` conforme o componente. Modais usam `.modal-backdrop`. Foco programático mantém o anúncio acessível sem parecer seleção por teclado.

### Movimento (D-65)

O movimento responde a uma ação e mostra de onde algo veio, para onde foi ou o que mudou. Tem de ser notado, sem quique e sem enfeite que se repete. Mudança de estado seca é defeito.

Durações, curvas e distâncias ficam em `motion`, em `src/design/tokens.ts`, com nomes por função (`press`, `feedback`, `exit`, `move`, `enter`, `draw`, `settle`), e servem ao React Native. A web lê `--motion-*` e `ease-*`; não escreva milissegundos na folha nem no componente.

| O que acontece | O que usar |
| --- | --- |
| A seleção passa de uma opção a outra | `SelectionSlide` (`src/lib/slide-selection.ts`), já dentro de `SegmentedNav`, `SegmentedControl`, `AreaNav`, `AreaTabs`, menu lateral e barra inferior |
| Um conteúdo toma o lugar de outro (mês, aba, visão) | `SwitchMotion` dentro do que muda, ou `moment` no `Anchor`: entra do lado da nova opção |
| Um item entra, sai ou volta à lista | `MotionList` no lugar de `<ul>`/`<ol>` |
| Algo se abre e se fecha | classe `motion-*` com `data-state="closing"` e `useExitAnimation`; sem estado de saída próprio, `LeaveBehind` dentro do painel |
| Um elemento presente muda de valor | `useChangeMotion`; não roda quando ele aparece |
| `<details>` | nada: a folha já desenrola e recolhe todos |
| Olho de ocultar e mostrar | `EyeIcon` |

- O estado final já está na página quando o movimento começa. Nada espera por ele: nem clique, nem foco, nem leitor de tela. A cópia que só existe para sair é `inert`, `aria-hidden` e sem `id`.
- **Valor em dinheiro nunca conta nem mostra número intermediário.** O conteúdo novo entra inteiro.
- **Ocultar valores é imediato**: só o traço do olho se desenha. `markReveal` também retira as cópias que ainda saíam com valor e interrompe a troca de tema, que é uma imagem da página. Só a volta dos valores tem movimento. Cópia nova que possa conter valor leva `data-ghost`.
- Movimento feito em JavaScript passa por `play` (`src/lib/motion.ts`), que não faz nada com movimento reduzido. Na folha, a regra global de `prefers-reduced-motion` não alcança `::details-content` nem `::view-transition`: esses pedem a própria condição.
- Prefira opacidade e transformação. Exceções, porque o tamanho é o que muda: largura da seleção e das barras, altura do `<details>`.
- A faixa de área fica no `layout.tsx` da área, fora das páginas, para permanecer na tela e deslizar. O esqueleto da página não a repete. `Organização` é a exceção: suas partes não têm endereço.
- Troca vinda do dedo (D-62) não anima outra vez (`alreadyMoved`).
- Nos gráficos só as marcas aparecem gradualmente; os eixos estão inteiros desde o primeiro quadro.
- Teste do que depende do navegador: `tests/e2e/motion.test.ts`, com `reducedMotion: "no-preference"`. Os outros E2E usam movimento reduzido.

## Responsividade e acessibilidade

Todos os fluxos funcionam com teclado e toque, leitores de tela, temas claro/escuro e pt-BR/en. Use alvos de toque confortáveis, foco visível, nomes acessíveis e mensagens associadas aos campos. Preserve contexto de filtros ao navegar e voltar.

Antes de concluir uma mudança visual, inspecione telas em celular, tablet e desktop com nomes longos, valores extremos e campos opcionais presentes e ausentes. Lint e testes não substituem essa revisão visual; siga as instruções de interface em [AGENTS.md](../AGENTS.md).
