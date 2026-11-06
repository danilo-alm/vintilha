# Pendências implementadas

Atualização em **05/11/2026**: o [worker](worker.md) substitui o cálculo de notificações e relatórios agendados ao abrir páginas; PDFs passam por Chromium e storage cifrado. O comportamento descrito abaixo para essas rotinas é o registro anterior ao worker. Desenvolvimento sintético e D-41 continuam vigentes.

Refinamento de notificações em **05/11/2026**: após abrir um alerta ou marcá-lo como lido, o menu superior recebe a contagem confirmada pelo servidor e se atualiza na mesma navegação, sem recarga manual.

Entrega de 02–03/11/2026, a pedido do usuário, a partir do levantamento "Pendências do Vintilha". Complementa os [módulos persistentes](modulos-persistentes.md). Continua valendo o limite de lá: **somente desenvolvimento, com dados inventados**. Requisitos de produção (KMS real, worker e aceite operacional) não entraram, como o próprio levantamento separava. Backup e restauração são operação de infraestrutura/provedor, não módulo da aplicação; ver [operação self hosted](operacao-self-hosted.md).

IA, brapi e Pluggy entraram só como [conectores](conectores-externos.md), com o aviso "Serviço indisponível" nas ações que dependem deles (D-41).

## O que passou a existir

| Área | Requisito | Rotas | Entregue |
| --- | --- | --- | --- |
| Contas | RF-01 | `/app/accounts`, `/app/accounts/rates` | Ordem manual, identificador mascarado, banco × calculado, várias contas numa análise |
| Lançamentos | RF-02/03 | `/app/transactions`, `/app/organization` | Apagar, dividir, lote com prévia e desfazer, visões salvas, anexos, regras e renomear, ajustes e reembolsos, exclusão de categoria e tag, associar pontas de transferência |
| Conciliação | RF-04 | `/app/reconciliation`, `/app/review` | Conferência por conta e período, inclusão de movimentação com conta fixa na conferência divergente, ajuste com prévia e justificativa opcional, registros protegidos, fila única |
| Cartões | RF-05 | `/app/cards` | Corrigir e apagar compra, parcelamento de fatura e rotativo, revisão de fechamento sem reescrever o passado, associação de parcelas soltas, bandeira em texto |
| Visão geral | RF-06 | `/app` | Comparação de período, faturas, agenda, orçamento, metas, patrimônio, estabelecimentos, itens para revisão |
| Planejamento | RF-07/08 | `/app/planning/*` | Envelopes, marcar como paga, calendário, mudança de preço e frequência, assinaturas semelhantes |
| Investimentos | RF-11 | `/app/investments/*` | Operações com custos, eventos corporativos, TWR e XIRR, evolução e alocação, parcelas e encargos de dívidas |
| Importação | RF-12 | `/app/imports` | CSV e OFX com prévia e mapeamento, repetição sem duplicar, correção de rejeitadas, fatura, operações de corretora, [exportação integral](exportacao-integral.md), relatórios em PDF |
| Acertos | RF-13 | `/app/sharing` | Despesas divididas por partes iguais, proporção ou valor; valores avulsos com devedor/recebedor; saldos e pagamentos parciais sem inflar receita ou despesa |
| Multimoeda | RF-14 | contas e câmbio | Contas e movimentos em outras moedas, consolidação com taxa, fonte e data, variação cambial explícita, criptoativos no patrimônio |
| Notificações | RF-15 | `/app/notifications` | Central no app, preferências, agrupamento, hipótese de cobrança suspeita e contador dinâmico ao abrir/marcar alertas como lidos |
| Relatórios | RF-21 | `/app/reports` | Interativos e exportáveis, fechamento periódico, versões, agendamento, PDF, sem IA |
| Conta | RF-25/28 | `/app/settings` | Nome, senha, verificação em duas etapas, [tokens de API](api-publica.md) |
| API e MCP | RF-30 | `/api/v1/*`, `/api/mcp` | Leitura documentada, tokens com escopo e revogação, MCP |
| Conectores | RF-16 a 20, 22 | `/app/connections`, `/app/assistant` | Interfaces e aviso; nenhum provedor chamado |

## Persistência

A migration `0011` cria 19 tabelas, todas com a forma das demais: `data` legível, `secret` cifrado quando há valores, RLS forçada, sem `DELETE` para as roles de runtime. Valores continuam cifrados e metadados legíveis (D-36). Numa divisão, por exemplo, a categoria e a observação de cada parte ficam em `data`, e só os valores vão ao envelope.

**Remoção é uma lápide.** Coleções com `softDelete` aceitam remover um item: o `PostgresStateStore` grava `deletedAt` na linha e ela não é mais carregada. O envelope continua lá, ilegível, e referências relacionais seguem válidas. Isso mantém a regra de que o runtime não apaga nada fisicamente.

**Anexos** são cifrados por inteiro com a DEK do tenant antes de ir ao object storage, com o AAD ligado ao anexo. O tipo declarado precisa bater com a assinatura do arquivo.

## Acertos com dois tipos de registro — 04/11/2026

**Somente desenvolvimento, com dados sintéticos.** O pedido do usuário acrescenta valores avulsos ao fluxo de divisão existente; não habilita produção nem compartilhamento financeiro.

- **Novo acerto** abre uma escolha explícita e, em seguida, apenas o formulário selecionado. **Trocar tipo** preserva os rascunhos enquanto o pop-up está aberto; fechar ou salvar os encerra. Ver [refatoração visual](redesign-interface.md#simplificação-de-novo-acerto--04112026). Dividir uma despesa reutiliza o formulário e as regras existentes, inclusive vínculo opcional com lançamento, quem pagou e partes iguais/proporcionais/por valor. Desembolso e Minha parte conservam o significado anterior.
- **Registrar um valor entre pessoas** usa `PersonalObligation`: devedor, recebedor, valor em BRL, data e descrição. Exatamente uma parte é `__me__` (o titular), e a outra é um nome local. A interface simplificada usa Vou receber/Vou pagar e um nome local; essa escolha determina devedor e recebedor explicitamente no domínio. Não há partes, despesa artificial ou lançamento no cadastro.
- A coleção tem seções próprias para cada tipo e selos de estado. `/app/sharing/[id]` mostra o contexto adequado e os pagamentos ligados aos respectivos movimentos. O avulso mostra valor registrado e falta receber/pagar, sem Desembolso/Minha parte. Filtros e saldos por pessoa incluem ambos os tipos, mantendo a compensação por pessoa já existente.
- Pagamentos usam a conta BRL selecionada e o `reimbursement` já existente, de entrada/saída conforme a obrigação. Não afetam receita, despesa ou resultado. O saldo em aberto é revalidado sob o lock do tenant; liquidação, pedido idempotente e caixa usam a mesma transação PostgreSQL. Falha em qualquer gravação desfaz todas. Chaves de pagamento não podem ser reaproveitadas entre registros.
- Registros com pagamento permanecem protegidos contra remoção, como as divisões existentes. Não foi acrescentado fluxo de edição/estorno do pagamento.

A migration `0012_personal_obligations.sql` acrescenta `vintilha.personal_obligations`, separada de `shared_expenses`, com PK `(tenant_id, id)`, RLS forçada, `USING`/`WITH CHECK` por contexto transacional e somente SELECT/INSERT/UPDATE para web/worker. Remoções usam lápide. `TenantDatabase` revalida as duas capacidades emitidas (Acertos e lançamentos), do mesmo tenant/ator, antes e depois da unidade de trabalho.

Mapa físico D-36:

| Local | Legível | Cifrado no envelope do tenant |
| --- | --- | --- |
| `personal_obligations.data` / `.secret` | devedor, recebedor, data, descrição; IDs, nomes e datas dos pagamentos | valor original e mapa de valores pagos por ID |
| `shared_expenses.data` / `.secret` | metadados existentes da divisão e dos pagamentos | total, partes e mapa de valores pagos por ID |
| `ledger_entries` / `ledger_requests` | classificação de reembolso, direção, conta e metadados existentes | valores, snapshots e fingerprint conforme o adaptador existente |

Divisões antigas cujos pagamentos estavam inteiros no envelope continuam legíveis; na próxima escrita seus metadados são separados dos valores sem perder os vínculos. `PostgresStateStore` e `PostgresLedger` expõem composição de transação apenas entre adaptadores; domínio/casos de uso continuam sem Drizzle/SQL. A exportação integral inclui `personalObligations` separadamente de `sharedExpenses`, sem incluir chaves ou credenciais. Aplique a migration pelo processo operacional de desenvolvimento (`npm run dev:up`); a web não recebe credenciais administrativas.

Critérios desta entrega:

1. Criar ambos os tipos sem mudar as regras de divisão e representar claramente as duas direções do avulso.
2. Pagar parcialmente e quitar o saldo exato, rejeitar excesso (inclusive simultâneo), duplicação ou pessoa/conta de outro tenant e manter os vínculos corretos.
3. Manter valores fora do texto claro, metadados D-36 consultáveis e isolamento RLS nas roles normais.
4. Verificar coleção, detalhes e formulários em celular/tablet/desktop, pt-BR/en, claro/escuro e teclado, com nomes longos e valores extremos.

Validação deste incremento em 04/11/2026:

- 15 testes novos de Acertos passaram em `tests/unit/sharing.test.ts`: criação nas duas direções, validação, idempotência, parcial/quitação, vínculo, proteção contra excesso e preservação das divisões. A suíte unitária geral passou em 320/322 testes; as duas falhas já existem no HEAD, em `administration.test.ts` e `public-home.test.ts`, que esperam `/app/accounts` enquanto o resolvedor retorna `/app`. Não foram alteradas por este incremento.
- 20 testes de integração selecionados passaram em PostgreSQL descartável/Chrome: pendências, ledger, store cifrado e nova jornada de Acertos. Incluem concorrência, rollback de ambas as gravações, RLS web/worker, autorização composta com tenant/capacidade incorretos, conta alheia recusada, saldo de caixa, compatibilidade com pagamentos antigos e exportação. A suíte integral de integração não foi repetida.
- A jornada real de interface criou divisão e avulsos nas duas direções e registrou pagamentos parciais, rejeitando excesso. Coleção, dois formulários de cadastro, formulário de pagamento e dois detalhes geraram 24 capturas em quatro combinações: pt-BR/claro/390, en/escuro/1440, en/claro/768 e pt-BR/escuro/320. Incluem nomes longos, valor extremo, quitação e vínculo opcional com lançamento. Sem estouro horizontal, corte de valores nos campos verificados, erros de página ou violações axe WCAG 2.2 AA. Capturas de celular/tablet/desktop inspecionadas; teclado, foco e Escape verificados. Não houve teste manual com leitor de tela ou aparelhos físicos.
- Lint, TypeScript, equivalência de 2.585 mensagens, formatação, build, links locais/âncoras e `git diff --check` passaram. O ambiente local ativo foi atualizado com `npm run dev:up`; migration terminou com sucesso, web/PostgreSQL/RustFS ficaram saudáveis e `npm run dev:check` passou. Isso não altera os bloqueios operacionais de produção.

## Escolhas de implementação aguardando confirmação

Nenhuma destas foi discutida com o usuário. Cada uma está isolada para ser trocada sem refazer o módulo.

- **Apagar é definitivo na interface.** A linha fica como lápide, mas não há lixeira nem restauração. Um pedido repetido depois de apagar não recria o lançamento.
- **Lançamento novo em período já conciliado é aceito**, e a diferença reaparece na fila de revisão. O registro conferido é protegido; o período, não.
- **Editar um conciliado com confirmação** tira o registro da conciliação, em vez de mantê-lo conferido.
- **Ajuste** é caixa, mas não entra em receita, despesa nem resultado. O mesmo tratamento do reembolso foi confirmado pelo pedido de Acertos em 04/11/2026, descrito abaixo.
- **Regras** preenchem só o que o usuário deixou vazio; vale a de menor prioridade numérica. Uma edição manual tira o lançamento do alcance de novas aplicações.
- **Hipótese de transferência:** mesmo valor, contas diferentes, até 3 dias. **Duplicado:** mesma conta e valor, até 2 dias, com descrição ou favorecido iguais. Nada é associado ou apagado sozinho.
- **Cobrança suspeita:** valor acima de 3 vezes a mediana do mesmo estabelecimento, com pelo menos 4 compras anteriores.
- **Mudança de preço:** diferença acima de 2% entre o último realizado e a série. **Frequência:** intervalo mensal fora de 10 dias do esperado.
- **Câmbio:** BRL é a referência, taxas são informadas à mão e vale a última até a data do movimento, com arredondamento bancário. Movimento sem taxa fica fora dos totais e aparece à parte. A moeda da conta não muda depois de criada.
- **Fatura importada:** crédito na fatura vira estorno sem compra associada. Em cartões o sinal é invertido por padrão, porque faturas costumam listar compras como positivas.
- **Linha importada** se reconhece pelo identificador da origem (FITID) ou por data, valor, descrição e posição entre iguais. Possível duplicado de um lançamento manual fica de fora, salvo se o usuário marcar.
- **Venda** usa custo médio. Declaração de posição posterior prevalece sobre as operações anteriores a ela.
- **Fechamento ou vencimento alterado** vale a partir da fatura atual, salvo escolha na prévia. Faturas anteriores guardam os dias em que foram confirmadas.
- **Agendamento de relatórios** gera a versão quando a área é aberta, pelo mesmo motivo.
- **Limite de lançamentos por tenant** subiu de 1.000 para 20.000, para caber importação de histórico. Toda leitura ainda carrega todos os lançamentos; isso não foi medido com volume alto.

## Desvio da arquitetura registrada

A [arquitetura](arquitetura-tecnica.md) prevê PDF por Playwright/Chromium no worker. Como o worker está fora do foco, o `PdfRenderer` usa um adaptador próprio sem dependências (`src/adapters/pdf/simple-pdf.ts`), só com texto e tabelas nas fontes padrão. Caracteres fora de WinAnsi saem como `?`. O PDF não fica no object storage: é gerado a cada download, a partir da versão guardada. A troca pelo adaptador previsto não mexe nos casos de uso, e continua sendo o caminho quando houver worker.

## Verificação executada em 03/11/2026

- `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run check:messages` (2.501 chaves equivalentes) e `npm run build`: passaram.
- `npm run test`: 269 testes unitários, incluindo parsers de CSV e OFX, divisões, regras, câmbio, parcelamento de fatura, acertos em centavos, notificações, TWR e XIRR contra valores conhecidos, MCP e PDF.
- `npm run test:integration`: 39 testes em PostgreSQL real, com roles distintas e navegador. Cobrem RLS forçada e ausência de `DELETE` nas 19 tabelas novas, valores fora do texto claro, isolamento entre tenants, lápides, conciliação, importação repetida, anexos cifrados, verificação e revogação de tokens, e axe WCAG 2.2 AA nas páginas novas.
- Varredura da aplicação em execução: 42 rotas em 5 combinações de largura (390, 768, 1440), tema e idioma, sem estouro horizontal em nenhuma.

Não foram testados: leitor de tela real, Safari e Firefox, dispositivos físicos, carga com milhares de registros, acesso a partir de outra máquina, e OFX de bancos reais (os arquivos usados são sintéticos).

Limitações conhecidas da verificação:

- O `next dev` ainda reinicia ao chegar perto do limite de heap sob carga atípica, como visitar todas as rotas várias vezes em sequência. O pedido em andamento cai e a página volta ao repetir. Só afeta o modo de desenvolvimento, mas é o modo em que a aplicação roda hoje.
- A regra experimental `label-content-name-mismatch` do axe, fora da suíte oficial, aponta dois casos em que o nome acessível contém o texto principal mas não os detalhes do card: abrir um bloco da visão geral e editar uma categoria.

## O que continua pendente

- Provedores reais: Pluggy, brapi e OpenAI, inclusive a sincronização que preserva edições do usuário e a configuração de IA (RF-22).
- Requisitos de produção: KMS, worker e área de administração completa. Backup e restauração são tratados como operação de infraestrutura/provedor, fora da lista de módulos incompletos da aplicação.
- Limite de requisições por token de API. Precisa existir antes de a API sair do desenvolvimento.
- Código QR na ativação da verificação em duas etapas: a chave é copiada e colada no aplicativo.
- Associar conta manual a conta importada e tratar sobreposição com sincronização bancária, que dependem do Pluggy.
- Logos de bandeiras de cartão: sem procedência validada, a bandeira aparece só em texto (D-38).
