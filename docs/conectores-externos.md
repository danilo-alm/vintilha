# Conectores externos

## Estado atual

- **Mercado:** brapi está ativa para dados públicos, pelo cache compartilhado Redis/PostgreSQL. Cotações são consultadas sob demanda; o worker atualiza diariamente apenas o catálogo de tickers.
- **Open Finance:** `OPEN_FINANCE_PROVIDER` escolhe Pluggy (bancos do dono), Polp/Celcoin v2 (clientes) ou nenhum. Os dois têm adaptador REST para prévia, confirmação e sincronização, testados contra respostas simuladas. Configuração inválida falha fechado; sem credenciais, fica não configurado. Ver [Open Finance](open-finance.md).
- **IA:** OpenAI é o provedor escolhido, mas não há chamadas de produto nem adaptador ativo.
- **E-mail:** o adaptador Brevo existe no worker; nenhum fluxo está autorizado a enviar e-mail.

Dados financeiros pessoais permanecem sintéticos em desenvolvimento/homologação. A instalação do dono pode usar dados reais (D-69). Limites específicos estão nos guias de [mercado](dados-de-mercado.md), [Open Finance](open-finance.md), [IA](ia-insights-relatorios.md) e [e-mail](email-transacional.md).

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
3. Manter credenciais no processo servidor apropriado. Open Finance lê somente as credenciais do provedor e do modo selecionados no bootstrap; OpenAI não tem adaptador. Não aceitar seleção de fornecedor/ambiente pelo navegador.
4. Validar condições vigentes do provedor e registrar fonte/data no guia do domínio.
5. Testar falhas, timeout, resposta incompleta, repetição/idempotência, autorização e ausência de credencial sem chamar a internet.

## Contratos do produto

- **Open Finance:** uma página vazia não prova que o histórico foi removido. ID externo identifica a operação importada; sugestões de categoria não substituem escolha manual/regra confirmada. Desconectar integração não apaga histórico local.
- **Mercado:** preço e consulta incluem origem/data; falhas usam códigos fechados. Séries diárias ajustadas não entram em avaliações; eventos corporativos permanecem indisponíveis.
- **IA:** recebe fatos já calculados, contexto mínimo e evidências autorizadas. Explica os resultados; não inventa valores nem executa ações sem confirmação.
- **E-mail:** conteúdo vem de modelos do catálogo e segredos ficam no worker. Nenhum fluxo envia até nova autorização do usuário.

A interface administrativa distingue `not-configured`, `not-implemented`, indisponibilidade e falha sanitizada. Não exibe segredos nem apresenta um conector ausente como saudável.
