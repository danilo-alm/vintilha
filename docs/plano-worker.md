# Plano de implementação do worker

**Implementação autorizada e realizada em 05/11/2026:** consulte [worker: execução e operação](worker.md) para comportamento entregue, mapa físico, parâmetros e limites. O texto abaixo preserva a proposta inicial; não descreve sozinho o estado atual.

Data: **05/11/2026**. Estado: **proposta de implementação; nenhum worker entregue por este documento**.

O monólito modular com processo worker, pg-boss, Docker/Compose e PDF por Playwright/Chromium já está aprovado em D-12/D-13/D-14. Este plano transforma essa direção em entregas verificáveis, considerando o código atual. Nomes de contratos, tabelas, filas, parâmetros e políticas novos abaixo são propostas, não decisões adicionais confirmadas. O resultado inicial continua restrito ao desenvolvimento com dados sintéticos; não remove o bloqueio de produção privada.

## 1. Diagnóstico do projeto

| Evidência atual                                                                                                                                                                                                                                                                    | Consequência para a implementação                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Arquitetura](arquitetura-tecnica.md#organização-monólito-modular-com-worker) prevê duas entradas para os mesmos casos de uso. `package.json` ainda não depende de pg-boss; Compose, Dockerfile e CI distribuem somente a web.                                                     | Criar uma entrada Node independente, sem duplicar domínio nem iniciar Next.js dentro do worker.                                                              |
| [Reports.runDue](../src/modules/reports/application/reports.ts) é chamado pela [página de relatórios](../src/app/app/reports/page.tsx). O lock do repositório revalida `nextRun` antes de acrescentar uma versão.                                                                  | Primeiro caso funcional: gerar a versão agendada sem visita à página, preservando a proteção contra concorrência.                                            |
| [Notifications.center](../src/modules/notifications/application/notifications.ts) calcula e persiste alertas ao abrir a central; `unread` apenas consulta o persistido.                                                                                                            | Separar atualização de alertas da leitura da central e executar a atualização em segundo plano. Não criar envio de e-mail/push implicitamente.               |
| [PdfRenderer](../src/modules/reports/application/reports.ts) retorna bytes de forma síncrona. [reportToPdf](../src/entrypoints/reports-export.ts) depende de locale da requisição Next; a [rota PDF](../src/app/api/reports/versions/[id]/pdf/route.ts) renderiza a cada download. | A troca exige porta assíncrona, formatação independente de requisição e fluxo de solicitação/consulta/download do arquivo. Não basta substituir o adaptador. |
| [BetterAuthAccess](../src/adapters/identity/access.ts) emite contextos em memória vinculados à sessão; [TenantDatabase](../src/adapters/postgres/tenant-database.ts) revalida capacidade e titularidade antes e depois da unidade de trabalho.                                     | IDs serializados no job não são autorização. Criar uma autorização de serviço verificável, sem cookies persistidos nem sessões artificiais.                  |
| `vintilha_worker` é criada no [bootstrap local](../src/adapters/postgres/bootstrap-development.ts), mas não há `worker.env` no [gerador de configuração](../src/bootstrap/development-config.ts). Worker não acessa diretamente o schema de identidade.                            | Preparar configuração por processo e uma fronteira mínima para verificar elegibilidade; não conceder acesso amplo à autenticação.                            |
| [PostgresStateStore](../src/adapters/postgres/state-store.ts) usa locks por tenant/módulo, callbacks de alteração e cifra. Recusa produção.                                                                                                                                        | Expor composição transacional no adaptador, quando necessária, sem SQL/Drizzle no caso de uso; preservar a restrição a dados sintéticos.                     |
| [jobQueueProbe](../src/adapters/platform/probes.ts) informa `notImplemented`. Já existe auditoria de identidade em `vintilha_identity.audit_events`, com vocabulário fechado.                                                                                                      | A saúde deve comprovar consumidor ativo, além de banco acessível. Histórico de tarefas não deve ser confundido com a auditoria administrativa existente.     |

Os documentos antigos contêm estados anteriores à implementação dos módulos. Para esta proposta, as evidências acima e as atualizações de [módulos pendentes](modulos-pendencias.md) prevalecem na descrição do runtime. D-36 rege a classificação atual: valores financeiros cifrados, metadados consultáveis legíveis; não reintroduzir a política anterior de cifrar datas e descrições.

## 2. Escopo e sequência funcional

| Ordem    | Trabalho                                                     | Resultado esperado                                                                                                                                                           |
| -------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Fundação de execução + relatórios agendados                  | Relatório nasce na data devida mesmo com a web sem visitas; reinício ou duplicação de entrega não cria outra versão da mesma ocorrência.                                     |
| 2        | Atualização de notificações                                  | Alertas e contador ficam atualizados sem abrir a central; preferências e marcações de leitura são preservadas.                                                               |
| 3        | PDFs de versões já salvas                                    | Chromium renderiza no worker; PDF cifrado vai ao storage privado e é entregue após autorização.                                                                              |
| 4        | Operação, falhas, diagnóstico e distribuição completos       | Worker observável, retomável e testado com web/banco/storage, imagem própria e documentação de operação. Esses controles começam na primeira entrega e são completados aqui. |
| Evolução | Importações/exportações grandes, sincronização, mercado e IA | Reutilizar a infraestrutura quando cada fluxo justificar execução assíncrona e suas integrações forem validadas/autorizadas.                                                 |

Manter importação e exportação atuais durante este ciclo. Recorrências continuam previsões: o relógio não confirma pagamento. Pluggy, brapi e IA permanecem com o comportamento de D-41; instalar um worker não ativa conectores externos. Backup/recuperação privilegiados continuam processos operacionais separados, nunca handlers com credencial administrativa.

## 3. Desenho proposto

```mermaid
flowchart TD
    Web[Web: autentica a solicitação] --> App[Casos de uso compartilhados]
    App --> Request[Solicitação persistente por tenant]
    Request --> Queue[pg-boss: referências operacionais]
    Tick[Despachante periódico] --> Request
    Queue --> Worker[Worker Node: valida e reautoriza]
    Worker --> App
    App --> DB[PostgreSQL: RLS e valores cifrados]
    App --> PDF[Adaptador PDF: Chromium]
    PDF --> Storage[Object storage privado: PDF cifrado]
    Status[Consulta e download autorizados] --> Request
    Status --> Storage
```

O desenho é de fluxo; banco, fila, storage e fornecedores continuam atrás das interfaces internas. Uma imagem/entrada própria para o worker, construída do mesmo commit da web. Começar com um serviço worker e concorrência limitada por tipo; o primeiro ciclo não exige microserviços nem um container por fila.

### Contratos e organização

- Propor `src/modules/jobs/application/` para contratos pequenos de enfileiramento, agendamento, acompanhamento e autorização de tarefa. Usar tipos internos; opções/estados/erros pg-boss ficam no adaptador.
- Propor `src/adapters/jobs/pg-boss.ts`, persistência de solicitações e adaptador de autorização de serviço; `src/bootstrap/worker.ts` compõe as dependências e `src/entrypoints/worker.ts` controla o ciclo do processo.
- Extrair composição compartilhável de `src/bootstrap/application.ts`, mantendo a composição de identidade HTTP na web. Worker não importa `next/headers`, `next-intl/server` nem o bootstrap web marcado com `server-only`. Testar os imports/aliases no artefato executável, não só no TypeScript.
- Separar as fachadas autenticadas por sessão dos serviços que recebem contexto já autorizado. Aplicar a extração também às dependências chamadas por relatórios/notificações: ledger, contas, planejamento, cartões, saldos, investimentos e revisão. Não passar um token de sistema pelo argumento hoje reservado ao cookie.
- Não criar uma API pública genérica para executar nomes de jobs. HTTP traduz ações de produto autorizadas em tipos fechados de trabalho; a consulta de status é escopada ao tenant.

### Autorização de serviço e descoberta de trabalho

1. A operação humana autoriza e persiste uma solicitação ou agenda com tenant, proprietário, finalidade, recurso e revisão. Execuções recorrentes têm autorização durável vinculada à agenda ativa, sem depender da validade do cookie original.
2. O despachante encontra somente referências operacionais de trabalho elegível, em lotes com cursor. Como RLS não permite varrer todos os tenants, a descoberta precisa de um registro operacional explícito e uma interface restrita; não desligar RLS nem obter contexto global financeiro.
3. Propor uma projeção/registro de elegibilidade, atualizado atomicamente no provisionamento, bloqueio, reativação e exclusão de conta. Uma função estreita pode expor apenas IDs, estado e revisão necessários ao worker, sem grant de leitura de sessões, senhas, MFA ou de todo o schema de identidade. Definir e testar privilégios/ownership/search_path dessa fronteira antes de usá-la.
4. Ao consumir uma referência, o worker confere a solicitação persistida, o tenant/proprietário, a finalidade permitida ao handler, a revisão da agenda e a elegibilidade atual. Emite um contexto verificável em memória para as capacidades mínimas necessárias; o payload não pode escolher capacidades adicionais.
5. `TenantDatabase` mantém a titularidade e o contexto RLS transacional; a autorização de serviço é revalidada nas fronteiras. Chaves e storage recebem o mesmo escopo. Contexto vazio, inventado, expirado ou de outro handler falha.
6. Bloqueio, exclusão ou desativação da agenda impedem novas execuções. Trabalho já em curso revalida antes de publicar o resultado; definir a linearização com essas mutações para não confirmar resultado após revogação concorrente. Invalidar tarefas/PDFs pendentes e limpar objetos já enviados quando a publicação for recusada.

Proposta de semântica para discussão: logout ou expiração de sessão não cancelam uma agenda ativa; bloqueio/exclusão e desativação explícita cancelam. Troca obrigatória de senha e redefinição de senha precisam de regra explícita de elegibilidade para tarefas, sem inferi-la da sessão HTTP. O administrador consulta operação sanitizada; não ganha download de PDF, prévia financeira ou impersonação.

### Persistência, atomicidade e idempotência

Propor um registro de solicitação da aplicação, separado das tabelas internas pg-boss, com:

| Grupo               | Campos mínimos propostos                                                                                    | Proteção                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Identidade e escopo | ID opaco, `tenant_id`, ator solicitante/proprietário, tipo, recurso, revisão, chave de ocorrência           | RLS e validação de relações; cada tabela nova com tenant referencia `vintilha.tenants(id) ON DELETE CASCADE`. |
| Controle            | versão do contrato, estado, criação/data devida, tentativas, conclusão, código fechado de falha, correlação | Metadados legíveis mínimos; nenhum erro bruto ou resultado financeiro.                                        |
| Resultado           | ID da versão de relatório ou referência opaca do arquivo                                                    | Pertencimento verificado; conteúdo financeiro permanece nos envelopes/objetos cifrados.                       |

A lista física final, índices e retenção devem ser revisados antes da migração, conforme D-33/D-36. Filas internas pg-boss são infraestrutura compartilhada, sem aplicação automática das políticas de domínio. Payload preferido: versão do contrato e ID opaco da solicitação. Se alguma operação exigir tenant/revisão na fila, documentar a exposição e validar contra o registro persistido. Nunca copiar cookie, credencial, documento, valor financeiro, saída do renderer ou stack bruta para payload/resultado/erro/dead letter.

- **Publicação atômica:** tentar primeiro inserir solicitação e job na mesma transação PostgreSQL autorizada, por adaptador transacional pg-boss/Drizzle validado com a versão escolhida. Se isso não couber nos privilégios e na unidade de trabalho atuais, usar outbox: solicitação + evento na mesma transação, publicação repetível por despachante e confirmação posterior. Selecionar uma abordagem na prova inicial; não manter duas implementações concorrentes sem necessidade.
- **Efeito único:** garantir no domínio/banco por chave única e lock/versão, não apenas por deduplicação temporária da fila. Relatório: `(tenant, scheduleId, revisão, data devida)`; notificação: chave/assinatura do evento existente; PDF: `(tenant, reportVersionId, locale, versão do template)`.
- **Commit antes do ACK:** uma queda após gravar o resultado e antes de confirmar o job deve terminar em leitura do resultado existente na reentrega. Atualização de `nextRun`, registro da ocorrência e versão de relatório pertencem à mesma unidade de trabalho.
- **Entrega e tentativas:** pressupor reexecução. Falhas transitórias recebem backoff e limite; validação/autorização/recurso removido encerram sem repetição automática. Código incompatível de payload é recusado de forma sanitizada e visível na operação.
- **Tentativa antiga:** após timeout/perda de lease, o handler original pode continuar vivo. Usar revisão/identificador de tentativa e confirmação condicional para impedir publicação atrasada e concorrente. Cancelamento de Chromium não substitui essa proteção.
- **Fim de tentativas:** reprocessamento manual reaplica a autorização e a mesma chave idempotente. Retenção da chave no domínio deve durar além da retenção dos jobs; arquivar/apagar jobs não pode permitir duplicação futura.

### Agendamento, datas e carga

Usar pg-boss para despertar um despachante periódico, e o registro da aplicação como autoridade para `nextRun` e ocorrências. Não presumir que cron recupera todos os horários perdidos durante indisponibilidade. Ao iniciar/reiniciar, o despachante procura atrasados, com paginação, limite por rodada e justiça entre tenants.

Persistir instantes operacionais em UTC; avaliar datas de negócio no fuso explícito. Preservar o comportamento brasileiro atual (`todayInBrazil`, `America/Sao_Paulo`), independente de idioma/moeda e do fuso do container. Notificações atuais têm regra UTC−3 documentada; confirmar qualquer mudança antes de oferecer fuso configurável. Locale do PDF é argumento explícito e parte da identidade do artefato, não uma sessão Next.

Proposta para relatórios atrasados: processar as ocorrências pendentes em ordem, em lotes limitados, avançando apenas as concluídas. Revisar a mudança com o usuário: hoje cada visita processa no máximo uma ocorrência de cada agenda. Não alterar silenciosamente os limites semanais/mensais existentes, incluindo finais de mês. O relatório atrasado deve informar quando foi calculado e as limitações da base; não fingir um snapshot histórico que não foi guardado.

Proposta inicial para medição: despacho a cada minuto, concorrência 1 para Chromium e pequena concorrência separada para relatórios/notificações. Fixar intervalos, limites por tenant, timeouts, tentativas e retenção após teste de carga sintética; são parâmetros configuráveis, não SLA aprovado. Não manter transação financeira aberta durante renderização/upload. Orçar todos os pools: web financeira + identidade, fila, worker financeiro e verificações de elegibilidade; reservar capacidade para operação e migrações.

## 4. Entregas e critérios de aceite

### Etapa 0 — prova técnica e contrato de segurança

**Depende de:** leitura dos contratos existentes e pesquisa da versão pg-boss. Não instala um serviço vazio no ambiente persistente.

- Selecionar e fixar release estável no lockfile; validar Node da imagem, PostgreSQL, ESM/build e recursos realmente usados. Não adotar automaticamente a versão da documentação online.
- Provar instalação/migração operacional do schema da fila, filas conhecidas e grants mínimos. No runtime, desativar migração automática (`migrate: false` na API consultada) e impedir DDL. Auditar também criação de filas, partições e manutenção; essa opção sozinha não prova ausência de DDL.
- Provar enfileiramento transacional ou selecionar outbox, com falha entre commit e publicação; validar pool/conexão PostgreSQL. Polling é a proposta inicial; `LISTEN/NOTIFY` fica condicionado à compatibilidade da conexão/pooler.
- Revisar mapa físico e a fronteira de elegibilidade/autorização, incluindo a corrida de revogação e o acesso operacional sem tenant.

**Aceite:** integração PostgreSQL com roles reais comprova runtime sem ownership, `BYPASSRLS`, role administrativa ou DDL; rollback não deixa solicitação parcial; dois tenants permanecem isolados. Registrar o resultado das escolhas em documento técnico somente após discussão/autorização correspondente.

### Etapa 1 — worker funcional com relatórios agendados

**Depende de:** etapa 0. Primeira entrega executável deve incluir este caso de uso completo.

- Implementar contratos, autorização de serviço, solicitações, consumidor, despachante e extração dos serviços compartilhados.
- Migrar agendas existentes sem alterar IDs, versões e `nextRun`. Criar referências operacionais de forma idempotente; contemplar bases locais já persistidas e instalação nova.
- Mover a execução de `runDue` para o worker. Remover o gatilho da página somente na virada validada. Durante uma transição com duas entradas, ambas devem passar pelo mesmo controle de ocorrência; não executar dois caminhos independentes de geração.
- Acrescentar `worker.env` e serviço Compose integrado a `dev:up`, `dev:watch`, `dev:status`, `dev:check` e `dev:down`, com chaves somente leitura e dependências preparadas. Preservar a única web local.
- Tratar atualização do bundle privado existente: reutilizar credenciais/chaves, obter a configuração worker por processo operacional e manter o upgrade idempotente. O verificador atual de arquivos precisa aceitar e atualizar bundles anteriores sem recriar segredos nem apagar volumes.
- Implementar desde aqui sinais de desligamento, healthcheck/heartbeat e diagnóstico mínimo. `SIGTERM` para novas aquisições, permite conclusão dentro de prazo e fecha pools; queda abrupta é recuperável.

**Aceite:** sem abrir relatórios e sem cookie válido em memória, uma agenda de um participante elegível gera exatamente uma versão por ocorrência. Duas instâncias, duas mensagens e queda após commit não duplicam versão; versão e `nextRun` não divergem. Desativação, bloqueio, tenant excluído e capacidade incorreta impedem o efeito. Reinício preserva pendências e volumes.

### Etapa 2 — notificações em segundo plano

**Depende de:** etapa 1 e autorização das capacidades de leitura envolvidas.

- Extrair `refresh` de `center`; leitura da central/contador deixa de recalcular e gravar alertas. Reutilizar `mergeNotifications`, preferências e os casos determinísticos existentes.
- Atualizar por rodada periódica limitada; depois avaliar invalidações por eventos locais apenas onde a latência justificar. Coalescer pedidos do mesmo tenant para evitar tempestade de tarefas.
- Definir atualização de preferências concorrente com refresh; preservar leitura, silenciamento, frequência e quiet hours. Não reinterpretar frequência como entrega por um canal ainda não implementado.
- Ajustar textos de cobertura em pt-BR/en para refletir a atualização real e seu atraso, sem declarar envio externo.

**Aceite:** dados sintéticos que originam um alerta geram a notificação sem visita à central. Reexecuções não duplicam eventos nem desmarcam leitura; preferências novas valem antes da publicação. Usuário A não interfere nos alertas de B. Relógio controlável cobre virada do dia, resumo diário/semanal e silêncio.

### Etapa 3 — PDFs assíncronos, cifrados e recuperáveis

**Depende de:** etapas 0/1, porta de storage e validação do formato criptográfico para arquivos. O formato atual de anexos serve de evidência, não de aprovação automática para novos limites/finalidades.

- Tornar `PdfRenderer` assíncrono e extrair `reportToPdf` para formatação com locale explícito e catálogos reais. Implementar template HTML/CSS e adaptador Playwright/Chromium; renderizar somente a versão salva, sem recalcular números no download.
- Propor solicitação autenticada por POST com resposta `202`, ID e consulta de status. Download GET lê somente artefato pronto; preserva autorização, `no-store`, cabeçalhos e erros sanitizados. Revisar o contrato antigo que renderiza diretamente no GET, seus consumidores e as rotas API/MCP afetadas antes da mudança.
- Persistir estado do artefato (`pending`, `processing`, `ready`, `failed`) e referência de storage. Deduplicar solicitações equivalentes; nova versão de template produz outro artefato sem sobrescrever o relatório.
- Generalizar a fronteira de cifra de objetos por finalidade/capacidade: o [TenantObjectCipher](../src/adapters/storage/object-storage.ts) atual é específico de anexo e exige `ledger:read/write`. PDF deve usar autorização de relatórios e finalidade/versão próprias, sem conceder escrita em lançamentos.
- Cifrar antes do upload, com metadados de envelope e autenticação do contexto tenant/artefato/finalidade/versão. Storage recebe bytes protegidos; a aplicação autoriza, abre e transmite o download. Não oferecer URL de PDF em claro como atalho.
- Separar upload de publicação: chave opaca por artefato/tentativa, confirmação condicional no banco e limpeza de uploads órfãos. Testar queda após upload e antes de gravar referência. Exclusão de tenant deve coordenar a limpeza existente de objetos com workers ativos para impedir recriação após a exclusão.
- Isolar o renderer: escapar conteúdo, bloquear navegação/rede externa e acesso a arquivos arbitrários, empacotar fontes/assets, limitar tempo, páginas, memória e concorrência. Preferir memória; temporários necessários ficam em tmpfs restrito, com limpeza em sucesso/falha e descarte no reinício.
- Instalar Chromium e fontes somente no target worker. Validar sandbox e execução sem root; não desativar sandbox silenciosamente para contornar falha da imagem.

**Aceite:** PDF cobre pt-BR/en, acentos, textos longos, muitas linhas, quebras de página e valores exatos da versão. Banco/fila/logs/storage/temporários persistentes não contêm cópia financeira em claro. Falha KMS/S3/Chromium não publica arquivo parcial; reexecução encontra ou conclui o mesmo artefato. Um tenant não consulta status nem baixa arquivo alheio. Revisar visualmente o PDF gerado, além da extração de texto.

### Etapa 4 — operação completa e distribuição

**Depende de:** entregas funcionais anteriores. Finaliza controles iniciados na etapa 1.

- Substituir `jobQueueProbe` por prova real: schema compatível, possibilidade de enfileirar/consumir, heartbeat recente, última rodada e atraso da tarefa mais antiga. Banco acessível com worker parado é estado degradado.
- Métricas por tipo: pendentes/em execução/falhas, duração, atraso, tentativas e heartbeat; usar correlação e códigos de falha. Não usar valores financeiros, títulos privados ou IDs de tenant como labels de métricas de alta cardinalidade.
- Admin recebe apenas estados e contagens sanitizados. Reprocessamento/cancelamento exigem ação autorizada e auditoria; acesso operacional não concede acesso ao relatório/arquivo. Avaliar extensão do vocabulário/estrutura da auditoria existente antes de registrar ator de serviço; não conceder escrita ampla em `vintilha_identity` ao worker.
- Definir retenção separada para execução, falha, idempotência e arquivo, incluindo expurgo após exclusão. Jobs pg-boss sem FK de tenant podem sobreviver como referências opacas: não executam sem solicitação válida e precisam de limpeza operacional dentro da retenção acordada.
- Criar target Docker worker e build de teste em PR; publicação GHCR distinta, vinculada ao mesmo SHA da web, após checks/integração, conforme a política atual. Publicar imagem não é fazer deploy.
- Preparar serviço no Compose de produção independente com banco/storage externos e variáveis documentadas, mantendo bloqueio da aplicação privada. Nenhum provedor local de chave ou infraestrutura local é habilitado em produção. Testar o guard de produção mesmo na imagem worker.
- Documentar orçamento de conexão/memória, healthcheck, desligamento, upgrade, retenção e recuperação. Migrações da aplicação e da fila ocorrem antes dos consumidores por processo explícito; falta/incompatibilidade de schema falha de forma controlada, sem migrar no runtime.

**Aceite:** detectar worker parado/travado e atraso acumulado; reiniciar sem perda ou duplicação; impedir escalada de role e credenciais operacionais no ambiente. Aumentar para duas instâncias mantém justiça entre tenants e unicidade dos efeitos. Smoke do container cobre Chromium, fontes, sinais, healthcheck e execução sintética permitida.

## 5. Testes e validação por alteração

Aplicar D-47 em cada entrega; correção começa com teste que falha sem ela. Não reduzir cobertura nem usar `skip`. A [estratégia atual](estrategia-de-testes.md) continua obrigatória.

| Camada                      | Cenários necessários                                                                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unidade                     | Payload/schema inválido; capacidade mínima; contexto não forjável; revogação; datas/fuso/fim de mês; ocorrência repetida; atraso limitado; política de retry; preferências; efeitos com `null` preservado.                                                               |
| Integração PostgreSQL real  | Grants/DDL/migração; web/worker sem elevação; RLS sem contexto e com contexto A/B; reuso do pool após rollback; enqueue/outbox atômico; unicidade e concorrência; tentativa antiga; commit antes de ACK; cascata das novas tabelas e descoberta mínima de elegibilidade. |
| Integração storage/renderer | RustFS privado real com bytes cifrados; upload sem confirmação; cleanup; exclusão concorrente; ausência/corrupção de chave; Chromium/fontes reais e falhas controladas. Adaptadores falsos somente nas camadas que não verificam infraestrutura.                         |
| API/componentes             | Contrato automático de rotas; tenant alheio; origem/sessão/token somente leitura; POST/202/status/download; erros sanitizados; estados de espera/falha/conclusão; foco e catálogos reais pt-BR/en.                                                                       |
| E2E                         | Worker separado no harness, mesmo banco descartável da web; agenda e alerta gerados antes da primeira visita; PDF solicitado, concluído e baixado; worker parado/reiniciado; isolamento e bloqueio; cobertura de tela/idiomas/temas/tamanhos.                            |
| Container/recuperação       | Runtime sem segredos administrativos; schema ausente; sinais e perda abrupta; duas instâncias; recuperação de backlog sem monopolizar o banco; guard de produção e dependências do renderer.                                                                             |

Estender `scripts/test-postgres.mjs`/harness para iniciar e encerrar worker e serviços necessários em ambiente descartável, sem reaproveitar volumes ou banco do operador. Relógio e espera de conclusão devem ser controláveis, com prazo e condição observável; evitar testes baseados só em sleeps ou cron real.

Durante o trabalho, rodar `npm test` e arquivos pertinentes a cada alteração, mais integração/e2e do comportamento alterado. Antes de concluir cada entrega: `npm run test:coverage`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run check:messages`; `npm run test:integration` para persistência e `npm run test:e2e` para autenticação/tela/fluxo. O CI continua sem navegador; executar E2E localmente. Também validar builds web/worker e `docker compose config` dos dois ambientes sem imprimir segredos.

Mudanças na interface de espera/status/PDF exigem desenho e implementação delegados a subagente com orientação de UI/UX sênior, conforme [AGENTS.md](../AGENTS.md), e revisão integrada. Reutilizar componentes, D-37/D-42/D-46, responsividade, teclado/leitor de tela e privacidade. Registrar capturas celular/tablet/desktop com conteúdo variado. Este plano documental não cria componentes e não demanda essa delegação agora.

## 6. Virada, retorno e decisões abertas

**Virada proposta:** preparar schema/filas e migrar agendas → subir consumidor com descoberta desabilitada → verificar saúde/autorização → habilitar despacho para tenants sintéticos de teste → comprovar efeitos → remover execução na abertura das páginas → ampliar para os demais dados sintéticos. Evitar modo sombra que grave versões/alertas reais; ensaio sombra apenas compara candidatos sem publicar efeitos.

**Retorno:** parar despacho/aquisição, drenar ou interromper tentativas com prazo e manter solicitações/resultados no banco. Não apagar fila, objetos ou volumes. Reativar gatilho web somente se ele usar o mesmo controle idempotente de ocorrência e não houver consumidor conflitante. Web antiga que desconhece a nova autorização/idempotência não é retorno seguro. Migração de schema pg-boss exige procedimento próprio; não presumir downgrade automático.

Antes das etapas dependentes, discutir e registrar:

1. Mapa físico novo, fronteira mínima de elegibilidade e semântica de revogação, inclusive senha temporária/reset e tarefas em execução.
2. Recuperação de agendas atrasadas, latência esperada de alertas, limites por tenant, timeouts, retries e retenções. Propostas deste documento ainda não são SLA nem decisão de produto.
3. Prova transacional da versão pg-boss escolhida: enqueue na transação ou outbox; grants/maintenance sem DDL no runtime; compatibilidade da conexão externa/pooler.
4. Fluxo assíncrono de PDF, locale de agenda/documento, formato/finalidade de cifra de arquivo e política de regeneração/expurgo; detalhes pendentes de IAM/KMS/recuperação de produção continuam separados.

O ciclo é concluído quando relatórios e notificações funcionam sem visitas, PDFs usam o worker e storage protegido, falhas/reentregas/revogação foram exercitadas e a operação corresponde ao que o painel informa. Isso não conclui todos os módulos RF-01 a RF-30 nem autoriza dados reais em produção.

## 7. Fontes técnicas consultadas

Consulta em **05/11/2026**, somente documentação primária. APIs online podem mudar; validar contra a release fixada antes da implementação.

- [pg-boss — repositório e requisitos](https://github.com/timgit/pg-boss): fila sobre PostgreSQL; referência para compatibilidade de Node/PostgreSQL.
- [Construtor](https://pgboss.io/api/constructor) e [operações](https://pgboss.io/api/ops): inicialização/migração e configuração do processo.
- [Adaptadores transacionais](https://pgboss.io/api/adapters): integração de operações da fila com a transação da aplicação; precisa de prova com os adaptadores locais.
- [Jobs](https://pgboss.io/api/jobs) e [filas](https://pgboss.io/api/queues): retries, concorrência e tratamento de falhas; não substituem idempotência dos efeitos locais/S3.
- [Agendamento](https://pgboss.io/api/scheduling): funcionamento com instância ativa; recuperação de ocorrências é regra explícita da aplicação neste plano.

Referências locais: [arquitetura](arquitetura-tecnica.md), [segurança](seguranca-multitenant.md), [RLS](rls.md), [chaves](criptografia-e-chaves.md), [ambiente local](ambiente-desenvolvimento.md), [configuração](configuracao.md), [administração](administracao-e-manutencao.md), [módulos pendentes](modulos-pendencias.md), [operação](operacao-self-hosted.md) e [testes](estrategia-de-testes.md).
