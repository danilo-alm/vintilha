# Módulos persistentes: saldos, lançamentos, cartões, planejamento e investimentos

Entrega de 02/11/2026, apenas para **desenvolvimento com dados inventados**. Complementa a [fundação persistente](fundacao-persistente.md) (identidade, contas, RLS, envelope). Não libera dados privados reais em produção: continuam pendentes o aceite operacional, a recuperação, o IAM/KMS real, o worker, os arquivos/anexos e as integrações externas. Nenhuma integração, cobrança ou serviço externo foi criado.

## Onde estava a interface removida

Os protótipos `/demo` e `/sandbox` foram removidos no commit `fbd5dcf` ("adiciona base persistente e infraestrutura local"). Para consultar a interface gráfica antiga: `git show 9ebba1a:src/app/sandbox/page.tsx`, `git show 9ebba1a:src/app/demo/page.tsx` ou `git checkout 9ebba1a -- src/app/sandbox src/app/demo` em um diretório de trabalho separado (último commit com as duas jornadas). Os componentes de lançamentos, gráficos, exportação e organização desse commit foram reaproveitados nesta entrega e adaptados às rotas `/app/*` e aos casos de uso persistentes.

## O que existe

| Área | Rotas | Entregue | Ainda pendente (continua no escopo) |
| --- | --- | --- | --- |
| Saldos (RF-01/06, D-28) | `/app/accounts`, `/app/accounts/[id]` | Referência de saldo por conta com data (saldo imediatamente anterior aos movimentos do dia), revisões preservadas, saldo calculado; sem referência, zero neutro na tela (D-37) e fora dos totais, movimentos anteriores sinalizados para revisão | Conciliação com saldo bancário, ordenação manual, identificador mascarado |
| Lançamentos (RF-02/03) | `/app/transactions`, `/app/organization` | Receitas, despesas, transferências com duas pontas, categorias/subcategorias/tags com ícone, histórico e origem preservados nos dados (sem tela de consulta, D-40), evidências por indicador, gráficos, filtros e CSV, idempotência por chave | Divisão, edição em lote, regras, anexos, ajustes/reembolsos, importação CSV/OFX, conciliação (RF-04) |
| Cartões (RF-05) | `/app/cards` | Vários cartões, ciclos explícitos, faturas, parcelas, tarifas/juros/IOF, estorno total/parcial, pagamento como saída de caixa, três bases separadas, limite estimado | Importação, parcelamento de fatura, rotativo, revisão de ciclos históricos, parcelas isoladas associadas por inferência revisável |
| Visão geral (RF-06) | `/app` | Saldo das contas, receitas/despesas/resultado, gráficos e evidências, filtros | Comparação de período, faturas e patrimônio na visão geral |
| Orçamentos (RF-07) | `/app/planning/budgets` | Limite geral/por categoria, subcategorias sem duplicar, realizado × comprometido × disponível × projetado, carrego de saldo, base de cartão | Envelopes |
| Agenda e recorrências (RF-08) | `/app/planning/agenda` | Séries (dia/semana/mês/ano), pular/alterar uma ocorrência, alterar a série futura, vínculo com o lançamento realizado, sugestões do histórico, vencimentos e fechamentos de cartão, dias úteis bancários | Mudança de preço/frequência, assinaturas semelhantes, notificações (RF-15) |
| Metas e reserva (RF-09) | `/app/planning/goals` | Metas, provisões anuais, reserva de emergência por meses de despesas essenciais, aportes/retiradas idempotentes, sobrealocação por conta, impacto de adiar/antecipar | — |
| Projeções (RF-10) | `/app/planning/projection` | Disponível até uma data/próximo recebimento com componentes e déficit, cenários salvos sem criar movimentos | Sazonalidade e extrapolação do histórico (não prometidas) |
| Investimentos e patrimônio (RF-11) | `/app/investments` | Ativos, posições declaradas por data efetiva com revisões, cotações manuais datadas, proventos por unidade/total, patrimônio e dívidas sem dupla contagem | Busca de ativos e eventos do provedor (a cotação de mercado da brapi existe desde 05/11/2026, ver [dados de mercado](dados-de-mercado.md)), operações com custos, eventos corporativos, rentabilidade (TWR/XIRR), importação, custódia automática |

Os módulos RF-04, 12 (importação/portabilidade/PDF), 13 (acertos), 14 (multimoeda), 15, 16–22 e 27–30 não foram implementados nesta entrega. A coluna "Ainda pendente" descreve aquele momento: boa parte foi entregue em seguida, nas [pendências implementadas](modulos-pendencias.md).

## Arquitetura

Domínio e casos de uso (`src/modules/*`) não conhecem PostgreSQL. Cada módulo define uma interface de repositório e o adaptador fica em `src/adapters/postgres`. Contas têm adaptador próprio (sem cifra); lançamentos, saldos, cartões, planejamento e investimentos usam `PostgresStateStore`, que grava os campos legíveis em `data` e os valores em `secret`, cifrados com a DEK do tenant (ver [política de cifra](#política-de-cifra-d-36)); o AAD vincula tenant, entidade, finalidade da coleção, versão do registro e chave, a versão é incrementada no commit, nada é apagado fisicamente (as roles de runtime não têm `DELETE`; remoções são [lápides](modulos-pendencias.md#persistência)) e todas as escritas de um tenant são serializadas por trava consultiva. Permissões por capacidade (`balances:*`, `cards:*`, `planning:*`, `investments:*`) passam pelo mesmo `TenantDatabase` (contexto de tenant, RLS e verificação da role).

Com D-36 os filtros por data rodam no banco e só os valores das linhas lidas são decifrados. Ainda há limites de capacidade por tenant (por exemplo 1.000 lançamentos) e várias telas leem todos os valores de um módulo. Desde a migration `0008` a cifra não chama o KMS por registro: cada tenant tem uma DEK por finalidade/versão (D-30), aberta no máximo uma vez por processo e janela de cache; decifrar uma tela inteira é só AES-GCM local.

## Política de cifra (D-36)

Somente **valores financeiros** são cifrados. Datas, categorias, tags, tipos, estados, nomes, descrições, apelidos, instituições e demais metadados ficam legíveis. Cada tabela tem `data` (JSONB legível) e, quando há valores, `secret` (envelope AES-GCM só dos campos monetários). A migration `0007` recriou as tabelas financeiras com esse formato (dados de desenvolvimento apagados, como autorizado); identidade e `tenants` não mudaram.

**Chave por tenant (02/11/2026, migration `0008`).** Cada tenant tem **uma DEK** (AES-256) para seus valores financeiros, por finalidade e versão (D-30); hoje há uma única finalidade, `values`. A tabela `vintilha.data_keys` guarda `tenant_id`, `id`, `purpose`, `version`, `kek_reference`, `wrapped_key` (a DEK protegida pelo KeyProvider: KMS em produção, arquivo local em desenvolvimento) e `created_at`, com `UNIQUE (tenant_id, purpose, version)`, RLS forçada pela mesma política `tenant_scope` e somente `SELECT`/`INSERT` para as roles de runtime (nada é alterado ou apagado). A versão mais nova é a atual e cifra os valores novos; versões antigas continuam legíveis. A primeira escrita cria a v1 de forma segura contra concorrência (`INSERT ... ON CONFLICT DO NOTHING` e releitura).

O envelope `secret` passou ao formato 2: `{format: 2, algorithm, keyId, nonce, tag, ciphertext}`, sem DEK embutida. Nonce aleatório de 96 bits por valor; AAD com tenant, entidade, finalidade da coleção, versão do registro, ID/finalidade/versão da chave. O wrap da DEK tem AAD próprio (tenant, finalidade, versão, ID), então uma linha de chave copiada para outro tenant não abre. A chave é resolvida dentro da transação de `TenantDatabase.run` (contexto RLS e autorização revalidados) no máximo uma vez por leitura/alteração; depois, cada valor é cifrado/decifrado localmente.

Cache: DEKs em claro só na memória do processo, por `(tenant, id da chave)`, por até 5 minutos (`KEY_CACHE_TTL_MS`) e no máximo 1.000 entradas (`KEY_CACHE_MAX_ENTRIES`); a mais antiga sai primeiro e o buffer é zerado ao sair (sem promessa de apagamento perfeito). Acerto no cache não chama KMS nem banco. `TenantKeys.clear()` esvazia o cache (resposta a incidente). Sem chave disponível a operação falha (`Protection unavailable`) e a transação é desfeita; não há fallback em claro.

Rotação: `TenantKeys.rotate` cria a versão N+1 e a torna atual; os valores antigos não são recifrados. Com nonce aleatório, o limite conservador é 2³² cifragens por chave (NIST SP 800-38D), muito acima do uso de um tenant pessoal; não há contador automático. Ainda não há comando/política de rotação periódica nem recifragem dos valores antigos: decisão pendente. A `0008` apagou (TRUNCATE) os valores de desenvolvimento cifrados no formato anterior; contas, rótulos, ativos, cotações, identidade e `tenants` foram mantidos. Registros de identidade continuam no formato 1 (DEK por revisão), descrito na [fundação persistente](fundacao-persistente.md#formato-criptográfico-e-limites).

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

O usuário confirmou em 02/11/2026 as quatro escolhas abaixo marcadas como (D-35): centavo residual, dia de fechamento, estornos e dias úteis. As demais são decisões de implementação ainda sem confirmação explícita. Cada uma está isolada para ser trocada sem refazer o módulo.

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

## Verificação executada em 02/11/2026

- `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run check:messages` (823 chaves equivalentes pt-BR/en) e `npm run build`: passaram.
- `npm run test`: 115 testes unitários, incluindo o oráculo independente de centavos, ciclos/vencimentos, parcelas, estornos, pagamento parcial e idempotente, orçamento com subcategorias e carrego, recorrências e calendário bancário, metas, projeção, cenários, carteira, proventos e patrimônio.
- `npm run test:integration` (PostgreSQL temporário, roles distintas, Next temporário, Chrome): 17 testes. Cobrem as sete migrations aplicadas repetidamente, valores financeiros ausentes em claro (e metadados legíveis, como D-36 define), filtro de período em SQL, isolamento entre tenants, `DELETE` negado, cópia de ciphertext rejeitada e uma jornada de navegador em formulários reais (saldo, cartão e compra parcelada, meta, ativo). Em seguida, 14 páginas em pt-BR/en, tema claro/escuro e 360/1440 px são percorridas com axe WCAG 2.2 AA e verificação de overflow.
- `npm run dev:up` e `npm run dev:check` no ambiente local: sete migrations aplicadas, todas as 19 tabelas com RLS forçada e a verificação do ambiente atualizada para exigir exatamente esse conjunto.

Atualização da chave por tenant (02/11/2026): `npm run test` com 121 testes (6 novos de `TenantKeys`: uma DEK por tenant, cache sem chamadas ao provedor, TTL/limite, rotação, vínculos de tenant/registro/chave e falha fechada) e `npm run test:integration` com 22 testes (oito migrations; 5 novos: uma linha de chave por tenant mesmo com primeira escrita concorrente entre web e worker, zero `unwrap` adicional com cache, rotação para v2 com valores antigos legíveis, tabela com RLS forçada, sem `UPDATE`/`DELETE`/`TRUNCATE` e invisível a outro tenant, e rollback sem fallback quando o provedor falha). `dev:up`/`dev:check` aplicaram a `0008` e exigem as 20 tabelas com RLS forçada.

Não foram testados: leitor de tela real, Safari/Firefox, dispositivos físicos, carga com milhares de registros, custo de KMS em produção nem concorrência entre muitos usuários. As suítes Playwright antigas (`tests/e2e` e `playwright.config.ts`), que só cobriam a demo/sandbox removida, foram apagadas a pedido do usuário; o histórico Git as preserva (por exemplo em `9ebba1a`). A cobertura de navegador atual está no teste de integração.

## Navegação e feedback (02/11/2026)

A aparência atual está em [redesign da interface](redesign-interface.md): item ativo em tom suave, barra superior compacta e esqueletos com a anatomia da página.

- **Navegação por área:** sidebar persistente quando a tela comporta a navegação desktop; em telas estreitas, menu fechado por padrão com acionador no canto superior esquerdo. Ao abrir, um drawer usa a largura necessária para uma boa leitura e mostra os módulos sob os mesmos títulos e agrupamentos do desktop. A navegação inferior foi removida.
- **Barra superior** só com ícones: ocultar valores, idioma (menu), tema (menu) e conta (espaço, catálogo de módulos, sair). Menus acessíveis por teclado (setas, Esc, retorno de foco).
- **Feedback de carregamento:** barra de progresso no topo e cursor ocupado ao clicar em qualquer link interno, ícone do item de menu vira ícone giratório enquanto a rota carrega e esqueleto na página (`loading.tsx`). O login permanece em estado "Entrando…" até a página nova abrir; antes o formulário voltava ao normal enquanto o servidor preparava a tela, dando a impressão de que o primeiro login falhara.
