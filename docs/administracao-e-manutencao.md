# Administração e credenciais de manutenção

Estado: requisito documental de RF-27 a RF-29. Haverá **um único administrador humano, o proprietário**, com conta administrativa no aplicativo e acesso operacional separado para manutenção. Nenhuma conta, senha, role, comando administrativo ou recurso cloud foi criado. Os nomes de roles abaixo são propostas; grants e procedimentos serão validados na implementação.

Esta página detalha responsabilidades de administração e a necessidade de credenciais administrativas fora da execução normal. Complementa [operação](operacao-self-hosted.md), [RLS](rls.md), [configuração](configuracao.md) e [chaves](criptografia-e-chaves.md).

## Uma pessoa, identidades com finalidades distintas

| Identidade | Uso previsto | Limites |
| --- | --- | --- |
| Administrador do aplicativo | Conta pessoal do proprietário com permissão de administração da instalação. | Login por Better Auth, senha, TOTP e recuperação; não equivale a uma conexão administrativa PostgreSQL nem a uma credencial KMS. |
| Aplicação, por exemplo `finances_app` | Consultas e alterações do domínio por repositórios autorizados. | Grants mínimos, RLS e contexto transacional; sem ownership, `BYPASSRLS`, superusuário, DDL ou capacidade de assumir roles administrativas. |
| Worker | Jobs autorizados por tenant, sincronização, relatórios e rotinas da fila. | Mesmo isolamento nos dados de domínio; permissões próprias no schema da fila, sem liberar todas as tabelas privadas. |
| Migrações, por exemplo `finances_migrator` | Criar/alterar o schema da aplicação, índices, políticas e grants versionados. | Processo de deploy separado, permissões limitadas aos objetos administrados; credencial ausente de web/worker. |
| Manutenção, por exemplo `finances_maintenance` | Diagnóstico, backup/restauração e reparos que exigem acesso excepcional. | Acesso operacional controlado, com privilégios adequados à tarefa; não é a conexão padrão da aplicação nem exige superusuário como premissa. |
| Identidade de execução Google Cloud | Operações criptográficas do KeyProvider em produção. | Acesso mínimo ao recurso KMS necessário, sem administração, alteração de IAM ou destruição de chaves. |
| Operador de infraestrutura | Provisionar recursos, gerir permissões e executar recuperação excepcional. | Acesso humano protegido; ações cloud/storage/banco seguem permissões próprias, sem distribuir esses poderes ao runtime. |

Uma pessoa pode operar essas identidades sem compartilhar uma credencial irrestrita entre processos. As identidades técnicas não são novos administradores humanos.

Privilégio administrativo no banco pode permitir ler ciphertext e metadados de vários tenants ou modificar as políticas. Isso não fornece, por si só, permissão KMS para decifrar o conteúdo. Quem controla o backend e suas permissões de decifragem continua dentro da fronteira de confiança; este modelo não é E2EE.

## Funções úteis no aplicativo

O painel administrativo deve oferecer ações definidas, autorizadas no servidor e auditadas. Sua navegação não recebe credenciais operacionais do banco, S3 ou KMS.

| Função | Comportamento esperado |
| --- | --- |
| Saúde da instalação | Versão, conectividade de banco/storage/fila e situação das integrações; erros sanitizados, sem revelar DSNs ou segredos. |
| Usuários e tenants | Gerenciar criação autorizada, convites quando disponíveis, bloqueio, participação e permissões; cadastro público fechado inicialmente. |
| Sessões e acessos | Revogar sessões/tokens e revisar acessos administrativos; recuperação de conta por procedimento próprio. |
| Sincronização e jobs | Consultar estado, pausar agendas e solicitar cancelamento ou nova tentativa quando suportados, com tenant, autorização atual e idempotência. |
| Configuração de integrações | Indicar configuração ausente/inválida, estado e consumo operacional; configuração de segredos segue o contrato de ambiente, sem recuperar seus valores pela interface. |
| Consumo e limites | Acompanhar jobs, armazenamento e uso estimado de IA/provedores, respeitando a classificação dos metadados e sem expor conteúdo financeiro. |
| Backup e recuperação | Ver última cópia, resultado, retenção e último teste de restauração; ações privilegiadas encaminham a rotinas operacionais separadas. |
| Auditoria e diagnóstico | Consultar ações relevantes e gerar diagnóstico sanitizado, com filtros por período, ator, tenant e resultado autorizados. |

Ser admin de plataforma não concede automaticamente acesso financeiro a todos os tenants. Telas, exportações e consultas financeiras continuam exigindo participação/permissão no tenant; não haverá impersonação silenciosa, console SQL nem endpoint genérico de decifragem no painel. O catálogo exato de permissões será detalhado com o modelo de usuários/espaços.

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
- Exigir MFA na conta administrativa. Guardar códigos de recuperação fora da aplicação e documentar a recuperação controlada quando senha/TOTP forem perdidos; não criar uma conta oculta ou uma senha universal de emergência.
- Reautenticar para ações administrativas sensíveis, com confirmação específica de impacto para exclusão/restauração e prévia/backup quando aplicável. Não é exigido um segundo administrador humano.
- Registrar ator humano ou identidade técnica, ação, horário, tenant/escopo, justificativa quando necessária e resultado; registrar referências, não conteúdo financeiro, tokens, senhas ou chaves. Identidade técnica deve poder ser associada à execução/deploy que a utilizou.
- Proteger auditoria contra alteração pela aplicação comum e manter cópia operacional independente conforme retenção a definir. Isso não promete impedir adulteração por quem controla toda a infraestrutura.
- Rotacionar/revogar credenciais operacionais quando houver comprometimento; testar recuperação sem depender exclusivamente da sessão ainda aberta do administrador.

## Pendências e aceite

Definir nomes finais das roles, grants, ownership, conexões/pools, identidade de backup, catálogo de permissões, comandos de bootstrap/manutenção e retenção da auditoria. Esses detalhes não estão implementados.

O aceite exige demonstrar que web/worker não recebem credenciais administrativas, não elevam sua role e mantêm RLS; usuário comum não executa ações administrativas; conta admin não contorna o acesso financeiro; migrações exigem identidade própria; manutenção e recuperação deixam auditoria sanitizada; backup/restauração cobrem todos os tenants esperados sem perder políticas, objetos ou chaves necessárias. Ver [critérios de entrega](entrega-e-aceite.md).
