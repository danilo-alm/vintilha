# Exportação integral

Formato do arquivo baixado em `GET /api/export/full` (RF-12). Traz tudo o que está no espaço do usuário, com os valores em claro, para portabilidade e conferência. Quem baixa assume o cuidado com esse arquivo: ele não é cifrado. Não é o backup operacional, que continua pendente ([RF-29](administracao-e-manutencao.md)), e ainda não há importação deste formato.

## Envelope

| Campo | Conteúdo |
| --- | --- |
| `format` | Sempre `vintilha.full-export` |
| `formatVersion` | Inteiro, hoje `1`. Mudança incompatível aumenta o número |
| `generatedAt` | Data e hora ISO 8601 em UTC |
| `currencyReference` | Moeda de apresentação, hoje `BRL` |

## Coleções

Valores monetários são sempre strings decimais exatas, nunca números. `null` significa desconhecido, não zero.

| Campo | Conteúdo |
| --- | --- |
| `accounts`, `balanceReferences` | Contas e saldo de referência com revisões |
| `entries` | Lançamentos com origem, histórico, divisões e estado de conciliação |
| `labels`, `rules`, `savedViews` | Categorias e tags, regras e visões salvas |
| `exchangeRates` | Taxas informadas, com fonte e data |
| `reconciliations`, `reviewDismissals` | Conciliações e hipóteses mantidas pelo usuário |
| `imports`, `batchChanges` | Lotes importados com linhas e causas; edições em lote |
| `attachments` | Referências a anexos: nome, tipo, tamanho e lançamento |
| `cards`, `cardCharges`, `cardObligations` | Cartões, compras e parcelamentos de fatura ou rotativo |
| `budgets`, `envelopes`, `goals`, `recurrences`, `scenarios` | Planejamento |
| `assets`, `positions`, `operations`, `corporateEvents`, `quotes`, `incomes`, `netWorthItems` | Investimentos e patrimônio |
| `sharedExpenses` | Despesas divididas, suas partes e reembolsos vinculados |
| `personalObligations` | Valores avulsos entre pessoas: devedor, recebedor, valor, data, descrição e pagamentos vinculados (04/11/2026) |
| `reportVersions`, `reportSchedules`, `periodClosings` | Relatórios guardados, agendamentos e fechamentos |
| `notificationPreferences` | Preferências de alertas |

## O que fica de fora

Segredos não são dados do usuário: hash de tokens de API, chaves cifradas e registros de identidade não entram. Registros removidos também não. Os arquivos dos anexos não vão no JSON: cada um é baixado em `GET /api/attachments/{id}`.
