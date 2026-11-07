# Administração e credenciais de manutenção

**Estado em 04/11/2026:** o [painel administrativo](painel-administrativo.md) substitui a primeira fatia na interface e acrescenta edição e exclusão de contas, encerramento de sessões, verificação das integrações, auditoria consultável e checklist de prontidão. Nos trechos abaixo, o que ele alterou está indicado.

**Estado em 02/11/2026:** primeira fatia administrativa implementada somente para desenvolvimento com dados sintéticos: identidade separada, bootstrap operacional, `/admin`, `/admin/users`, gestão de acesso e auditoria. Nenhuma conta administrativa foi criada no banco persistente do operador neste ciclo; os testes usam banco descartável. Produção privada continua bloqueada.

**D-39 — beta fechado:** um único administrador humano, o proprietário, com conta/e-mail separados dos participantes e navegação própria sem módulos financeiros. Login administrativo por e-mail e senha, sem MFA obrigatório. Cadastro público fechado. O painel é o caminho principal para criar participantes; o proprietário escolhe e entrega pessoalmente a senha inicial ou temporária. A conta tem uma flag persistente de troca obrigatória verificada no servidor; enquanto pendente, só pode trocar a senha ou sair.

Esta página detalha responsabilidades de administração e a necessidade de credenciais administrativas fora da execução normal. Complementa [operação](operacao-self-hosted.md), [RLS](rls.md), [configuração](configuracao.md) e [chaves](criptografia-e-chaves.md).

## Restrição confirmada — D-29/D-31

Cada usuário possui um espaço exclusivo; não há participação em outro espaço. Admin não pode obter permissão financeira em espaço alheio, impersonar usuário, ler/exportar dados, abrir anexos, chamar IA sobre conteúdo alheio ou editar contas bancárias/lançamentos de terceiros. “Apagar/editar contas” no contexto administrativo significa gerenciar a **conta de acesso** e os estados operacionais da plataforma, nunca entrar na carteira financeira.

O painel poderá apresentar identificador opaco do usuário/conexão, provedor (por exemplo Pluggy), estado e saúde operacional mínima. Tokens, segredos, payloads, instituição/produto bancário vinculado e qualquer conteúdo financeiro ficam fora dessa visão. O schema físico deve seguir a [classificação de metadados aprovada](metadados-consultaveis.md); a identificação necessária para gestão de usuários e a retenção ainda serão especificadas, sem inferir acesso adicional. A exclusão de contas foi pedida pelo usuário em 04/11/2026 e apaga o espaço do titular sem que o administrador o leia; ver [painel administrativo](painel-administrativo.md#exclusão-de-conta).

## Uma pessoa, identidades com finalidades distintas

| Identidade | Uso previsto | Limites |
| --- | --- | --- |
| Administrador do aplicativo | Conta administrativa do proprietário, com e-mail separado e área própria. | No beta, login por e-mail e senha; recuperação ainda a definir. Não equivale a uma conexão administrativa PostgreSQL nem a uma credencial KMS. |
| Aplicação, `vintilha_web` | Consultas e alterações do domínio por repositórios autorizados. | Grants mínimos, RLS e contexto transacional; sem ownership, `BYPASSRLS`, superusuário, DDL ou capacidade de assumir roles administrativas. |
| Worker | Jobs autorizados por tenant, sincronização, relatórios e rotinas da fila. | Mesmo isolamento nos dados de domínio; permissões próprias no schema da fila, sem liberar todas as tabelas privadas. |
| Migrações, `vintilha_migrator` | Criar/alterar o schema da aplicação, índices, políticas e grants versionados. | Processo de deploy separado, permissões limitadas aos objetos administrados; credencial ausente de web/worker. |
| Manutenção, por exemplo `finances_maintenance` | Diagnóstico, backup/restauração e reparos que exigem acesso excepcional. | Acesso operacional controlado, com privilégios adequados à tarefa; não é a conexão padrão da aplicação nem exige superusuário como premissa. |
| Identidade de execução Google Cloud | Operações criptográficas do KeyProvider em produção. | Acesso mínimo ao recurso KMS necessário, sem administração, alteração de IAM ou destruição de chaves. |
| Operador de infraestrutura | Provisionar recursos, gerir permissões e executar recuperação excepcional. | Acesso humano protegido; ações cloud/storage/banco seguem permissões próprias, sem distribuir esses poderes ao runtime. |

Uma pessoa pode operar essas identidades sem compartilhar uma credencial irrestrita entre processos. As identidades técnicas não são novos administradores humanos.

Privilégio administrativo no banco pode permitir ler ciphertext e metadados de vários tenants ou modificar as políticas. Isso não fornece, por si só, permissão KMS para decifrar o conteúdo. Quem controla o backend e suas permissões de decifragem continua dentro da fronteira de confiança; este modelo não é E2EE.

## Catálogo desejado (parcial) de funções no aplicativo

O catálogo abaixo continua desejado e parcial; somente as ações descritas em “Primeira fatia entregue” estão implementadas. O painel deve oferecer ações definidas, autorizadas no servidor e auditadas. Sua navegação não recebe credenciais operacionais do banco, S3 ou KMS.

| Função | Comportamento esperado |
| --- | --- |
| Saúde da instalação | Versão, conectividade de banco/storage/fila e situação das integrações; erros sanitizados, sem revelar DSNs ou segredos. |
| Usuários e tenants | Criar contas de acesso principalmente no painel do beta e gerenciar bloqueio e estados, sem participação financeira cruzada; cadastro público fechado. O proprietário entrega credenciais pessoalmente; senha inicial e temporária com troca obrigatória já implementadas. |
| Sessões e acessos | Revogar sessões/tokens e revisar acessos administrativos; recuperação de conta por procedimento próprio. |
| Sincronização e jobs | Consultar estado, pausar agendas e solicitar cancelamento ou nova tentativa quando suportados, com tenant, autorização atual e idempotência. |
| Configuração de integrações | Indicar configuração ausente/inválida, estado e consumo operacional; configuração de segredos segue o contrato de ambiente, sem recuperar seus valores pela interface. |
| Consumo e limites | Acompanhar jobs, armazenamento e uso estimado de IA/provedores, respeitando a classificação dos metadados e sem expor conteúdo financeiro. |
| Backup e recuperação | Ver última cópia, resultado, retenção e último teste de restauração; ações privilegiadas encaminham a rotinas operacionais separadas. |
| Auditoria e diagnóstico | Consultar ações relevantes e gerar diagnóstico sanitizado, com filtros por período, ator, tenant e resultado autorizados. |

Ser admin de plataforma não concede automaticamente acesso financeiro a todos os tenants. Telas, exportações e consultas financeiras continuam exigindo titularidade do próprio tenant e permissão da operação; não haverá impersonação silenciosa, console SQL nem endpoint genérico de decifragem no painel. O catálogo exato de permissões será detalhado com o modelo de usuários/espaços.

## Funções operacionais de manutenção

Estas operações ficam em ferramentas/processos próprios, com interfaces internas quando usarem casos de uso da aplicação. O painel pode mostrar resultados ou solicitar uma rotina autorizada; não carrega a credencial privilegiada para executá-la no processo web.

| Operação | Cuidados e resultado esperado |
| --- | --- |
| Provisionamento e migrações | Aplicar schema/índices/políticas/grants versionados, incluindo preparação do schema da fila; validar compatibilidade e plano de recuperação antes de atualizar. |
| Verificação de RLS | Conferir ownership, roles, memberships, grants e políticas com a identidade real do runtime; testar dois tenants e conexões reutilizadas. |
| Backup completo | Copiar o conjunto de dados esperado de todos os tenants, ciphertext, DEKs protegidas e objetos referenciados, com manifesto e verificação de completude. |
| Restauração | Restaurar em ambiente isolado, validar relações, objetos, grants/RLS e recuperação de chaves antes de substituir uma instalação. |
| Diagnóstico de banco | Investigar índices, locks, conexões e planos de consulta sem incluir conteúdo privado ou parâmetros sensíveis nos relatórios. |
| Reprocessamento e reparos | Backfills, reconciliação técnica e reconstrução de resumos cifrados por tenant, com prévia de impacto, rastreabilidade e execução idempotente quando aplicável. |
| Manutenção de objetos | Verificar referências ausentes e possíveis órfãos; excluir apenas após confirmação de referência/retenção, prévia e margem de segurança para uploads/jobs em andamento e backups. |
| Ciclo de chaves | Coordenar rotação/rewrap e verificação de backups; permissões KMS específicas e controle de versões, sem presumir que girar KEK recifra todo o conteúdo. |
| Incidente e recuperação de acesso | Revogar credenciais/sessões afetadas, interromper rotinas quando necessário, tratar DEKs em cache e restaurar acesso por procedimento documentado. |

Reparos que precisem abrir dados usam o EncryptionService/KeyProvider e uma identidade explicitamente autorizada para a tarefa. A credencial administrativa PostgreSQL não ganha acesso KMS automaticamente; não copiar DEKs em claro para scripts, logs ou dumps.

Backups precisam de atenção especial com RLS: `pg_dump` normalmente exige acesso que não omita linhas e falha se os privilégios forem insuficientes. Não resolver uma falha habilitando dump parcial por tenant e chamando-o de backup completo. Definir a identidade de backup e testar contagens/manifestos e restauração. [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)

## Configuração e entrega das credenciais

O [contrato de configuração](configuracao.md) distingue:

- `DATABASE_URL`: execução normal, role restrita.
- `DATABASE_WORKER_URL`: conexão específica do worker quando necessária, com privilégios compatíveis e isolamento do domínio.
- `DATABASE_MIGRATIONS_URL`: credencial administrativa de schema, fornecida somente ao processo de migração.
- `DATABASE_ADMIN_URL`: credencial de manutenção, fornecida somente à ferramenta operacional que a exigir.

As duas últimas podem ficar ausentes quando suas ferramentas não estiverem em uso; a ferramenta correspondente exige configuração explícita e falha sem ela. **Não há fallback administrativo para `DATABASE_URL`**, nem recomendação de elevar a role normal para simplificar instalação.

As conexões continuam vindo de `.env`/ambiente, conforme D-15. Em produção, separar a configuração operacional da configuração injetada no web/worker: esses processos não recebem variáveis administrativas nem conseguem ler o arquivo operacional. Não compartilhar indiscriminadamente um `env_file` contendo todos os segredos, nem incluir arquivos de ambiente em imagens. Migração não é executada automaticamente pela inicialização da aplicação com uma credencial privilegiada permanente.

Credenciais S3 e IAM/KMS são independentes da URL PostgreSQL. Fornecer a cada processo apenas o necessário; a identidade normal KMS não administra as chaves. [IAM do Cloud KMS](https://docs.cloud.google.com/kms/docs/iam)

No serviço gerenciado, validar os privilégios realmente disponíveis e as conexões apropriadas para cada operação. Não depender de acesso ao superusuário interno do fornecedor nem confundir chave `service_role` do Supabase com uma URL de conexão PostgreSQL. [Roles do Supabase](https://supabase.com/docs/guides/database/postgres/roles)

## Primeiro acesso, recuperação e auditoria

- Provisionar explicitamente o proprietário durante uma instalação controlada; não promover automaticamente o primeiro cadastro público, não fornecer senha padrão nem expor bootstrap reutilizável.
- No beta, exigir e-mail e senha na conta administrativa, conforme D-39. Definir recuperação controlada de acesso; não criar uma conta oculta ou uma senha universal de emergência.
- Reautenticar para ações administrativas sensíveis, com confirmação específica de impacto para exclusão/restauração e prévia/backup quando aplicável. Não é exigido um segundo administrador humano.
- Registrar ator humano ou identidade técnica, ação, horário, tenant/escopo, justificativa quando necessária e resultado; registrar referências, não conteúdo financeiro, tokens, senhas ou chaves. Identidade técnica deve poder ser associada à execução/deploy que a utilizou.
- Proteger auditoria contra alteração pela aplicação comum e manter cópia operacional independente conforme retenção a definir. Isso não promete impedir adulteração por quem controla toda a infraestrutura.
- Rotacionar/revogar credenciais operacionais quando houver comprometimento; testar recuperação sem depender exclusivamente da sessão ainda aberta do administrador.

## Pendências e aceite

A fatia abaixo define roles/grants de desenvolvimento, bootstrap e gestão de participantes. Permanecem pendentes: recuperação do próprio administrador, retenção, cópia independente da auditoria, backup/restauração, IAM/KMS real, worker e serviços externos. A exclusão de conta já pede de novo a senha do administrador. As propostas operacionais acima não representam esses serviços implementados.

O aceite exige demonstrar que web/worker não recebem credenciais administrativas, não elevam sua role e mantêm RLS; usuário comum não executa ações administrativas; conta admin não contorna o acesso financeiro; migrações exigem identidade própria; manutenção e recuperação deixam auditoria sanitizada; backup/restauração cobrem todos os tenants esperados sem perder políticas, objetos ou chaves necessárias. Ver [critérios de entrega](entrega-e-aceite.md).

## Primeira fatia entregue — operação do beta

1. Atualize o schema pelo processo operacional de migrations (`npm run dev:up` prepara a migration `0009_administration`). Web e worker não recebem a conexão migrator.
2. Prepare fora do Git um JSON privado com `email`, `name` e `password`, usando identidade sintética e senha própria de 12 a 128 caracteres. Use e-mail diferente da futura conta pessoal do proprietário. Não passe a senha em argumento ou histórico do shell; não a publique em logs/chat.
3. Execute `npm run dev:provision-admin < /caminho/privado/admin-sintetico.json`; no servidor separado de homologação, use `npm run homolog:provision-admin < /caminho/privado/admin-sintetico.json`. Alternativa fora do Compose: `node --env-file=/caminho/operacional.env --import tsx scripts/provision-admin.mts < /caminho/privado/admin-sintetico.json`. A configuração exige desenvolvimento sintético, chaves de identidade e `DATABASE_MIGRATIONS_URL` explícita. O programa imprime somente ID ou falha sanitizada. O JSON deve ter permissões privadas e ser descartado pelo operador após a entrega segura.
4. Entre em `/login`. O proprietário vai para `/admin`; não recebe tenant financeiro. O índice único no banco impede um segundo administrador. Não há endpoint de promoção, primeiro usuário privilegiado, senha padrão, cadastro público ou bootstrap HTTP.
5. Em `/admin/users`, crie o participante e entregue as credenciais pessoalmente. Nome e e-mail identificam a conta de acesso; nenhum detalhe financeiro aparece. O participante recebe um espaço exclusivo vazio e `must_change_password=true`.
6. Ao entrar, o participante vai a `/change-password`. Informe a senha inicial/temporária e uma nova senha diferente, com confirmação. A operação atômica atualiza o hash cifrado, limpa a flag, revoga todas as sessões e grava auditoria; depois exige novo login. Nunca há liberação otimista no cliente.
7. Bloquear impede novas sessões e revoga as existentes. Reativar permite novo login e preserva a flag. Definir senha temporária substitui a credencial, exige troca e revoga as sessões; não desbloqueia uma conta bloqueada. O painel não pode bloquear/resetar nem excluir o administrador. A [exclusão definitiva](painel-administrativo.md#exclusão-de-conta) foi acrescentada em 04/11/2026. A redefinição de senha não desativa o MFA opcional já habilitado pelo participante.

O comando legado `dev:provision` continua como ferramenta operacional para participante sintético e agora também exige troca inicial. Contas existentes recebem a flag pendente na migration; nenhuma é promovida. A migration revoga sessões e desafios anteriores, sem prova da época da autenticação/vínculo de titular; usuários precisam entrar novamente. Não se apagam dados financeiros para migrar esta fatia.

### Fronteiras e esquema físico

- `vintilha_identity.access_accounts`: ID do usuário, constante de modelo `user` para FK, papel (`participant`/`administrator`), `blocked`, `must_change_password` e data de criação legíveis, mais `auth_valid_after` (época mínima de início de autenticação). Nenhum valor financeiro. Web consulta, insere somente o ID com defaults de participante e altera somente bloqueio/flag/época de autenticação; não pode alterar/inserir papel nem truncar. Desde a migration `0013_admin_console`, pode apagar participante, e um gatilho recusa apagar o administrador. Worker não tem acesso a este schema.
- `vintilha_identity.records`: identidade/credencial/sessões continuam no envelope existente; e-mail de cadastro permanece legível no índice aprovado. Desafios MFA/dispositivos confiáveis usam `owner_id` vinculado ao titular, com índice para revogação filtrada no banco e época de início de autenticação no envelope. Nomes são lidos só para gestão das contas; hashes e sessões nunca saem pelos DTOs administrativos.
- `vintilha_identity.audit_events`: UUID, ator, alvo, ação em enumeração fechada e data. Registra bootstrap, criação, bloqueio, reativação, senha temporária e troca pelo titular **concluídos**. Sem payload livre, senha, hash, token, e-mail ou conteúdo financeiro. Cada evento é confirmado na transação da ação. Web só tem SELECT/INSERT; sem UPDATE/DELETE/TRUNCATE. Desde a migration `0013_admin_console`, inclui edição, encerramento de sessões, exclusão e logins concluídos, e não tem FK para as contas, para sobreviver à exclusão; o painel [filtra e pagina](painel-administrativo.md#auditoria) a trilha inteira. Negativas de autorização/validação não são persistidas nesta fatia; retenção e cópia independente ainda pendentes.
- Web recebe INSERT somente nas colunas de identificação de `vintilha.tenants` para criar o espaço vazio do participante e, desde a migration `0013_admin_console`, DELETE para apagá-lo por cascata na exclusão da conta. FORCE RLS e a política transacional são preservados; nenhum grant financeiro global, role operacional ou credencial nova chega à web. O guard financeiro confere participante, bloqueio, flag e titularidade; ser administrador nunca concede contexto financeiro.
- `BetterAuthAccess` centraliza a identidade/política após o login. Páginas e APIs a consultam; casos de uso financeiros e `TenantDatabase` revalidam o acesso. O adapter administrativo revalida sessão/papel sob o lock transacional antes de ler ou mutar. A flag não é campo editável nos endpoints públicos. O início da requisição de autenticação é carimbado pelo servidor e comparado à época de revogação na criação da sessão ou desafio MFA, recusando logins em andamento anteriores ao bloqueio/reset/troca. Desafios MFA/dispositivos confiáveis associados ao titular também são removidos. Os relógios dos processos devem estar sincronizados; esta fatia usa o processo web local.
- A entrada HTTP do SDK expõe somente login/logout/sessão e os fluxos MFA existentes. Gestão MFA é restrita a participantes liberados. Alteração/reset de senha e edição de perfil por caminhos alternativos do SDK não são expostos; a troca usa `/api/access/change-password`, com origem e JSON limitados.

Desde 04/11/2026, a tela de [Integrações](painel-administrativo.md#integrações) verifica na requisição banco, armazenamento e chaves, e mostra os demais serviços como não implementados. Isso não comprova sincronização, consumo, backup ou restauração; não há indicadores simulados dessas áreas.

### Validação desta fatia

A suíte de integração usa PostgreSQL Docker descartável e Chrome, identidades e senhas exclusivamente sintéticas. Cobre bootstrap único sem tenant, login administrativo sem desafio MFA, cadastro fechado, papel imutável pela web, acesso administrativo negado ao participante, criação/duplicidade, bloqueio/reativação, reset, troca obrigatória, acesso direto a páginas/APIs, revogação de contexto/sessões/desafios, troca concorrente (uma única confirmação), rollback integral se a auditoria falhar e preservação da conta financeira após recuperação. Inspeciona a auditoria e os grants. A matriz de telas administrativas e troca verifica pt-BR/en, claro/escuro e larguras 360/768/1440 com axe e overflow. Os resultados executados são registrados no aceite; estes testes não constituem auditoria externa nem aceite operacional de produção.


### Diagnóstico do provisionamento

`dev:provision-admin` e `dev:provision` validam o JSON no host antes de consultar o Docker ou preparar configuração privada. Entrada vazia, JSON/UTF-8 inválido, limite de 4.096 bytes, campos extras, e-mail/nome inválidos e senha ausente/curta/longa têm mensagens específicas. Nome exige 1–80 caracteres e senha 12–128; todos os campos inválidos são apresentados juntos. A validação se repete no processo operacional, inclusive para execução direta dos scripts.

Exemplo para senha curta, sem ecoar a senha informada:

```text
Não foi possível criar o administrador.
- Senha muito curta no campo password: o mínimo é 12 caracteres e o máximo é 128. Corrija o JSON e execute novamente.
```

Erros operacionais distinguem administrador já existente, e-mail já utilizado, role incorreta, configuração inválida, autenticação/permissão/conectividade do PostgreSQL, schema desatualizado e falha das chaves. Cada mensagem orienta a correção; erros desconhecidos permanecem sanitizados. Os diagnósticos da aplicação não imprimem valores de entrada, senha, hash, token, SQL, DSN, caminho privado ou mensagem bruta do fornecedor. Falhas continuam encerrando o comando com código 1.

O idioma padrão do terminal é pt-BR. Para inglês, use `VINTILHA_CLI_LOCALE=en npm run dev:provision-admin < /caminho/privado/admin-sintetico.json`; o Compose encaminha essa preferência ao processo operacional. Os comandos de desenvolvimento reconstroem a imagem de provisionamento com cache (`run --build`) após a validação, evitando executar scripts antigos. A entrada é encaminhada somente por stdin em memória, sem senha em argumentos ou arquivo intermediário. Não há criação de conta durante os testes de entrada inválida.
