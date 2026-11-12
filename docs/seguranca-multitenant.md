# Segurança multi-tenant

## Fronteiras de acesso

Cada pessoa tem um único tenant exclusivo (D-29). Toda operação privada exige autorização do titular e escopo explícito no caso de uso, adaptador, fila, arquivo e cache. Um ID opaco ou tenant fornecido pelo cliente não comprova autorização.

O administrador gerencia a plataforma e informações operacionais sanitizadas. Não lê, edita ou assume dados financeiros de outros usuários (D-31). Web e worker não recebem credenciais de migração/manutenção; essas operações usam processos e roles separados. A exclusão autorizada de uma conta remove seu tenant por cascata, sem leitura administrativa dos dados (D-49).

O worker reconstitui acesso limitado ao proprietário, tenant e finalidade da tarefa. Bloqueio, elegibilidade e revogação são revalidados antes de operar. Leia o [guia de RLS](rls.md) para roles, contexto transacional e requisitos de tabelas novas.

## Dados protegidos

- D-36: somente valores financeiros são cifrados; datas, categorias, nomes, descrições e demais metadados ficam legíveis e consultáveis. Valores, saldos, limites, custos, quantidades e agregados financeiros não podem ser persistidos em claro.
- Dados financeiros usam AES-256-GCM com envelope e DEKs separadas por tenant, finalidade e versão. A chave mestra de produção usa Google Cloud KMS; o backend autorizado pode decifrar. Não há promessa de E2EE.
- A KEK local é permitida em desenvolvimento e na homologação sintética isolada. Não colocá-la em imagem, `.env` versionado ou serviço web/worker de produção.
- Anexos e PDFs são cifrados antes do upload a object storage privado. O worker gera PDFs a partir de uma versão autorizada; o download entrega apenas artefato pronto.
- Tokens e segredos externos ficam no servidor e apenas no processo que os utiliza. Logs, erros, filas e auditoria carregam referências sanitizadas, não conteúdo financeiro.
- E-mail de cadastro pode ficar legível conforme aprovação expressa. Essa exceção não autoriza expor outros dados de autenticação ou conteúdo financeiro; ver [classificação de autenticação](classificacao-autenticacao.md).

O cache de cotações e catálogo de tickers públicos é compartilhado no Redis/PostgreSQL, sem tenant, e não contém posições ou dados pessoais. A consulta continua autorizada pelo caso de uso da pessoa. Ver [dados de mercado](dados-de-mercado.md).

As consultas financeiras privadas usam o `QueryClient` do TanStack Query somente na memória da aba autenticada, com escopo por tenant e janela de frescor de 60 segundos. O cache cobre visão geral, contas, movimentações, importações, cartões e encargos, Planejamento, Investimentos, patrimônio líquido e os detalhes de contas, movimentações, importações, cartões, ativos, conciliações, partilhas e relatórios. As respostas limitam campos e coleções aos dados usados na tela, sem persistir no dispositivo.

A sincronização por entidades ([plano](sincronizacao-por-entidades.md)) expõe `GET /api/sync/snapshot` e `GET /api/sync/changes` somente à sessão por cookie, com `Cache-Control: private, no-store`. Cada coleção exige a capacidade de leitura do seu módulo: o snapshot recusa o pedido inteiro, e o feed omite as coleções não autorizadas. As escritas confirmadas acrescentam `sync: { cursor, changes }` com as entidades alteradas. O registro de mudanças (`vintilha.sync_changes`) guarda só metadados (coleção lógica, ID, versão, operação), sem valores, nomes ou descrições. Open Finance, conteúdo de relatórios, tokens de API e registros de idempotência ficam fora. Tokens de API e MCP não acessam `/api/sync`.

O cache do navegador é apenas uma otimização: cada Route Handler revalida a sessão, e cada caso de uso revalida autorização e tenant no servidor. Respostas privadas mantêm `Cache-Control: private, no-store`, e as consultas cliente usam `fetch` com `cache: no-store`. Uma escrita confirmada invalida apenas os prefixos afetados; pré-visualizações não invalidam. Respostas de sessão expirada ou troca obrigatória de senha apagam consultas privadas e notificam outras abas; falta de permissão (`403 forbidden`) não descarta uma sessão válida. Logout, desmontagem da área privada e troca de tenant também limpam o cache. Nenhum dado privado vai para localStorage, IndexedDB ou service worker. Ver [arquitetura técnica](arquitetura-tecnica.md#cache-de-consultas-privadas-no-navegador).

## Fornecedores

Polp/Celcoin está disponível apenas em sandbox sintético selecionado no servidor, sem persistir CPF. OpenAI não faz chamadas de produto atualmente. O uso habilitado de IA poderá enviar à OpenAI somente o contexto necessário e autorizado. A brapi recebe consultas de dados públicos de mercado. O adaptador Brevo opera no worker, mas **nenhum fluxo do produto envia e-mail**. Isso não equivale a uma operação integralmente local quando esses serviços forem habilitados.

## Bloqueio de produção privada

Desenvolvimento e homologação usam dados financeiros pessoais sintéticos. Builds otimizados e flags de homologação não detectam se uma pessoa inseriu dados reais. Antes de habilitar uso privado real, é necessário concluir e aceitar:

- IAM/ADC e chaves KMS reais, incluindo rotação, revogação e recuperação;
- backup/restauração testados junto às chaves, dados e políticas de acesso;
- limites de retenção, recuperação de falhas e operação dos serviços externos;
- validação da topologia e das credenciais de produção sem privilégios em web/worker;
- testes de isolamento em todas as superfícies privadas e revisão do mapeamento físico.

Não alegar proteção contra quem controla integralmente o backend autorizado ou suas permissões de uso das chaves. Decisões e critérios estão em [criptografia e chaves](criptografia-e-chaves.md), [administração/manutenção](administracao-e-manutencao.md) e [entrega e aceite](entrega-e-aceite.md).
