# Interface, responsividade e internacionalização

Regras de navegação, acessibilidade, idioma e campos (RF-23 a RF-25). A direção visual, os tokens e os componentes estão em [design da interface](redesign-interface.md).

## Navegação e layout

- A entrada pública é `/`; o acesso fica em `/login` e a aplicação autenticada em `/app`.
- Cada área tem página própria. A visão geral resume e encaminha para detalhes; Investimentos tem página dedicada.
- Em telas estreitas, uma barra inferior com rótulos leva às áreas frequentes, e “Mais” abre o drawer com todos os módulos, fechado por padrão. Em tablet com espaço suficiente, pode-se usar a sidebar desktop.
- Preserve área ativa, filtros e contexto ao navegar entre indicadores, listas e detalhes.
- Formulários usam diálogo ou painel inferior conforme o viewport; fechamento restaura o foco e erros preservam os dados digitados. Cadastro novo segue os [cadastros por fluxo](redesign-interface.md#cadastros-por-fluxo-d-66).
- Tema Claro/Escuro/Sistema fica disponível na barra superior da aplicação, do login e da landing; na landing em celular, fica no rodapé, com o idioma; também permanece em Configurações → Exibição (D-48).
- Ocultar valores é uma preferência visual. Ela acompanha navegação e recarga, mas não substitui autorização nem criptografia.

## Acessibilidade e estados

- Atender teclado, toque, leitores de tela, foco visível, nomes acessíveis, rótulos e mensagens associadas. Usar WCAG 2.2 AA como referência de validação, sem alegar certificação.
- Não depender somente de cor; combinar estado com texto/ícone. Gráficos devem ter alternativa textual ou acesso aos dados relevantes.
- Cobrir carregando, vazio, configuração inicial, erro recuperável, dados parciais/desatualizados, falta de permissão e serviço indisponível.
- Ao enviar com erro, o foco vai para o primeiro campo errado (`src/lib/focus-first-invalid.ts`), e a mensagem diz o que fazer (“Dê um nome ao cartão.”). O login separa dado errado de falha do serviço, sem revelar se a conta existe.
- Exclusão confirma com um aviso que continua na tela depois da navegação: `doneMessage` do `ConfirmDialog`, que usa `notify`.
- Antes do primeiro registro, a tela mostra só o estado vazio, e o botão faz o que o texto pede. Busca, resumo zerado e exportação aparecem quando há o que buscar.
- Serviço externo desligado sai do menu e dos atalhos (`src/lib/service-availability.tsx`, estado lido no servidor). Quem chega pelo link vê uma explicação em língua comum e outro caminho, sem campo que não funciona. Estado desconhecido não esconde nada.
- Texto auxiliar usa `HelpPopover` sobreposto, sem deslocar conteúdo. Erros, consequências de confirmação e avisos de cobertura permanecem visíveis (D-42).
- Skeletons são específicos por rota. Animações respeitam movimento reduzido; diálogos usam os componentes compartilhados do produto.
- Valores não calculados aparecem como zero neutro com próximo passo, conforme D-37; no domínio, ausência permanece `null` e não entra em totais.

## Idiomas e regras regionais

pt-BR é o idioma padrão e inglês (`en`) é o segundo idioma. Todo fluxo, validação, erro, notificação, gráfico, relatório e estado de integração deve ter mensagens equivalentes nos dois catálogos. Use next-intl e não concatene trechos de frase.

| Preferência | Regra |
| --- | --- |
| Idioma | Muda mensagens, nunca a moeda ou regras financeiras. Vintilha, Pix, nomes de bancos e nomes próprios permanecem sem tradução. |
| Moeda | Cada conta mantém sua moeda. Consolidação converte com taxa, origem e data explícitas. |
| Fuso horário | Datas civis preservam o dia de origem; instantes exibem fuso. Não usar conversão local que desloque a data. |
| Mercado | Brasil segue como referência funcional, mesmo na interface em inglês. |
| Formato regional | Separadores e ordem de datas são localizados sem alterar os valores canônicos. |

Categorias e descrições personalizadas continuam como foram escritas. Dados bancários, notas e anexos não são traduzidos automaticamente. O layout deve acomodar texto mais longo e permitir expansão futura para idiomas RTL.

## Vocabulário

Uma coisa tem um nome só, igual no menu, na barra inferior, no título, no botão, no vazio e na mensagem. `tests/unit/vocabulary.test.ts` recusa os nomes antigos.

| Coisa | pt-BR | en | Não use |
| --- | --- | --- | --- |
| Registro em conta ou cartão | lançamento | transaction | movimentação, movimento, entry, movement |
| Compra, venda ou evento de um ativo | operação | trade | lançamento |
| Página inicial do espaço | Início | Home | Visão geral, no menu |
| Receita, despesa ou transferência | Tipo | Type | Natureza |
| Dia do lançamento | Data | Date | “Data na conta de origem”, fora de transferência |
| Documento da fatura do cartão | fatura | statement | invoice |
| Fatura como dívida a pagar, e toda fatura no Início | fatura | card bill | statement to pay |
| Tipo de um lançamento, em campo, filtro ou selo | Receita, Despesa (`kindOne_*`) | Income, Expense | Receitas, Despesas (só para somas) |
| Área de tokens, API e MCP | Outros aplicativos | Other apps | API e MCP, no nome da aba |
| Ação que abre um formulário | Nova conta, Novo lançamento | New account, New transaction | Criar, Adicionar, Cadastrar |
| Botão final de um formulário | Salvar + a coisa; só “Salvar” na linha de um dado | Save + the thing; just “Save” on the line of one datum | Criar, Registrar, Record |

“Criar conta” é só o cadastro da pessoa. Palavras do sistema (sandbox, servidor, sintético, nome de módulo ou de fornecedor) ficam na administração e na referência da API.

### Rótulos de valores

Um rótulo de valor traz o mesmo número em toda tela. Se o critério muda, muda o rótulo, e uma linha visível liga os dois.

| Rótulo | Critério | Liga-se a |
| --- | --- | --- |
| Dinheiro em conta / Cash in accounts | Contas que não são de investimento nem dívida | Com as contas de investimento, forma Saldo das contas |
| Saldo das contas / Balance of all accounts | Todas as contas | Contas mostra as partes quando há mais de uma |
| Saldo sem poupança / In accounts, not savings | O que pode ser gasto; base de Livre para gastar | Dinheiro em conta, menos poupança |
| Despesas em conta / Spent from accounts | Despesas pagas pelas contas, sem pagamento de fatura | Compras no cartão, na linha abaixo |
| Compras no cartão / Card purchases | Compras do mês, inteiras, na data da compra (`monthPurchases`) | Soma-se a Despesas em conta nos limites |
| Faturas a pagar / Card bills to pay | Faturas fechadas e ainda não pagas | Desconta de Livre para gastar |
| Pagamentos de fatura / Card bill payments | Saídas das contas para pagar fatura; não são despesa | Fica fora de Despesas em conta |
| Resultado · período / Result · period | Em Lançamentos, o rótulo diz o que o filtro de data cobre: “todo o período”, “1 – 31 de out.”, “desde” ou “até” (`usePeriod`) | Resultado do mês, no Início |
| Gastos, com cartão / Spent, cards included | Despesas em conta mais Compras no cartão | Cada categoria mostra a parte do cartão |

Início e Relatórios escrevem “+ R$ 1.064,50 no cartão” ao lado de cada categoria, com `withCardPart` sobre `periodPurchases`. No relatório entram também as categorias compradas só no cartão; no PDF e no CSV a parte é a última coluna, “Compras no cartão”. Com seleção de contas ela não aparece, porque cartão não pertence a conta.

Meta mostra “R$ 500,00 de R$ 2.000,00” em Metas e Início (`GoalAmount`); sem alvo, só o guardado. No resumo do planejamento do app para celular, só o percentual e a trilha.

Opção vazia concorda com o rótulo do campo: “Nenhuma” para conta, categoria e bandeira; “Todas” ou “Todos” nos filtros.

O gasto dentro do limite mostra “R$ 48,10 disponíveis de R$ 400,00”; depois dele, “R$ 634,00 acima de R$ 15,00”, sem sinal, em vermelho e com o selo. Nunca há valor negativo “disponível”. O valor vem de `exceeded` e o limite, já com o saldo carregado, de `cap`, em `budgetMonth`; a tela usa `BudgetLeft`. O CSV mantém o número com sinal.

O teto de gastos do mês se chama **limite** (em inglês, *limit*), geral ou por categoria; “orçamento” não aparece na interface. A despesa anual com data é **conta anual** (*yearly bill*), não “provisão”. Em inglês, Acertos (D-45) é *Shared expenses*. O código, a API e a fila mantêm `budget`, `provision` e `sharing`.

## Entrada e formatação

- O sinal de menos exibido é sempre “−” (U+2212), aplicado por `withMinusSign` em `src/lib/format-money.ts`; não formate valor com `Intl` em um componente. CSV, PDF (a fonte não tem o caractere) e campos de entrada usam “-”. Colar aceita os dois.
- `MoneyInput` separa os milhares enquanto a pessoa digita; o valor enviado continua canônico.
- Todo campo de dinheiro mostra o símbolo da moeda dentro. `currency` é obrigatório em `MoneyInput`; preço unitário e taxa usam `Input` ou `ResourceForm` com `currency`. O filtro de valor de Lançamentos fica sem símbolo só quando as contas filtradas têm moedas diferentes.

- `DateField` e `MonthField` apresentam datas em ordem local e mantêm valores canônicos `YYYY-MM-DD` e `YYYY-MM`. Em um valor completo, digitar no fim recomeça o campo e digitar no meio substitui os dígitos à frente. Valor incompleto permanece vazio; datas inválidas ou fora dos limites bloqueiam o envio no cliente e no servidor.
- `MoneyInput` preserva strings decimais exatas e vazio. Nos campos de duas casas, número inteiro é a quantia inteira: digitar `300` resulta em `300,00` em pt-BR e `300.00` em inglês, e a vírgula (ou o ponto) abre os centavos: `3,99`/`3.99`. Não converta dinheiro para ponto flutuante binário. Taxas, percentuais, pesos, quantidades e preços unitários mantêm sua precisão própria.
- Limites de texto são validados no cliente e no servidor, sem truncar registros existentes. Justificativas da conciliação aceitam até 300 caracteres; notas e fechamento até 500; buscas até 160. Áreas de texto mantêm altura definida e usam rolagem interna.
- Para CSV/importação, confirme formato quando `1.234,56` e `1,234.56` puderem ser ambíguos.

## Responsividade e identidade

Fluxos completos devem funcionar em celular, tablet e desktop, sem exigir mouse, hover, largura fixa ou rolagem horizontal da página. Teste nomes longos, valores extremos, campos opcionais, estados vazios/erro, pt-BR/en e temas claro/escuro. Tabelas excepcionalmente largas usam região de rolagem identificada e alternativa legível.

A logo oficial do Vintilha é usada sem distorção; instituições mantêm nome visível e identidade visual como acento, sem imitar cartões físicos. Ver [identidade das instituições](identidade-instituicoes.md).

## Select

`Select` (`src/components/ui/select.tsx`, sobre Radix) é o único seletor do produto; `LabeledSelect` associa o rótulo. Recebe `id`, `options` (`value`, `label`, `disabled`), `value`/`onValueChange` ou `defaultValue`, `name`, `form`, `ref` e atributos ARIA.

- Opção com `value: ""` representa "Todos" ou "Sem categoria".
- Lista de categorias com mais de 8 opções abre em um painel com busca (`OptionSheet`): sobe do rodapé no celular e fica no centro em telas maiores. Cada grupo vem antes das suas subcategorias, e a busca ignora acento e acha pelo nome da categoria ou do grupo. Monte as opções com `categoryOptions` (`src/modules/transactions/components/category-options.tsx`), que preenche `tree`; as outras listas continuam em menu.
- `ref` aponta para o campo visível, para focar erros. Use estado controlado ou uma `key` se o valor inicial mudar após navegação.
- Não manipule o input nativo oculto. O formulário envia o valor original.
- Dentro de `FormDialog`, o menu respeita a camada modal.
- Rótulos e mensagens vêm dos catálogos.
