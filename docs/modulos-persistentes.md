# Módulos persistentes: saldos, lançamentos, cartões, planejamento e investimentos

Módulos persistentes disponíveis em desenvolvimento e homologação sintética: saldos, lançamentos, cartões, planejamento e investimentos. Produção privada continua bloqueada até o [aceite operacional e de recuperação](entrega-e-aceite.md).

## Cobertura atual

O estado completo de cada fluxo está no [catálogo de requisitos](requisitos-funcionais.md) e em [módulos complementares](modulos-pendencias.md).

| Área | Rotas | Comportamento persistido |
| --- | --- | --- |
| Saldos | `/app/accounts`, `/app/accounts/[id]` | Referência inicial por data, revisões, saldo calculado e tratamento neutro de ausência (D-28/D-37) |
| Lançamentos e organização | `/app/transactions`, `/app/organization` | Receitas, despesas, transferências, categorias/tags, filtros, histórico e exportação CSV |
| Cartões | `/app/cards` | Cartões múltiplos, ciclos explícitos, faturas, parcelas, tarifas, estornos e pagamentos |
| Visão geral | `/app` | Saldos, receitas/despesas/resultado, gráficos, evidências e filtros |
| Orçamentos | `/app/planning/budgets` | Limites, subcategorias, realizado/comprometido/disponível/projetado e carrego |
| Agenda e recorrências | `/app/planning/agenda` | Séries, ocorrências, vínculos com lançamentos, vencimentos e sugestões do histórico |
| Metas e reserva | `/app/planning/goals` | Metas, provisões, reserva por meses essenciais, aportes/retiradas e simulação de prazo |
| Projeções | `/app/planning/projection` | Disponível por data/próximo recebimento, componentes, déficits e cenários sem criar movimentos |
| Investimentos e patrimônio | `/app/investments` | Ativos, posições declaradas, cotações pessoais, proventos, patrimônio e dívidas |

## Arquitetura

Domínio e casos de uso (`src/modules/*`) não conhecem PostgreSQL. Cada módulo define um repositório em `src/adapters/postgres`. Contas persistem metadados não financeiros; lançamentos, saldos, cartões, planejamento e investimentos usam `PostgresStateStore`, com metadados em `data` e valores financeiros em `secret`. AAD vincula tenant, entidade, finalidade, revisão e chave. Remoções de itens usam lápides; roles de runtime não têm `DELETE` nas tabelas financeiras. Escritas passam por `TenantDatabase`, com tenant, autorização e RLS revalidados.

Com D-36, filtros por data rodam no banco e somente os valores das linhas retornadas são decifrados. Algumas telas ainda carregam todo o conjunto do módulo; paginação e capacidade em escala precisam ser avaliadas antes de ampliar os limites de produção. Cada tenant tem uma DEK por finalidade/versão; a chave é aberta no máximo uma vez por processo e janela de cache.

## Política de cifra (D-36)

Somente **valores financeiros** são cifrados. Datas, categorias, tags, tipos, estados, nomes, descrições, apelidos, instituições e demais metadados ficam legíveis. Cada tabela tem `data` (JSONB legível) e, quando há valores, `secret` (envelope AES-GCM só dos campos monetários). Identidade e `tenants` seguem adaptadores e regras próprios.

**Chave por tenant.** Cada tenant tem **uma DEK** (AES-256) para seus valores financeiros, por finalidade e versão (D-30); hoje há uma única finalidade, `values`. A tabela `vintilha.data_keys` guarda `tenant_id`, `id`, `purpose`, `version`, `kek_reference`, `wrapped_key` (a DEK protegida pelo KeyProvider: KMS em produção, arquivo local em desenvolvimento) e `created_at`, com `UNIQUE (tenant_id, purpose, version)`, RLS forçada pela mesma política `tenant_scope` e somente `SELECT`/`INSERT` para as roles de runtime (nada é alterado ou apagado). A versão mais nova é a atual e cifra os valores novos; versões antigas continuam legíveis. A primeira escrita cria a v1 de forma segura contra concorrência (`INSERT ... ON CONFLICT DO NOTHING` e releitura).

O envelope `secret` usa o formato 2: `{format: 2, algorithm, keyId, nonce, tag, ciphertext}`, sem DEK embutida. Nonce aleatório de 96 bits por valor; AAD com tenant, entidade, finalidade da coleção, versão do registro, ID/finalidade/versão da chave. O wrap da DEK tem AAD próprio (tenant, finalidade, versão, ID), então uma linha de chave copiada para outro tenant não abre. A chave é resolvida dentro da transação de `TenantDatabase.run` (contexto RLS e autorização revalidados) no máximo uma vez por leitura/alteração; depois, cada valor é cifrado/decifrado localmente.

Cache: DEKs em claro só na memória do processo, por `(tenant, id da chave)`, por até 5 minutos (`KEY_CACHE_TTL_MS`) e no máximo 1.000 entradas (`KEY_CACHE_MAX_ENTRIES`); a mais antiga sai primeiro e o buffer é zerado ao sair (sem promessa de apagamento perfeito). Acerto no cache não chama KMS nem banco. `TenantKeys.clear()` esvazia o cache (resposta a incidente). Sem chave disponível a operação falha (`Protection unavailable`) e a transação é desfeita; não há fallback em claro.

Rotação: `TenantKeys.rotate` cria a versão N+1 e a torna atual; os valores antigos não são recifrados. Com nonce aleatório, o limite conservador é 2³² cifragens por chave (NIST SP 800-38D), muito acima do uso de um tenant pessoal; não há contador automático. Ainda não há comando/política de rotação periódica nem recifragem dos valores antigos: decisão pendente. Registros de identidade continuam no formato 1 (DEK por revisão), descrito na [fundação persistente](fundacao-persistente.md#cifra-e-chaves).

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
| `networth_items` | valor, valor original, histórico | tipo, nome, data do valor |

Leitura: o filtro por período do ledger roda em SQL (`readLedger(contexto, {from, to})`) e só decifra o valor das linhas retornadas. Contagens, relações entre registros e o conteúdo não monetário ficam visíveis a quem acessar o banco; isso é intencional em D-36.

## Escolhas de implementação confirmadas

As escolhas abaixo marcadas como (D-35) estão confirmadas: centavo residual, dia de fechamento, estornos e dias úteis. As demais são decisões de implementação ainda sem confirmação explícita. Cada uma está isolada para ser trocada sem refazer o módulo.

- (D-35) **Centavo residual das parcelas:** fica nas primeiras parcelas, um centavo cada (R$ 100,00 em três: 33,34 + 33,33 + 33,33). Função `splitInstallments` em `modules/cards/domain/card.ts`.
- (D-35) **Dia de fechamento:** compra até o dia de fechamento, inclusive, é sugerida para a fatura daquele mês; depois, para a seguinte. É apenas sugestão: o ciclo é escolhido e guardado explicitamente em cada lançamento. Meses curtos usam o último dia. O vencimento cai no mês do ciclo se o dia de vencimento for posterior ao de fechamento; caso contrário, no mês seguinte.
- (D-35) **Estornos:** reduzem a fatura do ciclo em que o crédito é lançado, ficam ligados à compra (limite: o total ainda não estornado) e não alteram retroativamente o consumo da data original. Em orçamentos, herdam a categoria da compra.
- **Pagamento de fatura:** é um lançamento de despesa marcado `cardPayment`; entra no saldo da conta e nos totais como saída de caixa classificada com as transferências, nunca como despesa de consumo. Pagamentos não podem exceder o total da fatura do ciclo.
- **Limite do cartão:** exibido como estimativa local (faturas não pagas + parcelas futuras conhecidas), identificada e separada do limite informado pelo emissor.
- (D-35) **Dias úteis:** fins de semana, feriados nacionais fixos, Carnaval, Sexta-feira Santa e Corpus Christi. Feriados estaduais/municipais não são considerados.
- **Sugestão de recorrência:** pelo menos três lançamentos efetivados da mesma origem/conta, com intervalo de 26 a 35 dias e variação de valor até 10%.
- **Disponível para gastar:** desconta reservas por padrão (opção para ignorá-las), conta cartões apenas por faturas a vencer e ignora limite e cheque especial.
- **Patrimônio:** conta de investimento com posições detalhadas usa o valor das posições e não soma o saldo da conta; cotação ausente deixa o ativo fora do total, sinalizado; dívida de cartão são as faturas conhecidas e não pagas.
- **Quantidade e preço:** quantidades até 8 casas, preços até 6, totais em centavos; valor derivado de provento por unidade usa arredondamento bancário a duas casas e preserva o número exato; unidade derivada do total tem 8 casas.

As migrations e testes de persistência/RLS são descritos na [fundação persistente](fundacao-persistente.md) e no [worker](worker.md). Regras atuais de navegação e acessibilidade estão em [design da interface](redesign-interface.md) e [I18n/responsividade](interface-i18n.md).

## Open Finance sintético — 07/11/2026

RF-16/RF-17 têm integração Polp API v2/Celcoin exclusivamente sandbox: consentimento explícito, prévia com cobertura/estimativas/conflitos, associação/criação de destinos, confirmação, resultado, sync e revogação. `open_finance_connections` aplica RLS/cascata e cifra os valores de snapshots/checkpoints. Os casos internos de contas, ledger, cartões e investimentos registram os dados selecionados; correções e remoções locais prevalecem nas repetições. O worker sincroniza somente consentimentos confirmados e confirma a revogação das referências operacionais deixadas por uma exclusão de tenant.

Produção real, reautorização bancária e webhooks públicos permanecem bloqueados; a cobertura conservadora e os campos/eventos encaminhados para revisão estão em [Open Finance](open-finance.md). Sandbox fictício não comprova cobertura nem autenticação bancária real.
