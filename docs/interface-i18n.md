# Interface, responsividade e internacionalização

> **Atualização:** referências à demo e ao sandbox nesta página são históricas. As rotas e interfaces foram removidas em 02/11/2026 a pedido do usuário; a interface atual começa em `/login` e `/app/accounts`.

Detalha RF-23 a RF-25. Interface web funcional e bela em **celular, tablet e desktop**. Stack aprovada: React/Next.js, Tailwind/shadcn/ui, TanStack, React Hook Form/Zod, Recharts e next-intl; ver [arquitetura](arquitetura-tecnica.md). A paleta B, violeta, foi escolhida pelo usuário (D-20); os demais aspectos da identidade visual e a composição final permanecem em refinamento.

## Implementação parcial existente

A [fundação visual](fundacao-visual.md) originalmente reunia resumo, contas, movimentações e cartões. A demonstração atual tem páginas próprias por área e seletores de apresentação compartilhados. Os componentes usados são botão, superfície, [select personalizado rotulado](select-personalizado.md), valor, métrica e identificação institucional com fallback sem logo. Esse painel foi movido para `/demo`. A home atual apresenta o estado real, `/modules` cobre o catálogo e `/sandbox/accounts` implementa lista/cadastro/detalhe/edição/arquivo de identificação sintética. Outros módulos e estados de acesso real permanecem no [plano](plano-implementacao.md), sem links para funções inexistentes. A atualização D-32 integra a composição visual aos fluxos de contas/lançamentos/organização/evidências e acrescenta gráficos exatos por mês/categoria; ver [interface funcional](interface-funcional.md) para aceite e limites atuais. Veja [base da aplicação](base-aplicacao.md).

Os tokens abaixo estão em `src/app/globals.css`. Temas claro/escuro/sistema têm preferência persistida no navegador; idioma fica em cookie validado com padrão pt-BR. next-intl usa catálogos equivalentes com fallback por mensagem para pt-BR e aviso de chave ausente. Privacidade visual oculta valores durante a navegação entre páginas, filtros e troca de idioma; a preferência é guardada em cookie de sessão público e lida no servidor, mantendo a ocultação ao voltar e recarregar. Não é proteção dos dados entregues ao navegador.

Nota: D-48 devolveu depois o seletor de tema ao menu superior da aplicação, do login e da página pública, mantendo-o também em Exibição; prevalece sobre o parágrafo a seguir no que diverge.

Refinamento de 04/11/2026: as escolhas de idioma e tema da área autenticada ficam em **Configurações → Exibição**, sem duplicação na barra superior. A seleção de tema também foi retirada da landing e do login; idioma continua disponível nessas páginas públicas para visitantes. **Ocultar valores** fica apenas na barra superior, sem opção duplicada em Configurações. Os seletores de idioma e tema reutilizam `Field` e `Select`, com opções em portal: abrir uma lista não deve recortar o card, deslocar suas linhas nem esconder a outra preferência. Os temas disponíveis são **Claro, Escuro e Sistema**; não existe tema próprio de alto contraste. A regra `forced-colors` das barras de rolagem apenas preserva o comportamento do sistema operacional nesse modo. Aceite: idioma e tema acessíveis em Configurações em pt-BR/en, mudanças persistidas após recarga, listas sem alteração da geometria ou rolagem interna do card, retorno do foco com Esc e ausência dos seletores no topo da área autenticada em celular, tablet e desktop.

As datas de negócio dos exemplos são formatadas sem deslocar o dia; BRL permanece fixo ao trocar idioma. Fuso configurável, formato regional independente do idioma, persistência de preferências por usuário e outros estados/jornadas continuam requisitos. A demonstração usa uma visão de caixa ilustrativa, sem aprovar a visão padrão do produto financeiro.

Validação do refinamento de 04/11/2026: componentes reais renderizados em uma página temporária isolada, sem banco nem dados privados, em 360 px/pt-BR/claro, 768 px/en/escuro e 1440 px/pt-BR/escuro. Capturas inspecionadas; abertura dos dois seletores preservou geometria e rolagem interna do card, sem overflow horizontal. Esc retornou o foco, idioma e tema persistiram após recarga e axe não apontou violações WCAG A/AA nos recortes verificados. ESLint, tipos e equivalência dos catálogos passaram. Isso não substitui a jornada autenticada completa com PostgreSQL.

## Navegação por páginas aprovada — D-27

Cada área terá página própria, com detalhes e insights do seu contexto. Visão geral é um resumo com caminhos de aprofundamento; não reúne todas as listas completas. Investimentos tem acesso próprio. A demo já separa visão geral, contas, movimentações, cartões e preparação de investimentos em rotas distintas; os filtros e a privacidade visual persistem no layout durante a navegação. A entrada `/` ficou compacta. Veja [rotas, comportamento e aceite](navegacao-por-area.md).

Esta mudança organiza a interface existente. Não implementa cálculos/insights por IA, carteira, cotações ou os demais módulos do catálogo.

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

Em telas estreitas, a navegação principal fica recolhida por padrão. Um botão de menu no canto superior esquerdo abre um drawer pela esquerda, dimensionado para manter os rótulos legíveis sem ocupar espaço além do necessário. O drawer apresenta os mesmos módulos, ícones, títulos de grupo e indicação da página ativa da navegação lateral desktop; não há barra inferior. Em tablets com espaço suficiente, pode-se manter a sidebar desktop. Os critérios e a descrição da implementação ficam no [redesign](redesign-interface.md#navegação-móvel-em-drawer--03112026).

A aba Investimentos é um requisito do usuário; sua posição na navegação pode ser refinada. Cadastro, revisão e consulta da carteira devem funcionar nas três classes de tela, em pt-BR/inglês, com teclado, toque e leitores de tela. As regras e estados específicos estão em [investimentos](investimentos.md).

## Marca do produto — D-44

Em 03/11/2026, o usuário forneceu a [logo vetorial do Vintilha](../artifacts/branding/vintilha-logo.svg) para substituir a marca genérica na interface e no favicon, autorizando derivados PNG quando adequados. O SVG original é a fonte da identidade e permanece preservado. A marca mantém a mesma grafia em pt-BR/en (D-25).

- A interface usa `BrandLogo` com composição horizontal dos caminhos originais do símbolo e do nome, adequada aos cabeçalhos, sidebar, drawer e rodapé da landing. A variante escura clareia somente o nome para manter a leitura, preservando as cores do símbolo.
- Refinamento de 04/11/2026, a pedido do usuário: cabeçalhos, sidebar e drawer usam largura de 112 px (antes 144 px no app/login e 132–156 px na landing), com altura proporcional de aproximadamente 26 px. A marca deve ficar subordinada ao conteúdo e centralizada horizontalmente na largura do menu lateral e do drawer. No drawer, o botão de fechar ocupa a coluna da direita sem deslocar o centro da marca. A área de toque e o foco do link permanecem preservados.
- Os SVGs públicos ficam em `public/branding/`, com dimensões explícitas para evitar deslocamentos de layout. O nome acessível é Vintilha; imagens decorativas não repetem o anúncio de um link já rotulado.
- O favicon usa somente o símbolo original, centralizado sem distorção: `src/app/icon.svg` para navegadores com SVG e `src/app/favicon.ico` com 16, 32 e 48 px para compatibilidade. `src/app/apple-icon.png` tem 180×180 px para atalhos Apple. O Next.js acrescenta os links pelo contrato de arquivos de metadados da versão instalada.
- Aceite: marca visível e proporcional em celular, tablet e desktop, nos dois temas e idiomas; foco dos links preservado, sem overflow da página e sem retorno ao V genérico. Os ícones devem responder por HTTP e constar no `<head>` das páginas públicas e privadas.

Validação em 03/11/2026: lint, TypeScript, Prettier dos componentes alterados e equivalência das 2.537 mensagens passaram. Uma cópia temporária sem credenciais, com fonte de sistema e conteúdo sintético no shell, foi executada no Chrome: landing, login e shell em 390/768/1440 px × claro/escuro × pt-BR/en (36 combinações), além da landing em 320 px. Capturas de celular, tablet e desktop foram inspecionadas; as verificações confirmaram carregamento e proporção da marca, variante do tema, ausência de overflow horizontal e links de ícones no `<head>`. SVG, ICO e PNG responderam HTTP 200. Não houve execução de fluxos financeiros ou acesso ao banco. As capturas estáticas anteriores em `public/product/` preservam o estado visual histórico, incluindo a marca anterior dentro das imagens; não foram recapturadas neste ajuste.

Validação do refinamento em 04/11/2026: ESLint e Prettier dos dois componentes alterados passaram. Na mesma cópia temporária sem credenciais, Chrome confirmou largura de 112 px na landing, login e shell em 390/768/1440 px, claro/escuro, com pt-BR/en representados (18 combinações), além de ausência de overflow em 320 px. Capturas em celular, tablet e desktop foram inspecionadas; a proporção e a leitura permanecem preservadas. Após o ajuste de centralização, seis combinações adicionais em 390/768/1440 px e claro/escuro confirmaram o centro da logo alinhado ao menu (diferença de 0,5 px pela borda), sem sobreposição com o botão de fechar; Escape e retorno do foco no drawer passaram.

## Direção visual

Em 03/11/2026, a pedido do usuário, `src/app/globals.css` passou a padronizar as scrollbars da aplicação, incluindo menu lateral, formulários em diálogos, campos de texto e regiões horizontais. WebKit/Blink usam trilho transparente de 8 px e indicador arredondado de 4 px, com cores neutras por tema e destaque ao passar o ponteiro ou arrastar; os demais motores usam as propriedades padrão `thin`/`scrollbar-color`. O modo de cores forçadas preserva a barra do sistema. A implementação mantém a rolagem nativa, sem JavaScript adicional nem mudanças de overflow nos componentes. As propriedades padrão são restauradas para `auto` no ramo WebKit para não sobrepor a personalização por pseudo-elementos; referências consultadas em 03/11/2026: [CSS Scrollbars — W3C](https://www.w3.org/TR/css-scrollbars-1/) e [Safari 26.2 — WebKit](https://webkit.org/blog/17640/webkit-features-for-safari-26-2/).

Validação deste ajuste: cópia temporária sem dados privados, com `PersistentWorkspaceShell`, `FormDialog` e `AccountForm` reais, no WebKit do Playwright e no Google Chrome, temas claro/escuro e larguras de 390, 768 e 1440 px (12 combinações). Foram geradas capturas e inspecionados menu, formulário, textarea e rolagem horizontal; as verificações confirmaram rolagem, ausência de overflow horizontal da página, fechamento por Escape e retorno às propriedades nativas em cores forçadas no Chrome. Compilação CSS pelo Next/Tailwind, Prettier e lint dos componentes envolvidos passaram. Isso não equivale a uma execução no Safari instalado nem à validação de todas as versões dos navegadores.

Em 02/11/2026, o usuário aprovou estender o padrão de Organização aos módulos financeiros existentes: páginas priorizam consulta, e ações de criar/editar abrem pop-ups contextuais. O mesmo cadastro usa painel inferior no celular e diálogo central em telas maiores. Cancelamento retorna o foco; erro preserva os campos; salvar mantém filtros e contexto quando o formulário foi aberto na coleção. Novos cadastros devem seguir esse padrão. Inventário, componente compartilhado e critérios de aceite estão na [revisão dos cadastros](redesign-interface.md#cadastros-em-pop-ups-nos-módulos-financeiros--02112026).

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

D-37 acrescentou neutros, tintas semânticas, acentos e cores de gráfico, além da tipografia Inter e das regras de densidade e estados vazios: ver [redesign da interface](redesign-interface.md). Os tokens abaixo continuam valendo.

Escolha registrada em 31/10/2026 e aplicada à primeira interface de demonstração. Os valores são cores opacas em sRGB.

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
- Cores de instituições usam tokens próprios, como `institution.{id}.accent`, conforme o [catálogo](identidade-instituicoes.md). O violeta da aplicação não substitui as cores, o logo e o nome da instituição selecionada. Cartões usam logo, nome e acento do emissor no layout do Vintilha (D-38), sem depender de uma instituição padrão.

Contrastes mínimos calculados entre os pares indicados, considerando os dois temas:

| Pares | Menor contraste |
| --- | --- |
| Textos primário/secundário sobre fundo/superfície | 7,24:1 |
| `action.on-primary` sobre ação normal/hover/pressionada | 6,56:1 |
| Ação normal/hover/pressionada como texto sobre fundo/superfície | 5,38:1 |
| Cores semânticas como texto sobre fundo/superfície | 6,18:1 |
| `semantic.on-fill` sobre preenchimentos semânticos | 6,47:1 |

Cálculo pela luminância relativa sRGB e razão `(L maior + 0,05) / (L menor + 0,05)`. As combinações especificadas superam 4,5:1 para texto normal, conforme [WCAG 2.2, critério 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), consultado em 31/10/2026. Esses cálculos não constituem certificação completa de acessibilidade; as verificações efetivamente executadas da primeira tela estão em [fundação visual](fundacao-visual.md).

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

## Limites de texto livre — 03/11/2026

Solicitado pelo usuário: todos os campos editáveis de texto livre têm limite de caracteres na interface, coerente com o contrato do servidor. Os limites específicos de nomes, descrições, notas e buscas são preservados; não há truncamento silencioso de registros existentes. O servidor verifica o tamanho recebido antes de remover espaços nas bordas, para que espaços excedentes também sejam recusados. Formulários com `noValidate` verificam o limite na submissão.

- Justificativa de ajuste na conciliação: opcional, até 300 caracteres, com contador atual/máximo (`0/300`). Ao enviar vazia ou somente com espaços, um diálogo pede confirmação antes de gravar; cancelar preserva o formulário. Cópia equivalente em pt-BR/en.
- Notas de lançamentos e fechamento mensal: até 500 caracteres. Pergunta do assistente: até 1.000, alinhada ao conector, ainda indisponível (D-41).
- Áreas de texto usam o componente `Textarea` (mesma moldura dos demais [campos](redesign-interface.md#campos-de-formulário--03112026)), cujo `maxLength` é obrigatório. Têm tamanho fixo definido pelo layout, sem redimensionamento manual em qualquer direção; conteúdo excedente usa rolagem interna.
- Buscas recebem até 160 caracteres; os demais campos curtos conservam os limites do respectivo caso de uso. Entradas monetárias, arquivos e datas mantêm seus contratos próprios.

Critérios de aceite: colar texto acima do limite não ultrapassa o orçamento do campo; requisição forjada com texto excessivo falha sem gravar; áreas de texto não oferecem redimensionamento e mantêm a altura ao digitar, com rolagem para conteúdo excedente; justificativa vazia só é enviada após confirmação explícita. Verificar celular/tablet/desktop, ambos os temas e idiomas.

## Datas e meses digitados — 03/11/2026

`DateField` e `MonthField` substituem os seletores nativos do sistema ([componentes](redesign-interface.md#campos-de-formulário--03112026)). A ordem dos segmentos vem de `Intl.DateTimeFormat` para o idioma da interface: pt-BR digita `dd/mm/aaaa` e `mm/aaaa`; en digita `mm/dd/yyyy` e `mm/yyyy`. As máscaras e os rótulos `dd`/`mm`/`aaaa` são mensagens; nomes de meses e dias vêm do `Intl`. Trocar o idioma muda apenas a apresentação: o valor do formulário continua exatamente `YYYY-MM-DD` ou `YYYY-MM`, e vazio enquanto incompleto, como um campo nativo.

Cálculo sem `Date` em horário local ou UTC, em `src/lib/calendar-date.ts`, para nenhum fuso deslocar o dia. `Date` só aparece para ler o dia de hoje do dispositivo e, com `timeZone: "UTC"` ao meio-dia, para pedir nomes ao `Intl`. O primeiro dia da semana vem da localidade, com domingo como alternativa nos navegadores sem essa informação.

Aceite: colar um valor ISO funciona; ano de dois dígitos completa ao sair do campo (`26` vira `2026`); data inexistente ou fora de `min`/`max` mostra mensagem traduzida e bloqueia envio nativo em formulários sem `noValidate`, e o servidor continua validando.

## Estados de interface

- Carregando, vazio, primeira configuração, erro recuperável, parcial, desatualizado, sem permissão e indisponível.
- Tela vazia oferece ação específica, como conectar instituição ou importar extrato; não usa dados demonstrativos como se fossem reais.
- Falha de uma conexão não bloqueia a consulta às demais contas.
- Datas de atualização e limitações devem aparecer perto de números afetados.
- Operações em andamento fornecem retorno e evitam submissões duplicadas.
- Mensagens de erro explicam o que aconteceu e qual ação é possível, sem expor segredo ou detalhe técnico desnecessário.

## Ajuda contextual — D-42

Textos auxiliares sobre conceitos, campos e componentes ficam disponíveis por um ícone de interrogação junto ao rótulo ou título. Clique, toque, Enter ou Espaço abrem um pop-up sobreposto; abrir/fechar não altera o espaçamento do componente. O texto não abre automaticamente ao focar o ícone. O acionador tem nome acessível contextual em pt-BR/en.

Critérios RF-23/RF-24/RF-25: conteúdo inicialmente oculto; abertura por teclado/toque/clique; fechamento pelo acionador, botão de fechar, clique fora ou Esc; Esc fecha somente a ajuda quando estiver dentro de um cadastro; fechamento por Esc/botão devolve o foco ao ícone; pop-up dentro da janela em celular/tablet/desktop, nos dois temas e idiomas. Erros de validação, mensagens de estado, consequências de confirmação e avisos sobre cobertura dos dados continuam visíveis. Detalhes da implementação e evidências ficam no [redesign](redesign-interface.md#ajuda-contextual--03112026).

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
- Exportações têm sua própria confirmação de conteúdo sensível; ocultar na tela não implica anonimizar um arquivo exportado.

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

### Entrada monetária — 04/11/2026

Por solicitação do usuário, campos monetários com duas casas usam `MoneyInput`, com placeholder `0,00` em pt-BR e `0.00` em inglês. Digitação numérica preenche centavos implicitamente: `3` → `0,03`, `300` → `3,00`, `399` → `3,99`. Não é necessário digitar vírgula ou ponto. O campo vazio permanece vazio para validação e para não transformar ausência em zero; o placeholder não é um valor enviado.

O componente reutiliza o estilo e a semântica de `Input`; preserva strings decimais exatas nos estados, callbacks e submissões, sem converter valores monetários para ponto flutuante. Valores iniciais são tratados como unidades decimais, sem reinterpretá-los como centavos digitados. Sinais negativos são habilitados somente nos campos que os aceitam (saldos, filtros, deltas e ajustes). Taxas de câmbio, pesos, percentuais, quantidades e preços unitários com mais casas continuam com sua precisão específica.

Critérios de aceite: placeholder localizado; sequências `300`/`399`; apagar, substituir e colar; edição de valores existentes; sinal quando autorizado; preservação de vazio, precisão, validação e submissão canônica; teclado e toque; layout nos temas claro/escuro em celular, tablet e desktop.

Validação do componente em 04/11/2026: cinco testes unitários de máscara/precisão; Chrome com o componente real em 390 px pt-BR claro, 820 px pt-BR escuro, 1440 px pt-BR claro e 1440 px inglês escuro. Conferidos digitação, seleção, exclusão até vazio, colagem, valores iniciais, negativos e `FormData` canônico, sem overflow nas capturas. Essa matriz valida o controle isolado, não equivale ao aceite de todos os módulos financeiros.

Também passou a jornada integrada de criação e pagamento de acertos com PostgreSQL temporário, incluindo entrada `23456` exibida como `234,56`, saldo restante conferido pela API, idiomas, acessibilidade e telas responsivas. As esperas de gravação acomodam a compilação inicial das rotas no servidor Next isolado. Lint, TypeScript e equivalência dos catálogos passaram.
