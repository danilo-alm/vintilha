# Módulos persistentes: saldos, lançamentos, cartões, planejamento e investimentos

O que está implementado nos módulos centrais, o mapa do que é cifrado e as escolhas de cálculo. Os outros módulos estão em [módulos complementares](modulos-pendencias.md); o requisito completo, em [requisitos funcionais](requisitos-funcionais.md). Dados reais, só na instalação do dono (D-69); abrir a outras pessoas depende do [aceite](entrega-e-aceite.md).

## Cobertura atual

| Área | Rotas | Comportamento persistido |
| --- | --- | --- |
| Saldos | `/app/accounts`, `/app/accounts/[id]` | Saldo inicial por data, revisões, saldo calculado e tratamento neutro de ausência (D-28/D-37); conta de investimento em reais vale as posições que guarda (`withPositions`), e o que está sem cotação é avisado, não somado como zero |
| Lançamentos e organização | `/app/transactions`, `/app/organization` | Receitas, despesas, transferências, categorias/tags, filtros, histórico e exportação CSV; categoria e tag levam aos seus registros em qualquer tela, e as compras de cartão da categoria ficam em `/app/cards/[id]?category=` |
| Cartões | `/app/cards` | Cartões múltiplos, ciclos explícitos, faturas, parcelas, tarifas, estornos e pagamentos |
| Visão geral | `/app` | Saldos, receitas/despesas/resultado, gráficos, evidências e filtros |
| Limites | `/app/planning/budgets` | Limites, subcategorias, realizado/comprometido/disponível/projetado e carrego |
| Agenda e recorrências | `/app/planning/agenda` | Séries, ocorrências, vínculos com lançamentos e vencimentos; as sugestões do histórico ficam em `/app/review` |
| Metas e reserva | `/app/planning/goals` | Metas, contas anuais, reserva por meses essenciais, aportes/retiradas e simulação de prazo |
| Projeções | `/app/planning/projection` | Disponível por data/próximo recebimento, componentes, déficits e cenários sem criar movimentos |
| Investimentos e patrimônio | `/app/investments` | Ativos, posições declaradas, cotações pessoais, proventos, patrimônio e dívidas |

## Persistência

Cada módulo tem repositório em `src/adapters/postgres`. Lançamentos, saldos, cartões, planejamento e investimentos usam `PostgresStateStore`: metadados em `data` (JSONB legível) e valores em `secret` (envelope AES-GCM). Contas têm adaptador próprio. Remoção grava uma lápide; a role de runtime não tem `DELETE` nas tabelas financeiras. Toda escrita passa por `TenantDatabase` ([RLS](rls.md)).

O filtro por período do ledger roda em SQL (`readLedger(contexto, {from, to})`) e só decifra as linhas retornadas. Algumas telas ainda carregam o módulo inteiro: avalie paginação antes de ampliar os limites.

### Carga parcial na escrita

Toda escrita pega a trava da pessoa e do módulo. Depois disso, o que é aberto depende do comando:

- **Com declaração** (`LedgerNeeds`, em `transactions/commands/needs.ts`): `PostgresLedger` traduz a declaração em SQL sobre colunas legíveis e abre só aquelas linhas. O comando recebe um estado protegido (`partial-state.ts`), em que ler coleção, campo ou tamanho não declarado dá erro e desfaz a transação. O limite de lançamentos vem de uma contagem no banco.
- **Sem declaração**: o módulo inteiro. É o caso de restaurar lançamento, aplicar regra ao histórico, importar extrato ou fatura, reprocessar importação, Open Finance, cartões, planejamento e investimentos.

Linhas novas de uma coleção são gravadas em blocos de até 500. O teste "every command of a scenario across modules" compara cada comando com o mesmo comando sobre o estado inteiro: comando novo com declaração entra nele.

## Desfazer a remoção de um lançamento

`POST /api/ledger/entries/[id]/restore`, com a versão que foi apagada, devolve o mesmo registro (`restoreEntry` em `transactions/commands/ledger.ts`). O caso de uso exige `ledger:write` e procura a lápide só no tenant da sessão: ID de outro espaço responde `notFound`.

- Voltam juntos divisões, etiquetas, as duas pontas da transferência, origem, conciliação ainda fechada, vínculo com a edição em lote e os anexos que saíram no mesmo ato. Anexo apagado antes, sozinho, não volta, porque o arquivo dele já não existe.
- Recorrência, acerto e provento apontam para o lançamento por ID e não são alterados pela remoção, então voltam a encontrá-lo.
- O registro volta duas versões à frente da apagada, porque a remoção ocupou a seguinte no [registro de mudanças](sincronizacao-por-entidades.md). Pedido repetido devolve o registro já restaurado; outra versão é conflito.
- Nada volta pela metade. É conflito quando a categoria ou etiqueta deixou de existir, a mesma linha foi importada de novo, a fatura recebeu outro pagamento depois ou a conciliação ganhou outro ajuste.
- `PostgresStateStore.change` aceita `removed`, que carrega lápides para a mudança; só o comando decide o que reviver.

## Política de cifra (D-36)

Só **valores financeiros** são cifrados. Datas, categorias, tags, tipos, estados, nomes, descrições, apelidos, instituições, contagens e relações ficam legíveis a quem acessa o banco, de propósito. Formato do envelope, chaves, cache e rotação: [criptografia e chaves](criptografia-e-chaves.md). Identidade: [segurança](seguranca-multitenant.md#o-que-é-protegido).

A fonte do que cada coleção cifra é o campo `secret` em `src/adapters/postgres/collection-specs.ts`; esta tabela resume as principais. Tabelas de [Open Finance](open-finance.md#mapeamento-físico-e-fronteiras), [worker e PDFs](worker.md#persistência) e [e-mail](email-transacional.md#persistência-e-o-que-fica-guardado) estão nos seus documentos.

| Tabela | Cifrado (`secret`) | Legível |
| --- | --- | --- |
| `accounts`, `account_requests` | — | tudo: apelido, instituição, tipo, favorito, arquivo |
| `data_keys` | — (guarda só a DEK protegida pela KEK) | tenant, finalidade, versão, referência da KEK, data de criação |
| `ledger_entries` | valor (`amount`), histórico e origem (repetem valores) | tipo, conta, datas, descrição, favorecido, notas, categoria, tags, estado, pagamento de cartão. Colunas geradas `entry_date`/`dest_date` indexadas para filtrar por período em SQL |
| `ledger_labels` | — | categorias e tags |
| `ledger_requests` | impressão digital do pedido (contém o valor) | vínculo com o lançamento |
| `balance_references` | saldo e revisões anteriores | data, observação, data de registro |
| `cards`, `card_charges` | limite informado; valor da compra/parcela | apelido, final, produto, fechamento, vencimento, datas, descrição, ciclo, categoria, parcelas |
| `planning_budgets` | limite | nome, categoria, mês, base de cartão |
| `planning_goals` | alvo, base essencial manual, aportes | nome, tipo, prazo, prioridade, conta |
| `planning_recurrences` | valor e exceções de valor | nome, periodicidade, datas, conta, categoria, vínculos |
| `planning_scenarios`, `planning_dismissals` | ajustes (valores); assinatura da sugestão | nome, horizonte; chave da sugestão |
| `invest_assets`, `invest_quotes` | — | ativos e cotações de mercado (preço público) |
| `vintilha_market.quotes`, `daily_prices`, `lookups` (schema próprio, sem tenant) | — | cache compartilhado de dados públicos da brapi; ver [dados de mercado](dados-de-mercado.md#persistência-e-isolamento) |
| `invest_declarations` | quantidade, custo, revisões | conta, ativo, data, motivo |
| `invest_incomes` | valor unitário, total, quantidade elegível | tipo, datas, situação, conta |
| `open_finance_keys` | Client ID e segredo do Pluggy | final do Client ID, datas de gravação e de recusa |
| `open_finance_connections` | saldos, valores, preços, quantidades e custos da prévia | banco, ID no Pluggy, estados, datas, descrições, vínculos locais |
| `networth_items` | valor, valor original, histórico | tipo, nome, data do valor |
| `sync_changes`, `sync_cursors` | — (nenhum valor financeiro) | registro de mudanças da [sincronização por entidades](sincronizacao-por-entidades.md): sequência, coleção lógica, ID da entidade, versão, operação (`upsert`/`delete`) e instante; cursor por tenant. RLS forçada, cascata do tenant; runtime com `SELECT`/`INSERT` (e `UPDATE` só no cursor), sem `DELETE` |

## Escolhas de cálculo

As marcadas com (D-35) foram confirmadas pelo dono. As demais são **provisórias**: valem hoje e estão isoladas para serem trocadas sem refazer o módulo.

- (D-35) **Centavo residual das parcelas:** fica nas primeiras parcelas, um centavo cada (R$ 100,00 em três: 33,34 + 33,33 + 33,33). Função `splitInstallments` em `modules/cards/domain/card.ts`.
- (D-35) **Dia de fechamento:** compra até o dia de fechamento, inclusive, é sugerida para a fatura daquele mês; depois, para a seguinte. É apenas sugestão: o ciclo é escolhido e guardado explicitamente em cada lançamento. Meses curtos usam o último dia. O vencimento cai no mês do ciclo se o dia de vencimento for posterior ao de fechamento; caso contrário, no mês seguinte.
- (D-35) **Estornos:** reduzem a fatura do ciclo em que o crédito é lançado, ficam ligados à compra (limite: o total ainda não estornado) e não alteram retroativamente o consumo da data original. Em orçamentos, herdam a categoria da compra.
- (D-79) **Parcelas avulsas:** `inferInstallmentGroups` roda ao fim de cada importação de cartão (arquivo ou Open Finance). Junta compras do mesmo cartão com o mesmo estabelecimento e total de parcelas, números distintos, valores a até um centavo e faturas que levam ao mesmo mês da parcela 1; parcela nova entra no grupo das irmãs. O que não fecha nisso continua como sugestão. `planLink` guarda `inferred` (automático) ou `refused` (a pessoa desfez: nem as próximas parcelas se juntam sozinhas); sem ele, foi a pessoa que agrupou. Grupo automático não conta como trabalho da pessoa: compra em aberto cancelada pelo banco sai do mesmo jeito, e o grupo se desfaz se deixar de fechar.
- **Pagamento de fatura:** é um lançamento de despesa marcado `cardPayment`; entra no saldo da conta e nos totais como saída de caixa classificada com as transferências, nunca como despesa de consumo. Pagamentos não podem exceder o total da fatura do ciclo.
- **Pagar ocorrência prevista:** cria o lançamento e o vínculo juntos. Repetir a mesma requisição devolve o mesmo lançamento; outra requisição para a mesma data é conflito, até o lançamento ser removido.
- **Limite do cartão:** exibido como estimativa local (faturas não pagas + parcelas futuras conhecidas), identificada e separada do limite informado pelo emissor.
- (D-35) **Dias úteis:** fins de semana, feriados nacionais fixos, Carnaval, Sexta-feira Santa e Corpus Christi. Feriados estaduais/municipais não são considerados.
- **Sugestão de recorrência:** pelo menos três lançamentos efetivados da mesma origem/conta, com intervalo de 26 a 35 dias e variação de valor até 10%.
- **Disponível para gastar:** desconta reservas por padrão (opção para ignorá-las), conta cartões apenas por faturas a vencer e ignora limite e cheque especial.
- **Livre para gastar:** `freeToSpend` (`planning/domain/projection.ts`) reutiliza `projectCash` e aparece na visão geral; o valor por dia é arredondado para baixo. Poupança e investimentos ficam de fora. A regra completa está em [RF-07](requisitos-funcionais.md#rf-07--orçamentos-e-provisões).
- **Período de comparação:** `previousPeriod` (`planning/domain/calendar.ts`) vale para a visão geral e os relatórios. Mês em andamento compara os mesmos dias; mês completo compara o mês anterior inteiro.
- **Saldo de hoje e datas futuras:** o saldo mostrado conta os movimentos até hoje. O que tem data futura entra na projeção, na data dele.
- **Gastou, no Início:** compara contas e cartões com os mesmos dias do período de referência (`month.spentChange`); sem gasto anterior, não há comparação.
- **Fatura inicial do cartão:** o cadastro aceita o que a fatura atual já tem (`openInvoice`). `createCardWithInvoice` cria uma única compra, com a data de hoje e sem categoria, na mesma transação; ela conta como gasto do mês até ser categorizada ou corrigida.
- **Nome sugerido:** conta ou cartão com nome já usado recebe o tipo da conta ou um número (`freeName`).
- **Categorias rápidas:** receita oferece as categorias de receita do conjunto inicial (`income` em `starter-labels.ts`) e as já usadas em receitas; despesa não oferece as de receita.
- **Sobra de cada conta:** Metas mostra, em “Onde está esse dinheiro”, uma vez por conta, quanto ela tem e ainda não está em nenhuma meta, em reais. Sem saldo ou cotação, a linha não aparece.
- **Primeiros passos:** a criação da conta aceita o saldo de hoje, registrado como saldo inicial (D-28). `POST /api/ledger/labels/starter` cria um conjunto de categorias comuns no idioma da pessoa, sem repetir as que já existem.
- **Resultado total dos investimentos:** ganho ou perda das posições atuais, resultado das vendas e proventos recebidos; ausente quando falta custo ou cotação.
- **Patrimônio:** conta de investimento com posições detalhadas usa o valor das posições e não soma o saldo da conta; cotação ausente deixa o ativo fora do total, sinalizado; dívida de cartão são as faturas conhecidas e não pagas.
- **Quantidade e preço:** quantidades até 8 casas, preços até 6, totais em centavos; valor derivado de provento por unidade usa arredondamento bancário a duas casas e preserva o número exato; unidade derivada do total tem 8 casas.
