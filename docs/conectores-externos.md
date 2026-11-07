# Conectores externos

## Estado atual

- **Mercado:** brapi está ativa para dados públicos, pelo cache compartilhado Redis/PostgreSQL. Cotações são consultadas sob demanda; o worker atualiza diariamente apenas o catálogo de tickers.
- **Open Finance:** Polp/Celcoin v2 tem adaptador REST, consentimentos, prévia, confirmação e sincronização em sandbox. O bootstrap usa credenciais específicas; modo inválido ou produção real falham fechados. Sem credenciais, fica não configurado. Não houve chamadas externas nesta implementação; testes usam loopback.
- **IA:** OpenAI é o provedor escolhido, mas não há chamadas de produto nem adaptador ativo.
- **E-mail:** o adaptador Brevo existe no worker; nenhum fluxo está autorizado a enviar e-mail.

Dados financeiros pessoais permanecem sintéticos em desenvolvimento/homologação. Produção privada depende do [aceite operacional](entrega-e-aceite.md). Limites específicos estão nos guias de [mercado](dados-de-mercado.md), [Open Finance](open-finance.md), [IA](ia-insights-relatorios.md) e [e-mail](email-transacional.md).

## Arquitetura

| Parte | Local | Responsabilidade |
| --- | --- | --- |
| Portas | `src/modules/connectors/ports.ts` | Contratos internos, sem tipos de fornecedores |
| Adaptadores indisponíveis | `src/adapters/connectors/unavailable.ts` | Retornam estado fechado e erro sanitizado; nunca simulam resposta |
| Adaptador de mercado | `src/adapters/connectors/brapi-market-data.ts` | REST brapi v2, selecionado em `src/bootstrap/market-data.ts` |
| Casos de uso | `src/modules/connectors/application.ts` | Autoriza o ator/tenant antes de chamar portas externas |
| Composição | `src/bootstrap/application.ts` | Instancia adaptadores; fornecedor não é escolhido por entrada HTTP |
| HTTP | `/api/external/*` e rotas de mercado | Autenticação, origem, autorização e erros usam contratos do servidor |

## Regras para novos adaptadores

1. Colocar SDKs, URLs, tipos e respostas do fornecedor em `src/adapters/connectors/`.
2. Ligar o adaptador somente na composição; domínio e casos de uso dependem da porta interna.
3. Manter credenciais no processo servidor apropriado. Polp lê somente as credenciais do modo selecionado no bootstrap, com produção bloqueada; OpenAI permanece sem adaptador. Não aceitar seleção de fornecedor/ambiente pelo navegador.
4. Validar condições vigentes do provedor e registrar fonte/data no guia do domínio.
5. Testar falhas, timeout, resposta incompleta, repetição/idempotência, autorização e ausência de credencial sem chamar a internet.

## Contratos do produto

- **Open Finance:** uma página vazia não prova que o histórico foi removido. ID externo identifica a operação importada; sugestões de categoria não substituem escolha manual/regra confirmada. Desconectar integração não apaga histórico local.
- **Mercado:** preço e consulta incluem origem/data; falhas usam códigos fechados. Séries diárias ajustadas não entram em avaliações; eventos corporativos permanecem indisponíveis.
- **IA:** recebe fatos já calculados, contexto mínimo e evidências autorizadas. Explica os resultados; não inventa valores nem executa ações sem confirmação.
- **E-mail:** conteúdo vem de modelos do catálogo e segredos ficam no worker. Nenhum fluxo envia até nova autorização do usuário.

A interface administrativa distingue `not-configured`, `not-implemented`, indisponibilidade e falha sanitizada. Não exibe segredos nem apresenta um conector ausente como saudável.


## Polp v2/Celcoin — implementação de 07/11/2026

- Porta interna específica em `src/modules/open-finance/ports.ts`, reexportada pelo catálogo de conectores. Consentimento, instituição, produto, recurso e página têm significados próprios; foram removidos os métodos de token/item do contrato antigo.
- `src/adapters/connectors/polp-open-finance.ts` resolve autenticação, endpoints fixos, cursores, schemas e códigos fechados de falha. CPF, documentos retornados, contrapartes fiscais, URLs de autorização e payload bruto não saem do adaptador para a persistência/interface. O CPF de entrada é efêmero.
- `src/modules/open-finance/application.ts` exige ator/tenant e vínculo local antes de usar referências externas. O adaptador não recebe uma alegação de tenant como prova de pertencimento.
- `PostgresOpenFinance` aplica RLS e envelope existente. Metadados de prévia/checkpoint ficam legíveis; valores, quantidades, custos e preços ficam no envelope. Locks serializam importação, sync e revogação por tenant; a exclusão adquire o mesmo lock.
- Casos internos `Accounts`, `Ledger`, `Cards` e `Investments` validam referências e registram entidades. Não há passagem pelo importador JSON. Marcadores de origem impedem reimportar movimentos excluídos localmente.
- Worker `finance.sync` possui capacidades financeiras explícitas e verifica elegibilidade. Exclusão por cascata gera retry operacional mínimo, sem payload financeiro, até confirmação de revogação. Ver [Open Finance](open-finance.md) para cobertura e limites atuais.
