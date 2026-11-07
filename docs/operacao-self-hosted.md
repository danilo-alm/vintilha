# Operação self hosted

Atualização em **06/11/2026**: o [Compose de homologação](ambiente-homologacao.md) acrescenta uma instalação independente no servidor do usuário, com builds otimizados da web e do worker, PostgreSQL, RustFS e Redis locais. Usa uma flag de runtime explícita e dados sintéticos; não libera uso privado real em produção.

Atualização em **05/11/2026**: [worker funcional](worker.md), integrado ao Compose local, com imagem própria, Chromium com sandbox, healthcheck e desligamento controlado. O CI constrói/publica web e worker separadamente; não faz deploy. Produção privada continua bloqueada e o Compose externo mantém o worker em perfil explícito. As menções anteriores a worker ausente são históricas.

Correção em 02/11/2026: o [ambiente local](ambiente-desenvolvimento.md) agora inclui PostgreSQL e RustFS persistentes junto à web, inicialização de roles/migrations/bucket, comando de verificação e separação de credenciais. O Compose local deixou de ser somente web. Produção continua com serviços externos como Supabase; não houve deploy ou acesso a recurso externo. Worker, anexos/PDFs e recuperação integral permanecem pendentes. As descrições anteriores de infraestrutura ainda ausente são históricas.

Atualização em 04/11/2026: o CI constrói a imagem Docker de produção da web em pull requests e publica no GHCR em pushes para `main` e tags `v*`, após os checks e testes de integração. Tags publicadas incluem SHA do commit, `latest` na branch padrão e, para releases semver, versões com e sem prefixo `v`. O CI não faz deploy. Ainda não há worker ativo nem imagem de worker para publicar.

Atualização em 02/11/2026: [identidade e contas persistentes](fundacao-persistente.md) têm migrations e provisionamento operacional separados do runtime, com PostgreSQL/RLS e cifra exercitados localmente. Container/rede/imagens e a interface demo/sandbox foram removidos. Compose anterior permanece fonte histórica, sem serviço de demonstração ativo e sem instalador completo da infraestrutura nova. Produção privada, worker, objetos, backup/restauração e operação externa continuam bloqueados/pendentes.

Detalha RF-27 a RF-29 e complementa a [arquitetura técnica](arquitetura-tecnica.md), a [configuração](configuracao.md), a [segurança multi-tenant](seguranca-multitenant.md) e o [modelo de chaves](criptografia-e-chaves.md). Há imagens e Compose web para a [base sintética](base-aplicacao.md), com live reload no desenvolvimento e standalone em produção. Worker, PostgreSQL/RustFS, persistência, backup/restauração e integração com serviços externos ainda não estão implementados.

## RF-27 — Instalação, persistência e manutenção

### Imagem de produção no GHCR

O workflow [CI](../.github/workflows/ci.yml) constrói o target `production` do `Dockerfile` em pull requests sem publicar imagem. Em pushes para `main` ou tags `v*`, espera os jobs de checks e integração e publica a imagem em `ghcr.io/<owner>/<repository>`. O job de publicação usa `GITHUB_TOKEN` com `packages: write`; não requer segredo de registry separado. O pacote fica sujeito às configurações de visibilidade e acesso do GitHub.

As tags de imagem são `sha-<commit>`, `latest` para `main` e, em tags semver, a versão (`1.2.3`, `1.2`) além da referência original (`v1.2.3`). Isso publica artefatos; não atualiza uma instalação nem configura deploy. O Compose de produção ainda constrói localmente e pode ser atualizado para consumir as imagens GHCR quando o fluxo de instalação for definido. O Compose de homologação constrói web e worker no próprio servidor.

- Distribuição reproduzível por Docker/Compose, com instruções para primeira execução, atualização, parada e recuperação.
- Conexões e credenciais de infraestrutura vêm de `.env`/ambiente; usar o [.env.example](../.env.example) como contrato documental, sem segredos reais. Validar parâmetros no servidor sem exibi-los em logs ou no cliente.
- PostgreSQL e RustFS locais em desenvolvimento. Em produção, banco PostgreSQL e object storage S3 externos, como Supabase, são acessados pelas URLs/endpoints e credenciais configurados; não exigir containers locais desses serviços.
- Persistir dados relacionais no PostgreSQL e anexos, PDFs e demais arquivos privados em object storage, acessados por interfaces internas. Volumes locais do RustFS/PostgreSQL são infraestrutura de desenvolvimento; não são o destino de anexos no filesystem da aplicação.
- Preferências, vínculos, referências de objetos e demais informações necessárias sobrevivem à recriação da aplicação. Conteúdo privado usa AES-256-GCM/envelope; o schema físico conforme classificação de metadados aprovada e o formato criptográfico serão implementados e validados antes de produção com dados reais.
- Não perder dados ao substituir a imagem da aplicação.
- Sincronização, agendas e geração de relatórios devem operar no servidor sem depender de navegador aberto.
- Configuração de idioma, moeda e fuso deve ser coerente entre interface e rotinas agendadas. Horário da máquina não substitui preferência do usuário.
- Atualizações devem informar mudanças de dados, necessidade de backup e etapas de recuperação. Procedimento de rollback depende da compatibilidade dos dados e deve ser documentado.
- Instalação utilizável em rede privada. Necessidade de domínio, HTTPS externo ou endpoint público depende do modo de acesso escolhido; webhooks não podem ser a única opção de sincronização.
- Interface básica deve informar estado da instalação e integrações, sem obrigar o usuário a inspecionar logs para tarefas rotineiras.

## RF-28 — Acesso, credenciais e auditoria

- Exigir autenticação para dados financeiros e funções administrativas, inclusive em implantação pessoal.
- Better Auth encapsulado pelo adaptador de identidade, com conta local, senha, TOTP e códigos de recuperação. Cadastro público fechado inicialmente; passkeys como evolução. Detalhes de recuperação, SSO e políticas de sessão continuam em discussão.
- Isolar dados por tenant desde a base, mesmo no primeiro uso pessoal. Verificar autorização em serviços, repositórios, jobs, IA, anexos, exportações, API/MCP e caches; cada usuário tem somente seu espaço exclusivo, conforme D-29; o administrador da aplicação não recebe acesso financeiro alheio (D-31).
- Chaves de OpenAI e Pluggy são segredos do servidor, com acesso restrito, rotação e remoção. Não retornar segredo completo depois de configurado.
- Conteúdo privado persistido em banco, object storage, filas e cópias derivadas é protegido na aplicação por AES-256-GCM/envelope; Google Cloud KMS fornece proteção das DEKs em produção. Metadados legíveis seguem a classificação aprovada em D-34; schema e implementação ainda pendentes. Não criar persistência privada em claro como fallback.
- Há um único administrador de plataforma; backend autorizado pode decifrar para processamento. Não descrever o modelo como E2EE. RLS está aprovado contra erros de escopo, com roles/contexto próprios e validação dos pools ainda a implementar.
- Separar conta admin do aplicativo das credenciais de migração/manutenção e das identidades KMS/S3. Credenciais administrativas PostgreSQL ficam fora de web/worker e exigem configuração explícita em ferramentas próprias, sem fallback para a conexão normal. Funções, bootstrap, recuperação e auditoria estão em [administração e manutenção](administracao-e-manutencao.md); funcionamento das políticas em [RLS](rls.md).
- Identidades de execução usam permissões criptográficas mínimas no recurso KMS, sem administração/destruição de chaves. Configuração local usa chave própria e dados sintéticos; a homologação usa a KEK local somente no modo explícito descrito em [ambiente de homologação](ambiente-homologacao.md).
- Transportar dados com proteção adequada ao ambiente de acesso; documentar a configuração de HTTPS quando houver acesso remoto.
- Registrar alterações relevantes: importação, conciliação, ajustes, associação de transferências, permissões, exclusões, reconexão e mudanças em regras.
- Auditoria deve identificar origem automática/manual, autor quando aplicável, horário e efeito da alteração, preservando privacidade.
- Remover segredos e dados pessoais desnecessários de logs, mensagens de erro e pacotes de diagnóstico.
- Ações destrutivas distinguem desconectar, arquivar, excluir e restaurar, com indicação de consequências e confirmação específica.
- Telemetria externa, se algum dia proposta, deve ser explícita e optativa. Não incluir publicidade nem rastreamento de uso financeiro como premissa do produto.

## RF-29 — Backup e restauração

- Backup automático e sob demanda de todos os componentes necessários: registros, regras, preferências, relações, objetos privados e configuração recuperável. Base inicial: dump consistente com pg_dump e cópia protegida por restic; procedimentos exatos serão validados na implementação.
- Incluir os arquivos do object storage com um manifesto consistente de referências/versões, conforme capacidades do serviço. Snapshot do volume da aplicação ou backup apenas do banco não cobre os documentos externos.
- Documentar separadamente como preservar/restaurar segredos e chaves; exportação de dados comum não é backup de credenciais.
- No modelo envelope, incluir DEKs protegidas e metadados/AAD necessários. Retenção/rotação das versões KMS integra o plano de recuperação; não copiar a KEK de produção para o Supabase. Perder uma versão necessária pode inviabilizar a restauração.
- Permitir definir destino, frequência e retenção; a implementação concreta será discutida depois.
- Mostrar última execução, resultado, tamanho quando útil e falhas que exigem ação.
- Validar integridade e demonstrar restauração em ambiente limpo antes de declarar o procedimento funcional.
- Restaurar deve preservar associações entre contas, transferências, compras, parcelas, objetos, permissões e tenants, mantendo criptografia e recuperação autorizada das chaves.
- Explicar como tratar conexões e autorizações externas após restauração. Evitar novas importações duplicadas ou tarefas agendadas repetidas.
- Antes de uma restauração destrutiva, apresentar impacto, permitir backup do estado atual e exigir escolha explícita.
- Backup local não é proteção suficiente contra perda do próprio dispositivo; oferecer orientação de cópia para destino independente, sem escolher fornecedor neste momento.

## Painel operacional

O painel respeita permissões de plataforma e de tenant. A conta administrativa não recebe acesso financeiro global nem credenciais operacionais; ferramentas privilegiadas e funções úteis estão detalhadas em [administração](administracao-e-manutencao.md).

| Informação | Utilidade |
| --- | --- |
| Versão e estado da aplicação | Saber o que está instalado e se está saudável. |
| Sincronização por instituição | Ver última consulta, atualização da origem e falhas. |
| Autorizações | Identificar conexões próximas do vencimento ou bloqueadas. |
| Tarefas e relatórios | Ver progresso, falha e opção de nova tentativa apropriada. |
| Backup | Conferir última cópia e situação de recuperação. |
| IA | Conferir configuração, disponibilidade e consumo estimado. |
| Diagnóstico | Obter detalhes sanitizados quando uma operação falhar. |

## Serviços externos e indisponibilidade

- Dados locais podem ser consultados quando a Pluggy estiver indisponível, com aviso da última atualização.
- Indisponibilidade da OpenAI não impede cálculo, consulta, importação ou relatório numérico.
- Sem internet, não prometer sincronização bancária, IA remota ou cotação nova. Mostrar os dados locais disponíveis enquanto o servidor puder ser acessado.
- “Self hosted” descreve a operação da aplicação sob controle do proprietário; no ambiente local, PostgreSQL/RustFS também são locais. Em produção, dados persistentes podem ficar em serviços externos configurados. Pluggy participa da aquisição bancária e OpenAI do processamento de IA habilitado.

## Escolhas técnicas pendentes

Stack, worker, PostgreSQL, S3, interfaces, AES-256-GCM/envelope e Google Cloud KMS em produção estão aprovados. A classificação dos metadados também foi aprovada em D-34. Permanecem abertos formato/implementação das DEKs, recursos Google/IAM/ADC, mapeamento no schema, cache/rotação, roles/RLS, pools, hospedagem da aplicação, monitoramento, retenção e procedimentos de restauração. Supabase é opção externa de banco/storage e não escolhe autenticação ou SDK de frontend.
