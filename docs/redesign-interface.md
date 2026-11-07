# Design da interface

Regras atuais para as telas do Vintilha. A implementação deve reutilizar componentes e tokens existentes; esta página descreve o comportamento visual, não o estado dos módulos.

## Valores, vazios e avisos (D-37)

Ausência de cálculo permanece `null` no domínio e não entra nos totais. Na interface, um valor não calculado aparece como zero neutro acompanhado do próximo passo; não use esse zero como destaque nem para afirmar que a pessoa tem saldo disponível. A mesma regra vale para percentuais.

- Lista vazia: `EmptyState` explica o que aparecerá e oferece a ação pertinente.
- Gráfico vazio: mantém a moldura e eixos sem inventar pontos, meses ou categorias.
- Campo opcional vazio: omite a linha.
- Carga: usa o skeleton com a estrutura da página.
- Falta de cobertura, erro de operação e consequência de confirmação permanecem explícitos.
- “Serviço indisponível” é aviso de ações que dependem de conector; não substitui o estado neutro dos valores.

Modo privado mascara texto sensível, valores derivados, gráficos e conteúdo acessível em todas as larguras.

## Componentes e composição

Use os componentes existentes em `src/components/ui` e `src/components/financial`: `PageHeader`, `Panel`, `Section`, `StatGrid`, `Notice`, `EmptyState`, `IconTile`, `Meter`, `Masked`, `SegmentedNav`, `TableFrame`, `MetricCard` e `InstitutionMark`. Formulários usam os estilos compartilhados de campos e os componentes Select existentes.

`CollectionCard` é o padrão para coleções; evite criar outra variação de card. O card e as linhas de movimentação são links completos, com hover e foco visíveis no contorno. Edição fica na página de detalhe. Uma ação compacta de próximo passo só aparece quando necessária.

Mantenha próximos a identidade, o nome, o estado e o dado principal. No desktop, prefira grade de duas colunas a linhas estreitas de largura total. O detalhe do item também mostra o que está ligado a ele. Não mostre painéis ou contagens de histórico de revisões.

## Ajuda e navegação

### Ajuda contextual (D-42)

Explicações de conceitos, campos e componentes abrem por `HelpPopover`, junto ao rótulo ou título. A pop-up se sobrepõe sem deslocar o conteúdo; fecha por Escape, acionador ou clique fora e devolve o foco. Erros, confirmações e avisos operacionais continuam visíveis sem abrir ajuda.

### Navegação móvel (D-43)

Em telas estreitas, o menu lateral fica fechado por padrão e abre pelo botão no canto superior esquerdo. O drawer vem da esquerda e reaproveita os módulos e títulos da sidebar. A navegação selecionada acompanha a rota; fechar ou navegar devolve o foco adequadamente. Tablets com espaço suficiente podem usar a sidebar desktop.

## Carga, diálogos e movimento (D-46)

Toda rota sob `/app` possui `loading.tsx` próprio com `page-skeleton`. Uma rota nova precisa do seu skeleton.

Diálogos, drawers e pop-ups usam `DialogSurface`, `HelpPopover` ou `useExitAnimation` conforme o componente. Modais usam `.modal-backdrop`. Movimentos são breves, limitados a opacidade/transformação e respeitam `prefers-reduced-motion`; valores monetários não são animados. Foco programático mantém o anúncio acessível sem parecer seleção por teclado.

## Responsividade e acessibilidade

Todos os fluxos funcionam com teclado e toque, leitores de tela, temas claro/escuro e pt-BR/en. Use alvos de toque confortáveis, foco visível, nomes acessíveis e mensagens associadas aos campos. Preserve contexto de filtros ao navegar e voltar.

Antes de concluir uma mudança visual, inspecione telas em celular, tablet e desktop com nomes longos, valores extremos e campos opcionais presentes e ausentes. Lint e testes não substituem essa revisão visual; siga as instruções de interface em [AGENTS.md](../AGENTS.md).
