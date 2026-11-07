# Interface, responsividade e internacionalização

Este documento define requisitos de interface para RF-23 a RF-25. O catálogo e os padrões visuais estão em [requisitos funcionais](requisitos-funcionais.md) e [redesign da interface](redesign-interface.md).

## Navegação e layout

- A entrada pública é `/`; o acesso fica em `/login` e a aplicação autenticada em `/app`.
- Cada área tem página própria. A visão geral resume e encaminha para detalhes; Investimentos tem página dedicada.
- Em celular, a navegação lateral fica fechada por padrão e abre em drawer pela esquerda. Em tablet com espaço suficiente, pode-se usar a sidebar desktop. Não usar barra inferior.
- Preserve área ativa, filtros e contexto ao navegar entre indicadores, listas e detalhes.
- Formulários usam diálogo ou painel inferior conforme o viewport; fechamento restaura o foco e erros preservam os dados digitados.
- Tema Claro/Escuro/Sistema fica disponível na barra superior da aplicação, login e landing; também permanece em Configurações → Exibição (D-48).
- Ocultar valores é uma preferência visual. Ela acompanha navegação e recarga, mas não substitui autorização nem criptografia.

## Acessibilidade e estados

- Atender teclado, toque, leitores de tela, foco visível, nomes acessíveis, rótulos e mensagens associadas. Usar WCAG 2.2 AA como referência de validação, sem alegar certificação.
- Não depender somente de cor; combinar estado com texto/ícone. Gráficos devem ter alternativa textual ou acesso aos dados relevantes.
- Cobrir carregando, vazio, configuração inicial, erro recuperável, dados parciais/desatualizados, falta de permissão e serviço indisponível.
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

## Entrada e formatação

- `DateField` e `MonthField` apresentam datas em ordem local e mantêm valores canônicos `YYYY-MM-DD` e `YYYY-MM`. Valor incompleto permanece vazio; datas inválidas ou fora dos limites bloqueiam o envio no cliente e no servidor.
- `MoneyInput` preserva strings decimais exatas e vazio. Nos campos de duas casas, digitar `300` resulta em `3,00` em pt-BR e `3.00` em inglês; `399` resulta em `3,99`/`3.99`. Não converta dinheiro para ponto flutuante binário. Taxas, percentuais, pesos, quantidades e preços unitários mantêm sua precisão própria.
- Limites de texto são validados no cliente e no servidor, sem truncar registros existentes. Justificativas da conciliação aceitam até 300 caracteres; notas e fechamento até 500; pergunta do assistente até 1.000; buscas até 160. Áreas de texto mantêm altura definida e usam rolagem interna.
- Para CSV/importação, confirme formato quando `1.234,56` e `1,234.56` puderem ser ambíguos.

## Responsividade e identidade

Fluxos completos devem funcionar em celular, tablet e desktop, sem exigir mouse, hover, largura fixa ou rolagem horizontal da página. Teste nomes longos, valores extremos, campos opcionais, estados vazios/erro, pt-BR/en e temas claro/escuro. Tabelas excepcionalmente largas usam região de rolagem identificada e alternativa legível.

A paleta B violeta e os tokens atuais estão em [redesign da interface](redesign-interface.md). A logo oficial do Vintilha é usada sem distorção; instituições mantêm nome visível e identidade visual como acento, sem imitar cartões físicos. Ver [identidade das instituições](identidade-instituicoes.md).

Use o [Select personalizado](select-personalizado.md) e componentes compartilhados antes de criar variantes. Mudanças de tela seguem a estratégia de testes em `AGENTS.md`, incluindo componentes e E2E quando o comportamento visível mudar.
