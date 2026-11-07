# Fundação persistente: identidade, proteção e contas

Atualização em **06/11/2026**: o Compose separado seleciona os targets web/worker otimizados. `VINTILHA_HOMOLOGATION=true` junto de `VINTILHA_SYNTHETIC_DATABASE=true` libera o runtime privado de web/worker e a KEK local nesse ambiente; a flag não seleciona o build nem detecta se os valores informados são reais.

> **D-36 (02/11/2026):** contas deixaram de ser cifradas; só valores financeiros são cifrados. As tabelas e o mapa físico de contas abaixo descrevem o estado inicial; veja [módulos persistentes](modulos-persistentes.md#política-de-cifra-d-36).
>
> **Chave por tenant (02/11/2026, migration `0008`):** valores financeiros usam uma DEK por tenant/finalidade/versão (D-30), registrada em `vintilha.data_keys` e mantida em cache de memória com prazo; o envelope de valores (formato 2) não carrega DEK e não há chamada KMS por registro. O formato v1 abaixo, com DEK nova por revisão, vale agora apenas para os registros de identidade.

Atualização de 02/11/2026: saldos, lançamentos, cartões, planejamento e investimentos foram adicionados em [módulos persistentes](modulos-persistentes.md) (migrations 0003 a 0007). Onde este documento diz que lançamentos e saldos ainda estão no adaptador volátil, valia para o estado inicial desta fatia.

Complemento no mesmo dia: a lacuna do Compose somente web foi corrigida em [ambiente de desenvolvimento](ambiente-desenvolvimento.md). PostgreSQL/RustFS locais, volumes, roles, migrations e bucket agora são preparados por `npm run dev:up`, sem credencial administrativa na web. As instruções manuais e limitações operacionais anteriores abaixo descrevem o estado inicial deste ciclo; produção e os fluxos de documentos permanecem pendentes.

Entrega parcial de 02/11/2026. Substitui a entrada padrão por `/login` e acrescenta `/app/accounts` com persistência PostgreSQL. Em atualização posterior no mesmo dia, a pedido do usuário, foram removidas as rotas e a interface `/demo`, `/sandbox` e `/api/sandbox`. **Não conclui o produto nem libera dados privados reais em produção.** A aplicação privada e as ferramentas deste ciclo recusam produção; desenvolvimento/testes usam somente dados inventados. O [inventário dos 30 RF](evolucao-produto.md) continua vigente.

Atualização posterior em 02/11/2026: a [landing pública](landing-publica.md) ocupa `/`, com CTAs por autorização no servidor. `/login` continua sendo o acesso; a página pública não consulta os dados financeiros de visitantes. A entrada descrita acima registra o estado inicial.

## Fluxo implementado

Provisionamento operacional explícito → login Better Auth → segundo fator quando habilitado → sessão → titularidade exclusiva → contas do próprio espaço. Cadastro público está fechado. Não existe convite, impersonação, promoção do primeiro cadastro ou acesso financeiro do administrador. A permissão financeira não depende de papel de plataforma.

`/app/accounts` permite listar, criar, detalhar, editar/favoritar, arquivar e restaurar. Usa os mesmos casos de uso de contas e componentes visuais aprovados, com adaptador PostgreSQL/Drizzle. Os dados sobrevivem à recriação do adaptador/processo quando banco e chaves são preservados. Repetir criação com a mesma chave não duplica e preserva edições posteriores; versões antigas não sobrescrevem uma revisão nova.

A lista filtra ativas/arquivadas, prioriza favoritas e preserva o caminho de volta ao arquivo. Saldo permanece indisponível; não é zero e não é calculado a partir de histórico inexistente. Lançamentos, categorias/tags, transferências e gráficos anteriores ainda estão no adaptador volátil legado, sem integração à persistência nova. Não aparecem como módulos financeiros concluídos na navegação persistente.

Login tem erro genérico recuperável, autenticação por senha, código TOTP ou código de recuperação. Logout faz navegação completa para descartar estado anterior. Sessão não usa cache em cookie; autorização e titularidade são revalidadas nas operações e antes do commit. Há loading, erro recuperável e not-found em `/app`. Novas mensagens têm pt-BR/en; temas e apresentação usam `AppShell` existente.

Correção de entrada em 04/11/2026: após o login, `/access` é um Route Handler que revalida a sessão e devolve um redirecionamento HTTP 303, vazio e `private, no-store`, para `/app`, `/admin` ou `/change-password`. Não renderiza uma página React intermediária: os logs locais registraram login aceito seguido de Fast Refresh em `/access` e retorno ao formulário. `/login` também encaminha sessões já autorizadas ao destino correto, evitando pedir credenciais novamente após recarregar ou acessar novamente a página. Sessões inválidas continuam sem acesso; falha operacional inesperada em `/access` responde 503 sanitizado. Critérios de regressão: um envio do formulário chega à tela de participante/admin, o salto não entrega HTML, e revisitar `/login` com sessão válida restaura o destino sem novo envio. Cobertura em `tests/api/access-redirect.test.ts` e nos testes de navegador `session.test.ts` e `administration.test.ts`.

## Código e fronteiras

| Caminho | Responsabilidade |
| --- | --- |
| `src/modules/protection/application/encryption.ts` | Contratos internos de envelope e proteção de chaves |
| `src/adapters/crypto` | AES-GCM padrão Node/OpenSSL; provedor de arquivo de desenvolvimento; SDK Google KMS |
| `src/adapters/postgres` | Drizzle, transação autorizada/RLS e repositório cifrado de contas |
| `src/adapters/identity` | Better Auth, armazenamento de identidade cifrado, lookup e contexto autorizado |
| `src/bootstrap/application.ts` | Composição servidor; pools separados de identidade e domínio |
| `src/entrypoints/application.ts`, `http.ts` | Autorização HTTP/página, erros sanitizados e limite de corpo |
| `src/app/login`, `src/app/app`, `src/app/api/auth`, `src/app/api/accounts` | Jornadas e endpoints implementados |
| `migrations` | Duas migrations SQL versionadas, executadas por Drizzle em processo operacional |
| `scripts/provision-user.mts` | Provisionamento atômico de usuário, espaço exclusivo e hash de senha |

SDKs e tipos dos fornecedores permanecem nos adaptadores/composição. UI e casos de uso não conhecem PostgreSQL, Better Auth ou KMS. Não há endpoint genérico para escolher tenant, executar SQL ou decifrar conteúdo.

## Mapeamento físico da primeira entrega

Este é o mapa das **colunas efetivamente criadas**, não de todo o produto. Não há índices financeiros adicionais, datas/mês financeiro, valores, instituições, categorias ou agregados em claro.

| Tabela | Coluna física legível | Política/finalidade e exposição |
| --- | --- | --- |
| `vintilha.tenants` | `id`, `owner_user_id` | D-34 A: IDs opacos; PK e unicidade do titular, um espaço por usuário. Revela a relação de titularidade |
| `vintilha.accounts` | `tenant_id`, `id` | A: PK composta e FK para espaço; existência/contagem e pertencimento |
| `vintilha.accounts` | `version` | A: concorrência e AAD, inteiro positivo |
| `vintilha.accounts` | `envelope` | A/C: estrutura criptográfica legível; payload privado cifrado inclui apelido, instituição, tipo, BRL, favorito e arquivo |
| `vintilha.account_requests` | `tenant_id`, `id`, `account_id` | A: chave de repetição opaca e vínculo necessário; PK composta, unicidade da conta e FK composta impedem relação cruzada |
| `vintilha.account_requests` | `envelope` | Pedido original cifrado para detectar repetição divergente; não há hash simples nem fingerprint em claro |
| `vintilha_identity.records` | `model`, `id`, `tenant_id` | Classificação de identidade revisada: tipo técnico allowlist, UUID e escopo; não é tabela de conteúdo financeiro |
| `vintilha_identity.records` | `owner_model`, `owner_id` | Tipo fixo `user` e FK opaca para identidade proprietária; sessões/credenciais não apontam para usuário inexistente |
| `vintilha_identity.records` | `lookup` | Para usuário: **e-mail legível**, autorizado expressamente. Para sessão/verificação: HMAC-SHA-256 por propósito/versão, chave independente; demais modelos ficam sem lookup |
| `vintilha_identity.records` | `version`, `envelope` | Revisão autenticada e envelope; nome, hash de senha, tokens, IP/user agent, TOTP e recuperação ficam no conteúdo cifrado |
| `vintilha_migrations.__drizzle_migrations` | `id`, `hash`, `created_at` | Controle técnico de migrations do Drizzle, sem payload privado |

Envelopes JSON contêm formato/algoritmo, ID de chave, referência de KEK/versão, DEK protegida, nonce, tag e ciphertext. A relação entre essas colunas e o payload é verificada na abertura. O corpo cifrado também inclui dados necessários à integridade da identidade e das relações.

O schema de identidade usa uma tabela de registros por tipo técnico allowlist do Better Auth, com FK para usuário e unicidade de e-mail/lookup e de tenant do usuário. Não autoriza armazenar módulos financeiros nessa tabela. Seu acesso pré-login tem grants próprios, sem política financeira genérica de tenant: login ocorre antes de existir contexto financeiro. Worker não recebe grant nesse schema. Os predicados são revalidados após abertura; paginação acontece depois do filtro privado. As consultas/counters/mutações de identidade são serializados por lock PostgreSQL, uma escolha conservadora inicial sem promessa de escala.

## Formato criptográfico e limites

O usuário delegou a escolha técnica neste ciclo. Seleção: `node:crypto`/OpenSSL, formato de **registro** JSON v1, AES-256-GCM, nonce CSPRNG de 96 bits e tag de 128 bits. Payload máximo de 1 MiB; o formato não atende streaming de arquivos. AAD usa tupla JSON versionada com tenant, entidade, propósito, revisão, ID da chave e, no conteúdo, referência de KEK. Wrap tem binding separado de finalidade. AAD não substitui autorização nem detecta exclusão/replay integral de versões anteriores.

Formato v1 (hoje só identidade; valores financeiros usam a [DEK por tenant](modulos-persistentes.md#política-de-cifra-d-36)): cada escrita/revisão recebe DEK aleatória nova de 256 bits, sem reutilização entre registros, tenants, finalidades ou versões, e sem cache. A DEK é persistida somente protegida, junto ao envelope; sua cópia temporária é zerada em `finally`, sem promessa de eliminação perfeita da memória pelo runtime. Esta granularidade tem mais chamadas/custo KMS que uma futura DEK reutilizada por tenant/finalidade; reuso exige limites/rotação próprios e não foi implementado.

O provedor local requer arquivo próprio de 32 bytes, regular, não symlink, pertencente ao usuário do processo e sem permissões para grupo/outros. Produção o recusa. A chave HMAC de identidade usa outro arquivo com as mesmas restrições; não se reutiliza KEK como chave de índice. Preservar ambos os arquivos, `AUTH_SECRET` e `INSTALLATION_ID` entre reinícios. Não há chave padrão nem fallback em claro.

O adaptador Google usa o SDK oficial, ADC, AAD e referências de versão. Sua tradução foi testada com cliente falso, **sem requisição cloud**. IAM/ADC, checksums de transporte, limites, auditoria, recuperação e rotação ainda não têm aceite operacional. Não houve criação de recurso, conta, cobrança ou acesso KMS real. Backend autorizado pode decifrar; não é E2EE.

Better Auth 1.7.15 suporta armazenamento de códigos de recuperação plain/encrypted/custom, não a opção `hashed`. Foi usada a opção `encrypted` do SDK, adicionalmente dentro do envelope privado; a documentação anterior condicionava verificadores unidirecionais ao suporte da biblioteca. O código de recuperação é consumido no fluxo testado. Recuperação operacional e concorrência de desafios/ações MFA ainda precisam de aceite mais amplo antes de produção. Complemento posterior: a [primeira fatia administrativa](administracao-e-manutencao.md) entrega gestão de participantes; MFA administrativo não é obrigatório no beta.

## RLS e processos

Roles da primeira implementação: `vintilha_web`, `vintilha_worker`, `vintilha_migrator`. Devem existir antes das migrations, provisionadas por identidade operacional; nenhuma senha é fornecida no repositório. Runtime sem superuser, BYPASSRLS, ownership, memberships, CREATE ROLE/DB, replicação, DDL, DELETE ou TRUNCATE nos dados financeiros. Grants de sessão/identidade são distintos dos financeiros.

Cada transação financeira revalida a identidade de execução da conexão, define `vintilha.tenant_id` com `set_config(..., true)` e confere `owner_user_id` contra o ator autenticado. Contas/espaços/pedidos têm ENABLE/FORCE RLS, `USING` e `WITH CHECK`. Ausência de contexto não devolve linhas; contexto inválido falha. Commit/rollback não deixam contexto no pool. RLS confia no backend e não contém seu comprometimento total.

`src/instrumentation.ts` recusa `DATABASE_ADMIN_URL`/`DATABASE_MIGRATIONS_URL` preenchidos na inicialização web. O validador distingue web, worker, migrations e manutenção. Migrations exigem `DATABASE_MIGRATIONS_URL`, sem fallback para `DATABASE_URL`; manutenção exige sua URL própria. A conexão de worker só pode usar o fallback normal documentado, nunca o administrativo. Verificações de sintaxe não comprovam conectividade, grants, TLS ou proteção operacional.

## Executar a primeira fatia persistente

O fluxo recomendado agora é `npm run dev:up`, que prepara o [ambiente PostgreSQL/RustFS/web](ambiente-desenvolvimento.md) com roles, migrations e chaves privadas de desenvolvimento. As instruções manuais abaixo continuam referência para execução fora desse Compose, com configuração operacional e de runtime separadas. Não são instalação de produção e não exigem colocar credenciais ou dados reais no chat.

Separar configuração de runtime da operacional fora da imagem e do alcance do processo web. Runtime usa `DATABASE_URL` restrita, `APP_URL`, `AUTH_SECRET`, `INSTALLATION_ID`, `ENCRYPTION_KEY_PROVIDER=local`, `LOCAL_KEK_PATH`, `AUTH_INDEX_KEY_PATH`, `VINTILHA_APP_ENABLED=true`. Somente ferramentas operacionais recebem `DATABASE_MIGRATIONS_URL` e `VINTILHA_SYNTHETIC_DATABASE=true`. Não compartilhar `env_file` operacional com web/worker.

```sh
# Ferramenta operacional: ambiente explicitamente fornecido pelo operador.
node --env-file=/caminho/operacional.env --import tsx scripts/migrate-synthetic.mts
# JSON de desenvolvimento: email, name, password. Arquivo privado fora do Git;
# não passar senha em argumentos, histórico do shell ou exemplos versionados.
node --env-file=/caminho/operacional.env --import tsx scripts/provision-user.mts < /caminho/usuario-sintetico.json
# Em outro processo, somente com o ambiente restrito de runtime:
npm run dev
```

O provisionamento exige a role migrator e é atômico: usuário, espaço exclusivo e credencial cifrada. O comando de usuário não cria admin de plataforma; o [bootstrap próprio](administracao-e-manutencao.md#primeira-fatia-entregue--operação-do-beta) o provisiona explicitamente. Não há primeiro usuário público privilegiado. Configurar MFA por fluxo Better Auth está testado no backend; a gestão geral de segurança e recuperação do proprietário continuam pendentes; o bootstrap administrativo e senhas temporárias de participantes foram acrescentados no complemento de [administração](administracao-e-manutencao.md). O login já atende usuários com MFA habilitado.

`npm run check:runtime -- web|worker|migrations|maintenance` verifica sintaxe e fronteiras de configuração, sem conexão ou provisionamento. Erros mostram nomes de variáveis, nunca seus valores. O Compose normal de produção ainda não distribui finanças prontas e bloqueia a aplicação privada; o Compose separado de homologação libera a aplicação privada somente com as flags descritas em [ambiente de homologação](ambiente-homologacao.md). O Compose local atual já prepara a infraestrutura desta fatia, conforme o guia próprio.

## Limpeza de demonstração solicitada

Removidos o container `finances-web-1`, a rede `finances_default` e nove tags de imagens de demonstração (finances-web e vintilha-select/ui/demo-access/cycle1/stage-a). Não havia volumes associados ao container. Não foram apagados volumes, caches genéricos nem recursos de outros projetos. Nenhum banco externo foi acessado. Testes novos criam e removem seu próprio PostgreSQL, servidor Next e arquivos de chave temporários.

Em pedido posterior, foram removidas as interfaces, fixtures, rotas e APIs de demo/sandbox. Testes E2E antigos permanecem apenas como registros históricos; a suíte de integração cobre a fatia persistente. A home padrão redireciona ao login. O catálogo informa a cobertura persistente. Não se iniciou serviço permanente de demonstração nem se criou instalação financeira privada persistente neste ambiente. Servidores temporários foram usados apenas nos testes e encerrados.

## Verificações

Executadas em 02/11/2026, Node 22.22.3/macOS e PostgreSQL 18.3 Linux arm64 em Docker temporário com digest fixado. Não se usa `.env` pessoal nem banco existente.

| Comando/verificação | Resultado e alcance |
| --- | --- |
| `npm run test` | **67/67**: regressão de domínio/casos de uso, configuração por processo, vetor conhecido AES-256-GCM, adulteração de envelope/AAD, separação de chaves, falha sanitizada e arquivos locais restritos. Não é auditoria criptográfica externa |
| `npm run test:integration` | **12/12** no código final: migrations repetidas, persistência entre instâncias de adaptador, duas roles e dois tenants, RLS sem filtro, escrita/FK cruzadas, contexto ausente/inválido, rollback/pool, privilégio/ownership recusados, repetição/versões, falha de chave e ciphertext movido. Login real Better Auth, cadastro fechado, dois usuários, logout/revogação, TOTP e recuperação. Não testa provedor cloud |
| Navegador dentro da integração | Login, criação/edição, filtro ativas/arquivadas, restauração, recarga e logout; demo/sandbox ausentes (404) e API privada sem sessão 401. Jornada principal em pt-BR/360 px; detalhe em **12 combinações** pt-BR/en × claro/escuro × 360/768/1440, sem overflow e sem violações axe nas regras executadas. Capturas pt-BR clara 360/en escura 1440 inspecionadas; não é certificação WCAG |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` | Regressão legada integral: **114/117** passaram. As três falhas eram seletores anteriores à composição já existente (apelido junto ao tipo de conta e dois atalhos de limpar filtros). Foram atualizados para a informação completa e para o link no alerta correspondente |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- --grep 'filters and privacy persist\|income, pending posting'` | **3/3** passaram na repetição direcionada. Não houve outra execução integral dos 117 após esse ajuste de testes; mudanças posteriores na área persistente foram verificadas pela integração |
| Lint, typecheck, check:messages, format:check e build | Passaram. **490 chaves** pt-BR/en equivalentes e não vazias. Build standalone compilou e tipou; produção privada continua recusada, não foi implantada |
| `npm audit --omit=dev` | Zero vulnerabilidades reportadas nas dependências de produção nesta consulta; a instalação manteve os 16 avisos moderados da cadeia de desenvolvimento já registrada. Sem correção forçada de versões |
| Fronteira operacional | Migrations e provisionamento recusaram configuração sem URL dedicada (exit 1), com entrada sintética válida, sem fallback para `DATABASE_URL`. Nenhuma conexão real de operador foi usada |
| Documentação | **327 links locais** e suas âncoras conferidos, zero erros; `git diff --check` passou |

A revisão encontrou e acrescentou o teste de uma role dona da tabela depois de revogar CREATE no schema: o runtime agora confere ownership explicitamente. O teste restaura owner e grants ao terminar. Uma execução intermediária revelou que alterar owner remove grants explícitos; a fixture foi corrigida e a suíte final passou. Falhas iniciais da matriz de tema vieram da chave de preferência usada pelo teste; a verificação final usa `vintilha-theme`. Nenhuma falha foi mascarada por retry automático.

Limites atuais: sem aceite de produção, backup/restauração, IAM/KMS real, fluxos de anexos/PDFs cifrados e autorizados por tenant, pg-boss/worker, Meu Pluggy, OpenAI, brapi, CSV/OFX de entrada, API pública/MCP, administração operacional completa ou planos pagos. A infraestrutura RustFS/S3 local foi entregue no complemento deste ciclo; isso não conclui documentos. CSV filtrado anterior não é portabilidade integral. Não há teste com leitor de tela manual, dispositivo físico, Safari/Firefox ou topologia externa. Catálogo RF-01 a RF-30 permanece completo e pendente onde não implementado.

Próximo ciclo concreto: persistir o ledger por registros cifrados/relacionamentos compostos, conectar os fluxos existentes a `/app/transactions`/organização e implementar referência inicial/revisão/saldo D-28 com evidências. Depois cartões/conciliação, planejamento, patrimônio, importação/relatórios e adaptadores, conforme [sequência](evolucao-produto.md).

## Fontes e versões

Consultadas em 02/11/2026: [Node crypto](https://nodejs.org/docs/latest-v22.x/api/crypto.html), [envelope Google](https://docs.cloud.google.com/kms/docs/envelope-encryption), [SDK KMS](https://docs.cloud.google.com/nodejs/docs/reference/kms/latest/kms/v1.keymanagementserviceclient), [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [Drizzle PostgreSQL](https://orm.drizzle.team/docs/get-started-postgresql), [Better Auth adaptador](https://better-auth.com/docs/guides/create-a-db-adapter) e [schema](https://better-auth.com/docs/concepts/database). Versões estáveis consultadas no npm oficial e fixadas no lockfile: Drizzle 0.45.4, pg 8.23.1, KMS 6.3.0, Better Auth 1.7.15, tsx 4.23.15. Não se adotou o RC Drizzle sugerido na página atual.
