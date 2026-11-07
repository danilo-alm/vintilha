# E-mail transacional

**Estado em 05/11/2026:** infraestrutura pronta para ser chamada e testada, somente em desenvolvimento com dados inventados. **Nenhum fluxo do produto envia e-mail:** login, recuperação de senha, notificações, relatórios e demais módulos continuam como estavam, e um teste falha se outro módulo passar a importar o pipeline. Não há conta nem domínio Brevo configurados neste repositório; toda a verificação usou dublês. Produção privada segue bloqueada.

O Brevo é a escolha autorizada pelo usuário ([D-50](../agent.md)). O restante deste documento são escolhas de implementação **provisórias**, que aguardam confirmação.

## Como está montado

```mermaid
flowchart LR
    Flow["Fluxo futuro"] --> Request["TransactionalEmails"]
    Request --> Outbox[("Outbox PostgreSQL")]
    Worker["Worker: descoberta"] --> Outbox
    Worker --> Queue[("pg-boss: email.send")]
    Queue --> Delivery["EmailDelivery"]
    Delivery --> Outbox
    Delivery --> Port["EmailConnector"]
    Port --> Brevo["Adaptador Brevo"]
    Admin["Painel /admin/email"] --> Outbox
```

| Parte | Onde | Papel |
| --- | --- | --- |
| Porta | `src/modules/connectors/ports.ts` | `EmailConnector`, `OutboundEmail`, `EmailDeliveryFailure`: nenhum tipo de fornecedor |
| Adaptador | `src/adapters/connectors/brevo-email.ts` | API REST v3 sem SDK. Único arquivo que conhece campos, cabeçalhos e códigos do Brevo |
| Sem provedor | `unconfiguredEmail`, em `src/adapters/connectors/unavailable.ts` | Responde `not-configured` e não envia. Nunca simula aceite |
| Composição | `src/bootstrap/email.ts` | Único ponto que escolhe o provedor. Para trocar de fornecedor, escreva outro adaptador e altere só este arquivo |
| Modelos | `src/modules/email/domain/templates.ts` | Catálogo fechado. Hoje só `diagnostic` |
| Regras | `src/modules/email/domain/policy.ts` | Limites, backoff e decisão após falha |
| Casos de uso | `src/modules/email/application/email.ts` | `TransactionalEmails`, `EmailDelivery`, `EmailDispatch` |
| Persistência | `src/adapters/email/`, [migration 0015](../migrations/0015_email.sql) | Outbox, operação e leitura do painel |

O e-mail fica fora de `Connectors`, que é o conjunto usado pela web em `ExternalServices`: só o worker compõe esta porta.

## Contrato

Quem chama escolhe modelo, idioma, destinatário e parâmetros validados pelo modelo. **Não existe campo para assunto ou corpo livres**, então texto solto, links e valores financeiros não entram por acidente. O modelo de um fluxo futuro é acrescentado ao catálogo, com o esquema dos seus parâmetros e os textos em `pt-BR` e `en`.

```ts
await emailRequests(access, database, emailKeys).request(session, {
  template: "diagnostic",
  locale: "pt-BR",
  to: { address: "pessoa@exemplo.invalid", name: null },
  params: {},
  idempotencyKey: "chave-estavel-do-evento",
});
```

O pedido exige autorização `email:write` no espaço e devolve `{ id, state, created }`. A mesma chave no mesmo espaço devolve a mensagem existente, com `created: false`.

"Aceito" significa que o provedor recebeu a mensagem, **não** que ela chegou à caixa de entrada.

## Persistência e o que fica guardado

| Estrutura | Conteúdo legível | Conteúdo cifrado |
| --- | --- | --- |
| `vintilha_jobs.email_messages` | IDs, espaço, dono, tipo genérico, hash SHA-256 da chave de idempotência, estado, tentativas, código de erro fechado, lease, horários, ID do provedor | Nenhum |
| `vintilha.email_contents` | Espaço e ID da mensagem | Destinatário, nome, idioma e parâmetros, em envelope AES-256-GCM com DEK de finalidade própria `email-content` (D-30) |
| `vintilha_jobs.email_provider_state` | Provedor, estado, endereço do remetente, verificações, **nomes** das variáveis e sua presença | Nenhum |
| `vintilha_jobs.email_control` | Pausa e data da mudança | Nenhum |
| `vintilha_queue` (`email.send`) | Versão, espaço, dono e ID da mensagem | Nenhum |

Assunto e corpo não são persistidos: são gerados na memória do worker a cada tentativa. Respostas do fornecedor não são gravadas, só um código fechado. O adaptador descarta a mensagem de erro, pois ela pode repetir destinatário, corpo ou chave.

O conteúdo cifrado é apagado no aceite e em toda falha definitiva. A exceção são as falhas que o operador pode repetir, mantidas por até 7 dias.

`email_contents` tem RLS forçada e a web não tem nenhum privilégio sobre ela. Em `email_messages`, a web lê só as colunas do painel, sem espaço, dono, hash ou ID do provedor. A exclusão da conta remove tudo por cascata a partir do espaço e leva junto a DEK.

Decisão de privilégio: a web **não pode pedir e-mail** hoje, porque nada lá precisa disso. Um fluxo futuro na web precisará de uma migration concedendo `INSERT` nas duas tabelas e `SELECT` em `email_messages`, além de compor `emailRequests` em `application.ts`.

## Fila, tentativas e reinício

A linha do outbox é a fonte de verdade, como em [`report_files`](worker.md#persistência-e-classificação-física). O pg-boss transporta uma tarefa por tentativa, com `retryLimit: 0`, para não haver uma segunda camada de repetição que a linha desconheça. O worker redescobre o que está devido a cada rodada (padrão de 60 segundos).

| Parâmetro | Valor |
| --- | --- |
| Tentativas por mensagem | 5 |
| Atraso entre tentativas | 30 s, 2 min, 8 min, 32 min, com teto de 1 h; respeita espera maior de `x-sib-ratelimit-reset` |
| Lease de uma tentativa | 2 minutos |
| Prazo de uma chamada ao provedor | 15 segundos |
| Mensagem pendente expira em | 72 horas (`expired`) |
| Conteúdo de falha repetível | 7 dias |
| Histórico no painel | 30 dias; limpeza em lotes de 100 |
| Mensagens enfileiradas por rodada | 50 |

| Resposta do provedor | Código interno | Automático | Repetição manual |
| --- | --- | --- | --- |
| 429 | `rate-limited` | Repete | Sim |
| 5xx | `provider-unavailable` | Repete | Não |
| Tempo esgotado | `timeout` | Repete | Não |
| Conexão perdida ou erro inesperado | `network` | Repete | Não |
| 401, 403, `unauthorized`, `permission_denied` | `authentication` | Falha na hora | Sim |
| 402, `not_enough_credits`, `account_under_validation` | `account-blocked` | Falha na hora | Sim |
| `duplicate_request` | `duplicate-request` | Falha na hora | Não |
| Demais 4xx | `invalid-request` | Falha na hora | Não |

Códigos gerados internamente: `content-unreadable` (conteúdo alterado ou inválido, não enviado), `expired` e `interrupted` (o processo caiu em todas as tentativas).

**Reinício:** a mensagem está no banco antes de qualquer envio. Uma mensagem pedida com o worker parado sai quando ele voltar. Uma tentativa interrompida é retomada quando o lease vence, e um resultado vindo de tentativa antiga é ignorado.

**Duplicação possível:** a entrega é *pelo menos uma vez*. A documentação do Brevo não oferece chave de idempotência com semântica definida: `IdempotencyKey` aparece só como exemplo de cabeçalho personalizado. O adaptador envia o ID opaco nesse cabeçalho, mas nada depende dele. Se o processo cair entre o aceite e o commit, ou se a resposta se perder, uma nova tentativa pode gerar uma segunda mensagem. Esse risco foi preferido a perder a mensagem, e por isso uma tentativa assim fica marcada como `ambiguous` e **nunca** pode ser repetida à mão.

**Autorização:** cada tentativa reconstrói `WorkerAccess` para o dono da mensagem, com a capacidade `email:write` apenas, e toma o lock da conta na transação. Uma conta bloqueada ou com troca de senha pendente não recebe: a mensagem espera e expira. **Limite para o futuro:** um e-mail de recuperação de senha precisará rever essa regra, porque a conta com senha temporária fica inelegível. O administrador não tem espaço e, por isso, não pode ser destinatário neste desenho.

## Painel

A página `/admin/email` mostra estado do provedor, remetente e domínio, totais, último aceite e histórico recente, sempre sem destinatário, assunto, corpo ou link. O destinatário não aparece nem mascarado: para operar a fila, tipo, estado, tentativas e erro bastam, e guardá-lo legível só para esse fim criaria exposição sem uso.

A web não tem a chave e não fala com o Brevo. Ela mostra o que o worker publicou, verificado no máximo a cada 5 minutos. Se o último registro tiver mais de 15 minutos, o estado é "Indisponível", em vez de repetir uma resposta antiga. Verificação desconhecida aparece como desconhecida, nunca como verificada.

**Pausar, retomar e repetir falhas** foram incluídos, porque a arquitetura oferece o necessário:

| Requisito | Como é atendido |
| --- | --- |
| Autorização | Administrador revalidado na transação, como nas demais ações do painel |
| Auditoria | `email.paused`, `email.resumed` e `email.retried` na mesma transação da mudança. Sem mudança real, não há evento |
| Idempotência | Funções `email_set_paused` e `email_retry_failed` são transições estreitas. Repetir o clique não muda nada |
| Duplicação | Só voltam mensagens que o provedor certamente recusou em todas as tentativas. Timeout, 5xx e queda de processo ficam de fora |

A pausa não interrompe uma chamada já em curso. Ela impede novas tentativas e a expiração de 72 horas continua valendo. Os eventos usam a categoria "Segurança" da trilha, sem criar uma categoria nova.

## Configuração

| Variável | Uso |
| --- | --- |
| `EMAIL_PROVIDER` | `brevo` liga o adaptador. Vazia significa não configurado |
| `BREVO_API_KEY` | Chave da API. Só no worker: **a web recusa iniciar com ela** |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | Remetente verificado no Brevo. Nome com até 70 caracteres |
| `EMAIL_REPLY_TO` | Opcional |
| `BREVO_API_BASE_URL` | Opcional. Padrão `https://api.brevo.com/v3`. Aceita HTTP só em loopback, para dublês |

Uma configuração inválida não derruba o worker: o e-mail fica "Não configurado", com o nome das variáveis, e as outras tarefas seguem normalmente. Mensagens aguardam dentro do prazo de 72 horas.

**Desenvolvimento.** Crie `.secrets/development/email.env`, fora do Git e com modo `0600`. O Compose só entrega esse arquivo ao serviço `worker`:

```sh
EMAIL_PROVIDER=brevo
BREVO_API_KEY=<sua-chave>
EMAIL_FROM_ADDRESS=remetente@seu-dominio.invalid
EMAIL_FROM_NAME=Vintilha
```

Depois reinicie o worker com `npm run dev:up`. O painel passa a refletir o estado na rodada seguinte.

**Produção.** O perfil `private-worker` repassa as variáveis só ao worker. No Compose normal, o runtime recusa `NODE_ENV=production`; somente o Compose separado de homologação usa as flags descritas em [ambiente de homologação](ambiente-homologacao.md). Nenhum fluxo envia e-mail até nova autorização do usuário.

## Configurar o Brevo

Nada disto foi feito por este trabalho; é o que o operador precisa fazer.

1. Crie a chave em [configurações de API](https://app.brevo.com/settings/keys/api).
2. Cadastre e verifique o remetente em [Senders](https://account.brevo.com/senders).
3. Autentique o domínio. Os registros usuais são estes, mas **os valores exibidos na sua conta prevalecem**:

| Registro | Tipo | Nome | Valor |
| --- | --- | --- | --- |
| Código Brevo | TXT | `@` | `brevo-code:...` |
| DKIM | CNAME (2) | `brevo1._domainkey`, `brevo2._domainkey` | Os informados pelo Brevo |
| DMARC | TXT | `_dmarc` | Exemplo do Brevo: `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` |

Já existindo um DMARC, acrescente a ele a marcação `rua` em vez de criar um segundo registro. No IP compartilhado padrão, a orientação encontrada é não alterar o SPF. Na Cloudflare, desative o CNAME flattening dos registros DKIM.

4. Rode o teste de envio, com o destinatário por stdin para que não fique no histórico do shell:

```sh
echo '{"to":"<seu-endereco>","locale":"pt-BR"}' | docker compose exec -T worker npm run email:diagnostic
```

Ele enfileira o modelo `diagnostic` no primeiro espaço elegível e imprime só o ID. Exige ao menos um participante provisionado. **Este passo envia um e-mail real.** O comando existe para o operador e nenhum teste automatizado o executa.

## Limites do provedor

Conforme a documentação consultada, `POST /v3/smtp/email` aceita 1.000 requisições por segundo e 3.600.000 por hora no plano geral, muito acima do que este pipeline gera (até 50 mensagens por rodada). Os demais endpoints têm limites próprios, e cada resposta traz `x-sib-ratelimit-limit`, `-remaining` e `-reset`, este último em segundos relativos. A verificação de `/senders` e `/senders/domains` acontece no máximo a cada 5 minutos, por instância.

Pontos que a documentação deixa em aberto, e como foram tratados:

- **Créditos insuficientes:** a referência lista 400 com `not_enough_credits`, enquanto a página geral lista 402. O adaptador trata os dois.
- **Erros 401, 403 e 429:** não aparecem na referência do endpoint, só na página geral. O adaptador trata todos.
- **`Retry-After` e cabeçalho de sandbox:** não constam nas páginas lidas, e por isso não são usados.
- **Restrição de IP da chave:** não consta nas páginas lidas. Se uma chave correta resultar em `authentication`, confira as configurações de segurança da conta.

## Diagnóstico

| O painel mostra | Provável causa | O que fazer |
| --- | --- | --- |
| Não configurado | Variável ausente ou inválida | Ver a lista de variáveis no painel e corrigir `email.env` |
| Indisponível, sem resposta do worker | Worker parado ou sem publicar há mais de 15 minutos | `npm run dev:status` |
| Indisponível, verificação falhou | Brevo recusou ou não respondeu | Conferir a chave e a conta |
| Remetente ou domínio não verificado | Passos da seção anterior incompletos | Concluir no Brevo |
| `authentication` ou `account-blocked` | Chave, permissão, créditos ou conta | Corrigir no Brevo e usar "Repetir falhas" |
| `invalid-request` | Remetente recusado ou dado inválido | Revisar o remetente. Não pode ser repetido |
| Pendentes sem avançar | Fila pausada ou conta do dono inelegível | Retomar a fila ou revisar a conta |

## Evolução futura: webhooks

**Não implementados.** Os critérios desta etapa não dependem de confirmação de entrega, e um endpoint exigiria um consumidor e uma política de retenção que ainda não existem. O Brevo oferece eventos como `delivered`, `soft_bounce`, `hard_bounce`, `spam`, `blocked` e `unsubscribed`. A página consultada não documenta assinatura, segredo ou lista de IPs, então autenticar o emissor precisa ser verificado antes. `provider_message_id` já fica guardado para correlação, sem aparecer no painel. Na mesma evolução entrariam lista de supressão e tratamento de endereços com bounce.

## Testes

Todos usam dublês e dados sintéticos: nenhum teste alcança o Brevo.

| Camada | Arquivo | Cobre |
| --- | --- | --- |
| Unidade | `tests/unit/email-connector.test.ts` | Payload, mapeamento de erros, sanitização, configuração |
| Unidade | `tests/unit/email.test.ts` | Contrato, modelos, tentativas, autorização, descoberta, desacoplamento |
| Unidade e API | `tests/unit/administration.test.ts`, `tests/api/admin-email.test.ts` | Autorização, comandos e origem |
| Componentes | `tests/components/admin-email.test.tsx`, `tests/unit/email-panel.test.ts` | Painel, controles e leitura sequencial na transação |
| Integração | `tests/integration/postgres.test.ts` | Cifra, RLS, privilégios, idempotência, lease, limite, expiração, cascata, worker e fila reais com reinício |
| Navegador | `tests/e2e/administration.test.ts` | Painel real, pausa, repetição, auditoria, acesso negado |

## Fontes

Consultadas em **05/11/2026**:

- [Envio transacional, referência](https://developers.brevo.com/reference/sendtransacemail) e [guia](https://developers.brevo.com/docs/send-a-transactional-email)
- [Limites da API](https://developers.brevo.com/docs/api-limits) e [cabeçalhos de limite](https://developers.brevo.com/docs/limit-headers)
- [Autenticação e erros](https://developers.brevo.com/docs/how-it-works)
- [Remetentes](https://developers.brevo.com/reference/get-senders), [domínios](https://developers.brevo.com/reference/getdomains) e [conta](https://developers.brevo.com/reference/getaccount)
- [Webhooks transacionais](https://developers.brevo.com/docs/transactional-webhooks)
- Domínio: [autenticar o domínio](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC), [configurar o domínio](https://help.brevo.com/hc/en-us/articles/35337929909778-Set-up-your-domain-in-Brevo) e [solução de problemas](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-issues-with-domain-authentication-Brevo-code-DKIM-DMARC)

**Ressalva:** a central de ajuda recusou a leitura direta (HTTP 403). Os registros de DNS acima vêm de resumos de busca dessas páginas, não da leitura integral. Por isso, confie nos valores exibidos pela sua conta. `developers.brevo.com/docs/idempotency` respondeu 404.
