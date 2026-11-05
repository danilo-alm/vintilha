# Evolução para o produto persistente

Inventário inicial de 02/11/2026, anterior à fundação persistente. **Atualização:** a pedido do usuário, `/demo`, `/sandbox`, `/api/sandbox`, seus fixtures e a interface foram removidos; a aplicação atual usa `/login` e `/app/accounts`. As linhas abaixo registram a avaliação anterior e não representam rotas disponíveis.

Atualização posterior em 02/11/2026: [saldos (C1), lançamentos persistentes e CSV, cartões (C3 parcial), planejamento (C4) e investimentos manuais (C5 parcial)](modulos-persistentes.md) foram implementados em desenvolvimento; o mapa abaixo continua sendo o inventário anterior a essas mudanças.

Este registro acompanha o [plano](plano-implementacao.md), o [aceite](entrega-e-aceite.md) e D-01 a D-34. Ciclos não reduzem o escopo. Propostas abaixo não são decisões do usuário.

Resultado deste ciclo: [fundação persistente](fundacao-persistente.md), com login/MFA, contas cifradas, migrations/RLS, fluxo de navegador e ferramentas operacionais. O usuário delegou a seleção criptográfica, autorizou RLS e aprovou a [classificação de identidade revisada](classificacao-autenticacao.md), **com e-mail legível**, substituindo a proposta B-auth original abaixo. Infraestrutura de demonstração removida. Produção privada e demais módulos continuam pendentes; o mapa a seguir é o inventário anterior às alterações, não a alegação de estado atual completo.

## Mapa requisito → código → lacuna → ciclo → aceite

| RF | Código atual | Lacuna / ciclo | Evidência exigida |
| --- | --- | --- | --- |
| 01 | `modules/accounts`, repositório sintético | B: persistência; C1: referência inicial e saldo | D-28, revisão retroativa, versões, arquivo preserva histórico |
| 02 | `modules/transactions`, organização | B; C2: divisão, regras, lote, anexos | Soma exata, correções preservadas, objetos privados |
| 03 | Duas pontas vinculadas no ledger | C3: pagamentos de cartão e associação importada | Consumo/caixa separados, sem dupla contagem |
| 04 | Revisões manuais no ledger | C3: conciliação e fila | Diferenças explicadas, pendência efetivada uma vez |
| 05 | Fixtures na demo | C3: cartões, ciclos, parcelas, estornos | R$ 100/3 soma R$ 100; bases separadas |
| 06 | Gráficos calculados dos movimentos conhecidos | C1/C3/C4: saldo e módulos dependentes | Evidências e cobertura por indicador |
| 07 | Requisito | C4: orçamento/provisões | Reserva não duplica consumo |
| 08 | Requisito | C4: recorrências/agenda | Ocorrência prevista e efetivada conciliadas |
| 09 | Requisito | C4: metas/reserva | Sem sobrealocação silenciosa |
| 10 | Requisito | C4: projeções/cenários | Premissas, ausência de base, cenário sem movimento real |
| 11 | Preparação explícita | C5: investimentos/patrimônio/dívidas | Quantidade datada, provento com base de direito, métricas ausentes honestas |
| 12 | CSV do recorte | C2/C6: CSV/OFX, portabilidade/PDF | Prévia, reprocessamento idempotente, restauração das relações |
| 13 | Isolamento sintético | B: titularidade exclusiva; C4: acertos pessoais | Dois usuários, sem convite/impersonação/acesso financeiro do admin |
| 14 | BRL exato no ledger | C5: câmbio/multimoeda | Original preservado; taxa, fonte e data |
| 15 | Requisito | C4/C7: central/preferências | Problema inalterado sem alertas repetidos |
| 16 | Requisito | C7: Meu Pluggy + API | Duas instituições autorizadas; condições atuais |
| 17 | Requisito | C2/C7: ingestão/sincronização | Vazio/parcial/reconexão preservam histórico e edições |
| 18 | Requisito | C8: organização assistida | Regra confirmada precede sugestão |
| 19 | Requisito | C8: chat autorizado | Evidências, sem acesso cruzado ou SQL livre |
| 20 | Requisito | C4/C8: regras, cenários e narrativa | Cálculo determinístico; hipóteses identificadas |
| 21 | Requisito | C6: relatório versionado e PDF | Funciona sem IA; arquivo cifrado e worker |
| 22 | Requisito | C8: OpenAI/AIConnector | Opt-in, limites, chave só no servidor, falha independente |
| 23 | AppShell e páginas por área | Transversal a cada ciclo | Jornada completa nas três classes de tela |
| 24 | Privacidade visual, teclado, axe parcial | Transversal | Erros/foco, temas, reflow, valores ocultos |
| 25 | next-intl pt-BR/en | Transversal | Paridade de chaves e jornadas; regra independente do idioma |
| 26 | Catálogo e fallback textual | C3/C7: marcas/produtos validados | Instituições equivalentes; fallback sem rede |
| 27 | Docker/Compose web | B/C7: dados, worker, operação | Recriar processos preserva dados; runtime sem privilégio |
| 28 | Autorização sintética | B: Better Auth, RLS, envelope, administração | IDs cruzados, chaves indisponíveis, inspeção em repouso |
| 29 | Requisito | B/C6: backup/restauração | Base, objetos, DEKs, grants e chaves recuperáveis |
| 30 | Requisito | C9: API/MCP inicialmente leitura | Tokens escopados, revogação, mesmas regras de aplicação |

## Sequência e dependências

1. **B — proteção e operação:** fechar decisões abaixo; implementar titularidade/autenticação, mapeamento físico, envelope/KMS, Drizzle/migrations, RLS e ferramentas operacionais separadas. Validar com PostgreSQL real antes de habilitar dados privados. Enquanto se aguarda decisão, controles de configuração e C1 em memória são independentes.
2. **C1 — referência e saldo D-28:** fluxo completo de cadastro/revisão datada, cálculo com evidências, indisponibilidade sem referência e revisão de histórico anterior. Exclusivamente sintético até B.
3. **C2 — ingestão:** CSV/OFX com prévia, erros por linha, identidade do lote, repetição e correções preservadas; depois persistência protegida/anexos com B.
4. **C3 — cartões e conciliação:** fechar política do centavo residual/ciclos/estornos antes dos cálculos afetados.
5. **C4/C5 — planejamento e patrimônio:** módulos completos conforme dependências; precisões/rentabilidade/câmbio aguardam discussão específica.
6. **C6/C7 — relatórios, recuperação e integrações:** worker/pg-boss, S3, PDF, Meu Pluggy e mercado; testes de contrato e reais autorizados distintos.
7. **C8/C9 — IA e API/MCP:** sobre consultas já autorizadas/calculadas, com limites e revogação.

## Propostas para decisão (não aprovadas)

### B-crypto — RF-28/29, D-21/22/30

Recomendação para a primeira prova **somente sintética**: `node:crypto` (implementação padrão OpenSSL), envelope JSON v1 para registros, AES-256-GCM com nonce aleatório de 96 bits/tag de 128 bits; AAD com tenant, entidade, finalidade, revisão, versão e metadados usados na interpretação. DEKs independentes por tenant/finalidade/versão; wrap vincula também a identidade da chave. Sem cache inicial. Um limite conservador explícito de uso da DEK deverá ser revisado antes de dados reais. Comparar com biblioteca de envelope dedicada; custo: mais dependências/migração de formato. Riscos: reuso de nonce, replay, limites, recuperação. Arquivos/segmentação, rotação, IAM/ADC e recuperação continuam decisões separadas. Nenhum recurso cloud será criado.

### B-auth — RF-13/28, classificação pendente

Recomendação: Better Auth por adaptador próprio; e-mail/nome/tokens privados cifrados, lookup de e-mail e token por igualdade com HMAC independente, chaves separadas por propósito/versão. Hash de senha permanece unidirecional; IDs/expiração técnica e estado mínimo legíveis. Cadastro público fechado, provisionamento operacional explícito, vínculo usuário↔tenant único; sem plugin de impersonação. Alternativa: adiar autenticação persistente até revisão mais detalhada do schema e do adaptador. Risco da recomendação: índices revelam igualdade; hooks/plugins e recuperação precisam de testes antes de produção. Não pressupor que o adaptador Drizzle padrão protege esses campos.

### B-rls — RF-13/27/28

Recomendação: roles distintas web/worker, migrator owner sem login no runtime; contexto `vintilha.tenant_id` via `set_config(..., true)` na transação, políticas `USING`/`WITH CHECK`, `FORCE ROW LEVEL SECURITY`, FKs compostas tenant/ID. Runtime sem ownership, DDL, BYPASSRLS, superuser ou memberships administrativas. Alternativa: aprovar primeiro schema financeiro final e só então roles/políticas. Risco: custom GUC confia no backend; pg-boss/auth têm grants próprios e não recebem política genérica. Nomes, grants e índices finais devem ser apresentados junto à primeira migration; isto não os aprova antecipadamente.

## Mapa físico inicial para revisão, sem migrations

| Entidade proposta | Legível (D-34 A) | Conteúdo cifrado (C) | Não adicionar por inferência |
| --- | --- | --- | --- |
| Espaço | `id`, `owner_user_id` opacos/únicos, estado, criação técnica | Preferências privadas | Nome/e-mail do titular, instituição |
| Chave | `tenant_id`, `id`, propósito técnico, versão, referência KEK, DEK protegida | DEK somente dentro do wrap | DEK/KEK em claro |
| Conta | `tenant_id`, `id`, revisão, estado, envelope, criação/atualização técnica | Apelido, instituição, moeda, tipo, favorito e referência inicial | Saldo, tipo/instituição/moeda em coluna SQL |
| Operação/revisão | `tenant_id`, `id`, `account_id` opaco necessário, revisão, envelope | Valores, sinal, descrição, datas exatas, classificação, proveniência | Categoria/tag/ticker/identificador externo em claro |
| Referência de saldo | Tenant/conta/ID, revisão, envelope, criação técnica | Data financeira, saldo, justificativa e evidências | Data exata ou saldo legível |
| Objetos/jobs | IDs/referências opacas, estado, tamanho cifrado/execução técnica | Conteúdo, nome/MIME sensível, resultados privados | Valor/título no path, payload/log em claro |

Mês de referência é permitido por B, mas só entra com consulta concreta e sem copiar outras datas. Autenticação requer mapa completo próprio após validação de Better Auth. Nenhuma tabela genérica autoriza reunir todos os módulos num blob nem substitui integridade relacional. Cada nova coluna será mapeada antes da persistência.

## Evidências e limites

O registro inicial precedeu as verificações. Os comandos/resultados da entrega estão na [fundação persistente](fundacao-persistente.md#verificações). Dados reais em produção continuam bloqueados até implementação e aceite de proteção/recuperação. Não há autorização para contas cloud, cobrança, deploy ou conexões bancárias reais.
