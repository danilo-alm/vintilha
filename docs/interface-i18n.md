# Interface, responsividade e internacionalização

Detalha RF-23 a RF-25. Interface web funcional e bela em **celular, tablet e desktop**. Stack aprovada: React/Next.js, Tailwind/shadcn/ui, TanStack, React Hook Form/Zod, Recharts e next-intl; ver [arquitetura](arquitetura-tecnica.md). A paleta B, violeta, foi escolhida pelo usuário (D-20); os demais aspectos da identidade visual e a composição final permanecem em refinamento.

## RF-23 — Organização da navegação

| Área | Conteúdo principal |
| --- | --- |
| Visão geral | Saldos, resultado, orçamento, agenda, insights e atualização. |
| Contas | Lista consolidada, instituição, detalhes e conciliação. |
| Transações | Busca, filtros, categorias, divisões e edição. |
| Cartões | Produtos, ciclos, faturas e parcelas futuras. |
| Planejamento | Orçamentos, metas, reserva, provisões e simulações. |
| Agenda | Recebimentos, contas, faturas e recorrências. |
| Investimentos | Carteira por ativo/conta, quantidades manuais, cotações, operações e proventos, com cobertura e atualização. |
| Patrimônio | Ativos, passivos e evolução. |
| Relatórios | Análises, fechamentos, versões e exportações. |
| Assistente | Perguntas, respostas com evidências e histórico autorizado. |
| Revisão | Pendências financeiras e sugestões que precisam de decisão. |
| Configurações | Conexões, instituições, categorias/regras, idioma, IA, privacidade, acesso e operação. |

O agrupamento final pode ser refinado no design. Recursos menos frequentes devem continuar acessíveis sem sobrecarregar a navegação principal. Acesso a notificações, revisão, busca e conta favorita deve ser fácil em qualquer tela.

A aba Investimentos é um requisito do usuário; sua posição na navegação pode ser refinada. Cadastro, revisão e consulta da carteira devem funcionar nas três classes de tela, em pt-BR/inglês, com teclado, toque e leitores de tela. As regras e estados específicos estão em [investimentos](investimentos.md).

## Direção visual

- Usar a paleta B, violeta, nos temas claro e escuro, conforme os tokens abaixo e a decisão D-20.
- Hierarquia clara entre saldo, indicador, contexto e ação. Tipografia legível, espaçamento consistente e alinhamento de valores monetários.
- Layout organizado com densidade adequada para uso diário. Cartões, tabelas e gráficos devem responder a uma pergunta concreta.
- Cores das instituições identificam origem; cores semânticas indicam pendência, confirmação e alerta. Um banco vermelho não significa conta em erro.
- Usar logos com proporção e área de respiro adequadas, em vez de transformar todos os cartões em reproduções de produtos bancários físicos.
- Gráficos devem ter eixos, unidades, legendas e detalhamento; priorizar leitura e comparabilidade sobre efeitos decorativos.
- Interações e animações discretas, com respeito à preferência de redução de movimento.
- Modo claro, escuro e preferência do sistema, com escolha persistida.
- Não sobrecarregar telas financeiras com parâmetros de API, identificadores técnicos ou opções de infraestrutura. Diagnóstico avançado fica no contexto operacional.

### Tokens de cor — paleta B aprovada

Escolha registrada em 31/10/2026. Especificação documental; nenhuma interface foi implementada. Os valores são cores opacas em sRGB.

| Token | Tema claro | Tema escuro | Aplicação |
| --- | --- | --- | --- |
| `color.background` | `#F8FAFC` | `#0F172A` | Fundo geral. |
| `color.surface` | `#FFFFFF` | `#1E293B` | Cartões, campos e diálogos. |
| `color.text.primary` | `#0F172A` | `#F8FAFC` | Conteúdo e valores. |
| `color.text.secondary` | `#475569` | `#CBD5E1` | Contexto e texto auxiliar. |
| `color.border.control` | `#64748B` | `#94A3B8` | Limites de campos e controles. |
| `color.action.primary` | `#6D28D9` | `#C4B5FD` | Ação primária. |
| `color.action.hover` | `#5B21B6` | `#DDD6FE` | Ação sob ponteiro. |
| `color.action.pressed` | `#4C1D95` | `#A78BFA` | Ação pressionada. |
| `color.action.on-primary` | `#FFFFFF` | `#0F172A` | Texto sobre os três preenchimentos de ação. |
| `color.focus.ring` | `#6D28D9` | `#C4B5FD` | Indicador de foco sobre fundo/superfície. |
| `color.semantic.success` | `#166534` | `#86EFAC` | Confirmação. |
| `color.semantic.warning` | `#92400E` | `#FCD34D` | Pendência ou atenção. |
| `color.semantic.danger` | `#B91C1C` | `#FCA5A5` | Erro ou ação destrutiva. |
| `color.semantic.info` | `#075985` | `#7DD3FC` | Informação. |
| `color.semantic.on-fill` | `#FFFFFF` | `#0F172A` | Texto sobre preenchimentos semânticos. |

Regras de uso:

- Textos primário/secundário, cores de ação e cores semânticas podem ser usados sobre `background` e `surface`. Sobre preenchimentos coloridos, usar o respectivo token `on-primary` ou `on-fill`.
- Não reduzir opacidade para criar textos auxiliares. Transparência, outros fundos e novos pares de cores exigem nova verificação de contraste.
- Estados combinam cor, texto e ícone. Despesas comuns usam texto neutro; vermelho indica erro ou ação destrutiva.
- Links recebem sublinhado. Estimativas e dados desatualizados recebem rótulos explícitos.
- Cores de instituições usam tokens próprios, como `institution.{id}.accent`, conforme o [catálogo](identidade-instituicoes.md). O violeta da aplicação não substitui as cores, o logo e o nome da instituição selecionada. Cartões também recebem apresentação temática do emissor/produto, sem depender de uma instituição padrão.

Contrastes mínimos calculados entre os pares indicados, considerando os dois temas:

| Pares | Menor contraste |
| --- | --- |
| Textos primário/secundário sobre fundo/superfície | 7,24:1 |
| `action.on-primary` sobre ação normal/hover/pressionada | 6,56:1 |
| Ação normal/hover/pressionada como texto sobre fundo/superfície | 5,38:1 |
| Cores semânticas como texto sobre fundo/superfície | 6,18:1 |
| `semantic.on-fill` sobre preenchimentos semânticos | 6,47:1 |

Cálculo pela luminância relativa sRGB e razão `(L maior + 0,05) / (L menor + 0,05)`. As combinações especificadas superam 4,5:1 para texto normal, conforme [WCAG 2.2, critério 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), consultado em 31/10/2026. Isso não representa validação de uma interface implementada nem certificação completa de acessibilidade.

## Comportamento responsivo

| Celular | Tablet | Desktop |
| --- | --- | --- |
| Navegação compacta e acesso às ações principais por toque. | Aproveitar largura adicional sem presumir mouse ou teclado. | Navegação persistente e uso eficiente da área para comparação. |
| Listas de transações legíveis, com detalhes sob demanda e filtros acessíveis. | Listas e painéis que se reorganizam conforme conteúdo. | Tabelas com colunas úteis, filtros e edição em lote. |
| Formulários em sequência clara, com teclado apropriado para números. | Formulários que aceitam toque e teclado igualmente. | Formulários com agrupamentos e atalhos quando úteis. |
| Relatórios e gráficos refluem, sem cortar legendas ou depender de hover. | Detalhamento acessível sem espaço apertado. | Comparações e painéis simultâneos quando melhorarem a leitura. |

- Consultar, criar conta/cartão, importar, revisar, conciliar, planejar e conversar com a IA devem ser viáveis nas três classes de tela.
- Não limitar o celular a visualização. Edição em lote pode usar seleção e ações contextuais próprias para toque.
- Sem rolagem horizontal da página em larguras comuns. Tabelas excepcionalmente largas podem ter região de rolagem identificada e alternativa legível.
- Evitar ações acessíveis apenas por passar o mouse. Modais e painéis devem caber com teclado virtual aberto.
- Preservar filtros e contexto ao navegar do indicador aos lançamentos e voltar.
- Usar conteúdo realista e valores longos para verificar que a interface continua utilizável.

## Estados de interface

- Carregando, vazio, primeira configuração, erro recuperável, parcial, desatualizado, sem permissão e indisponível.
- Tela vazia oferece ação específica, como conectar instituição ou importar extrato; não usa dados demonstrativos como se fossem reais.
- Falha de uma conexão não bloqueia a consulta às demais contas.
- Datas de atualização e limitações devem aparecer perto de números afetados.
- Operações em andamento fornecem retorno e evitam submissões duplicadas.
- Mensagens de erro explicam o que aconteceu e qual ação é possível, sem expor segredo ou detalhe técnico desnecessário.

## RF-24 — Acessibilidade e privacidade visual

- Projetar e validar com referência em WCAG 2.2 nível AA; a documentação não constitui certificação de conformidade.
- Navegação completa por teclado, foco visível e ordem lógica; foco tratado corretamente em diálogos.
- Controles com nomes acessíveis, campos com rótulos e erros associados, status anunciados de forma apropriada.
- Texto e controles com contraste suficiente em ambos os temas. Nunca depender somente da cor para banco, categoria ou estado.
- Na implementação da paleta B, verificar os pares de tokens nos estados normal, hover, pressionado e foco, em ambos os temas, preservando contraste mínimo de 4,5:1 para texto normal; validar separadamente identidade institucional e eventuais novas combinações.
- Alvos de toque confortáveis; textos ampliáveis; conteúdo legível com zoom e reflow.
- Gráficos com descrição e acesso alternativo aos dados relevantes; nenhuma informação exclusiva de hover.
- Logos decorativos não repetem desnecessariamente o nome ao leitor de tela; quando o logo for a única identificação, fornecer nome acessível.
- Modo de privacidade oculta saldos, valores de transações, indicadores, tooltips e trechos do assistente que revelem esses valores. Manter a preferência ao navegar.
- Exportações e compartilhamentos têm sua própria confirmação de conteúdo sensível; ocultar na tela não implica anonimizar um arquivo exportado.

## RF-25 — I18n e localização

### Idiomas e preferência

- pt-BR é o padrão do produto e da documentação funcional; inglês (`en`) é o segundo idioma da interface inicial.
- Todos os fluxos, erros, notificações, rótulos de gráficos, mensagens de integração e relatórios devem ter cobertura equivalente em pt-BR e inglês.
- Novos idiomas podem ser adicionados por catálogos de tradução, sem alterar regras financeiras ou duplicar telas.
- Oferecer seletor persistente. Se não houver preferência, usar pt-BR; detecção de idioma do navegador pode sugerir mudança sem trocar silenciosamente o contexto.
- Fallback por mensagem para pt-BR quando faltar tradução, sem mostrar chaves internas ou quebrar a tela. Registrar a lacuna para correção.
- Evitar frases concatenadas; suportar pluralização, interpolação, contexto e textos mais longos.

### Preferências independentes

| Preferência | Regra |
| --- | --- |
| Idioma | Altera mensagens e descrições geradas, não dados originais. |
| Formato regional | Controla datas e separadores; deve ser explícito nos fluxos de importação/exportação. |
| Moeda | Cada conta preserva sua moeda; consolidar usa a moeda escolhida com conversão explícita. |
| Fuso horário | Configurável; proposta inicial para esta instalação: `America/Maceio`. |
| Mercado/regras | Brasil continua sendo a referência mesmo com a interface em inglês. |

- `Vintilha`, `Pix`, nomes de bancos e nomes próprios de produtos não são traduzidos. Preservar a grafia Vintilha, sem acento, conforme D-25. Termos financeiros podem ter explicação localizada.
- Datas bancárias sem horário devem preservar o dia de origem, sem deslocamento por conversão de fuso. Eventos de sincronização têm horário e fuso identificáveis.
- Valores são formatados conforme preferência, preservando precisão e moeda. Alterar idioma nunca muda o valor numérico armazenado.
- Entrada de valores e CSV deve evitar interpretações ambíguas de `1.234,56` e `1,234.56`; confirmar formato no contexto de importação.
- Categorias e descrições personalizadas permanecem como o usuário as escreveu; categorias padrão precisam de identidade estável e rótulo traduzível.
- Anexos, notas e descrições bancárias originais não são traduzidos ou substituídos automaticamente.
- O layout deve comportar expansão de texto. Preparar estrutura para idiomas de escrita da direita para a esquerda, sem prometer tradução para línguas ainda não adicionadas.

### Exemplos de equivalência funcional

| pt-BR | Inglês | Semântica preservada |
| --- | --- | --- |
| Fatura do cartão | Credit card bill | Mesmo ciclo, compras, pagamentos e saldo. |
| Fechamento da fatura | Billing cycle closing date | Mesma data de referência. |
| Compra em 6 parcelas | Purchase in 6 installments | Mesmo compromisso brasileiro de seis parcelas. |
| Transferência Pix | Pix transfer | Mesmo arranjo de pagamento e associação de contas. |
| Disponível para gastar | Available to spend | Mesmo cálculo, reservas e premissas. |

## Validação visual futura

Validar fluxos com larguras representativas de 360, 390, 768, 1024 e 1440 pixels, orientação retrato/paisagem, zoom, teclado e toque. Esses valores são cenários de teste, não breakpoints técnicos obrigatórios.

Usar contas e cartões de instituições com paletas diferentes (incluindo Banco do Brasil e Nubank como exemplos), valores negativos e longos, nomes extensos, pt-BR/inglês, temas claro/escuro, dados vazios e erros de integração. Playwright é a base de teste das jornadas; ferramentas de design continuam abertas. Validar troca/logout de tenant sem reaproveitar dados privados em cache, relatórios ou assistente.
