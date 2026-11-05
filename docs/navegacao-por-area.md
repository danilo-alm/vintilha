# Páginas com foco por área

A entrada pública atual é a [landing](landing-publica.md) em `/`, separada da visão geral financeira em `/app`. Visitantes seguem para `/login`; sessões autorizadas abrem a visão geral em `/app`. A navegação privada por área permanece.

> **Atualização de 02/11/2026:** a navegação por área (D-27) voltou em `/app/*`: visão geral, contas, movimentações, cartões, planejamento, investimentos e organização. O componente de preparação de investimentos citado abaixo foi removido por ter sido substituído pelo módulo real. As rotas atuais estão em [módulos persistentes](modulos-persistentes.md).

> **Registro histórico:** a interface demo/sandbox descrita nesta página foi removida em 02/11/2026 a pedido do usuário. Nenhuma das rotas abaixo existe no aplicativo atual. A entrada atual é `/login` e a área persistente de contas é `/app/accounts`.

Decisão D-27, confirmada pelo usuário em 31/10/2026: substituir a composição extensa em uma única home por páginas próprias para cada seção. A visão geral resume e encaminha; cada módulo concentra detalhes, filtros e contexto para análises/insights. Investimentos tem acesso próprio. Isso não reduz o catálogo nem antecipa regras financeiras pendentes.

## Rotas concretizadas

| Rota | Foco atual | Limite |
| --- | --- | --- |
| `/` | Entrada compacta e criação do espaço sintético | Sem indicadores financeiros reais. Catálogo e demonstração ficam em páginas próprias. |
| `/demo` | Resumo do período e caminhos para aprofundar | Totais continuam fixtures; amostra de movimentações não os compõe. |
| `/demo/accounts` | Referências de saldo por instituição e atalho à amostra da conta | Sem conciliação real; não altera contas do sandbox. |
| `/demo/transactions` | Amostra com filtros de período, conta e tipo | Não é histórico completo nem evidência dos totais ilustrativos. |
| `/demo/cards` | Faturas e vencimentos de exemplo | Sem cálculo de ciclos/parcelas ou liquidação implementado. |
| `/demo/investments` | Página própria explicando posições, histórico, proventos e análises previstos | Identificada como módulo em preparação, sem carteira, preço, ganho ou integração simulados. |
| `/sandbox`, `/sandbox/accounts/*` | Resumo e operações sintéticas de identificação já existentes | Acesso continua revalidado no servidor; sem persistência real. |
| `/sandbox/investments` | Mesmo estado de preparação, dentro do espaço temporário autorizado | Revalida contexto na página; não lê posições ou cria permissões financeiras novas. |

O restante dos módulos permanece no [catálogo](../agent.md#catálogo-de-requisitos) e no [plano](plano-implementacao.md). A forma final das rotas autenticadas segue o mapa `/app/*` desse plano. O prefixo `/demo` identifica exemplos públicos; `/sandbox` identifica operações sintéticas temporárias, não autenticação real.

## Navegação e estado

- Links Next.js substituem âncoras entre seções. Item ativo usa `aria-current="page"`; teclado, voltar/avançar e acesso direto às rotas funcionam como navegação entre páginas.
- No desktop, navegação lateral; no celular/tablet, navegação inferior com cinco áreas e rótulos textuais. Sem ações exclusivas de hover e com alvos de toque de pelo menos 44 px de altura.
- O layout persistente da demo contém os filtros de apresentação: período, conta e tipo de movimentação permanecem ao trocar de página dentro da demo ou de idioma. A privacidade visual fica em um provider na raiz, com preferência pública em cookie de sessão, e também permanece ao visitar o catálogo, voltar ou recarregar. O servidor lê a preferência para renderizar os valores já ocultos; o cookie contém somente `hidden`/`visible`, sem dados financeiros ou identidade. Recarregar reinicia apenas os filtros da demo. Não há persistência financeira nem alteração da moeda ao mudar idioma.
- Filtro de conta aplica-se a visão geral e movimentações. Contas e cartões mostram todos os exemplos do período e explicam isso na própria tela. Atalho de conta seleciona seu contexto e abre a página de movimentações; não apresenta a amostra como composição de seu saldo.
- Ocultação fica acessível no cabeçalho compartilhado e continua cobrindo montantes entre páginas. Instituição e nomes originais permanecem identificáveis nos dois idiomas.
- Cada página tem título, descrição e conteúdo próprios. As listas completas saíram da visão geral. Há estado de carregamento de rota e links ao catálogo e à entrada.

## Informações e insights

As páginas ganham espaço para informações específicas, sem preencher a lacuna com análises fictícias. Contas explicam referência de saldo e caminho de consulta; movimentações destacam cobertura da amostra; cartões distinguem obrigação e caixa. Esses textos são contexto de leitura, não insights financeiros calculados ou respostas de IA.

Para a implementação real, insights e evidências pertencem ao recorte da página: conta/período em contas, categorias/variações em movimentações, ciclos/compromissos em cartões, alocação/preço/proventos em investimentos. Exigem cálculos determinísticos, cobertura, datas e fontes; a IA apenas poderá explicar esses resultados autorizados. Os requisitos de [investimentos](investimentos.md) e [IA](ia-insights-relatorios.md) continuam aplicáveis.

## Arquivos principais

- `src/app/demo/layout.tsx` e suas páginas: rotas separadas.
- `src/modules/dashboard/components/demo-context.tsx`: preferências/filtros sintéticos compartilhados.
- `demo-layout`, `demo-filters`, `demo-page-heading` e componentes de cada página: composição focada, sem SDK ou regra financeira.
- `src/components/layout/app-shell.tsx`: links de rota e navegação ativa.
- `src/modules/investments/components/investment-readiness.tsx`: apresentação explícita das capacidades ainda pendentes.
- `src/app/sandbox/investments/page.tsx`: entrada com contexto validado no servidor.
- `src/components/financial/privacy-provider.tsx`, `src/lib/visual-privacy.ts` e layout raiz: preferência visual compartilhada e inicializada no servidor.
- Catálogos pt-BR/en, testes de navegação e documentação de decisões atualizados.

## Aceite desta mudança

As cinco áreas têm URLs e títulos próprios; visão geral não contém as listas de contas, movimentações e cartões; item ativo corresponde à URL; atalhos, voltar e entrada direta mantêm comportamento coerente; filtros/privacidade se mantêm durante navegação; temas, pt-BR/en, teclado e reflow verificados; investimentos está identificável como preparação e não apresenta valores inexistentes. O isolamento anterior permanece obrigatório e não foi ampliado para um modelo real de carteira.

## Verificação

Verificação em 01/11/2026, com dados sintéticos e Chrome local. Evidências anteriores da [base](base-aplicacao.md) e da [fundação](fundacao-visual.md) permanecem históricas; esta seção registra o novo fluxo.

- Lint, tipagem, formatação e build Next/Webpack aprovados; 236 mensagens não vazias com paridade pt-BR/en. Sete testes unitários existentes passaram; não há cálculo financeiro novo.
- A matriz navega pelas cinco páginas em 360, 390, 768, 1024 e 1440 px, pt-BR/en e claro/escuro: 100 apresentações, conferindo título, rota ativa, ausência das listas de outras áreas e overflow. Axe é executado nas cinco páginas em 390/1440 px, idiomas e temas.
- Fluxos incluem filtros entre páginas, atalho de conta, voltar, URL direta, estado de preparação de investimentos, troca de idioma/tema e ocultação ao sair para o catálogo/voltar/recarregar. A área de investimentos do sandbox também verifica ausência e encerramento de contexto.
- Inspecionadas capturas de visão geral e preparação de investimentos em celular claro e contas no desktop claro. Foram ajustados os rótulos da navegação inferior e o espaçamento dos links de retorno.
- A suíte passou a compilar previamente as rotas públicas do servidor de desenvolvimento. Isso evita que a compilação inicial/Fast Refresh interrompa a análise axe. Também aguarda hidratação e o fim de cada navegação antes de comparar a próxima tela; não usa espera fixa para esconder falhas.
- A preferência visual em cookie foi acrescentada para preservar a ocultação também em navegação completa e recarga; a leitura no servidor evita iniciar a apresentação com a preferência invertida.

Resultado da regressão completa final: **46 testes Playwright aprovados**, incluindo a matriz das cinco páginas e a regressão do sandbox, em execução única com o código final. Conferidos também **224 links locais e nove âncoras**, sem erros, e `git diff --check`. Não foram testados manualmente leitor de tela, dispositivos físicos, Safari/Firefox ou zoom nativo. Não há carteira real, cotação, integração, persistência financeira ou IA implementadas/testadas por esta alteração. Não foi feito deploy nem nova conexão externa.

## Acesso aos fluxos implementados pela demo — 01/11/2026

Após o usuário informar que não encontrava diferenças na demonstração, foi identificado que `/demo` mantinha somente fixtures e o web local estava com o sandbox desabilitado. A demo agora tem um bloco destacado em todas as páginas, explicando os fluxos já utilizáveis e oferecendo criação explícita de espaço temporário ou retomada das contas/lançamentos do espaço atual. A criação começa vazia; não copia os totais ilustrativos, não injeta exemplos e não cria recursos em GET. Retomar não encerra o espaço nem descarta correções.

`DemoImplementationEntry` é Server Component: verifica a disponibilidade e a sessão sintética por `IdentityAccess`, sem carregar dados privados na demo. O layout cliente recebe o bloco como slot, conforme os guias Next instalados. Ambiente desabilitado mostra explicação, sem botão que falhe; produção mantém o bloqueio independentemente da flag. O botão reutiliza o fluxo existente de criação com navegação completa para contas. `/demo` permanece referência visual; `/sandbox` contém os números dos casos de uso.

Matriz da correção: RF-23/24/25 e acesso aos recortes RF-01/02/03/06. Dez cenários novos em `tests/e2e/demo-access.spec.ts`: pt-BR/en × claro/escuro × 360/1440, cadastro de conta/lançamento, retorno pela demo às duas áreas com o mesmo cookie e registros, reflow/axe e falha de rede/sessão inválida recuperáveis e botão antigo retomando espaço criado por outra solicitação sem descartar a conta corrigida. Regressão da demo, tipagem, lint, mensagens e builds devem passar; o script de container verifica também a explicação desabilitada sem botão em produção. Resultados: **31/31** passaram na execução da regressão da demo junto aos nove cenários iniciais; após reforçar a retomada no servidor, **10/10** passaram no arquivo de entrada, incluindo o novo cenário de página antiga. Os 45 testes Vitest existentes passaram. Lint, tipagem, formatação e paridade de **335 mensagens** passaram; targets Docker development/production foram construídos. O script de produção confirmou a explicação desabilitada sem botão e a recusa de páginas/API do sandbox mesmo com flag true. Não houve conexão com provedores ou alteração de dados reais.

O serviço web local de desenvolvimento em `http://localhost:3000` foi reconstruído e recriado com `VINTILHA_SANDBOX_ENABLED=true`, mantendo o bind em loopback. A flag foi fornecida ao comando Compose; nenhum `.env` real foi escrito nem o padrão opt-in alterado. Para repetir após nova recriação, use o comando de desenvolvimento habilitado no README. Não houve deploy de produção.
