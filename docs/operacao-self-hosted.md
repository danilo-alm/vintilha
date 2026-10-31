# Operação self hosted

Detalha RF-27 a RF-29 e complementa a [arquitetura técnica](arquitetura-tecnica.md), a [configuração](configuracao.md), a [segurança multi-tenant](seguranca-multitenant.md) e o [modelo de chaves](criptografia-e-chaves.md). Ainda não há imagem, manifesto Compose ou comando de instalação executável.

## RF-27 — Instalação, persistência e manutenção

- Distribuição reproduzível por Docker/Compose, com instruções para primeira execução, atualização, parada e recuperação.
- Conexões e credenciais de infraestrutura vêm de `.env`/ambiente; usar o [.env.example](../.env.example) como contrato documental, sem segredos reais. Validar parâmetros no servidor sem exibi-los em logs ou no cliente.
- PostgreSQL e RustFS locais em desenvolvimento. Em produção, banco PostgreSQL e object storage S3 externos, como Supabase, são acessados pelas URLs/endpoints e credenciais configurados; não exigir containers locais desses serviços.
- Persistir dados relacionais no PostgreSQL e anexos, PDFs e demais arquivos privados em object storage, acessados por interfaces internas. Volumes locais do RustFS/PostgreSQL são infraestrutura de desenvolvimento; não são o destino de anexos no filesystem da aplicação.
- Preferências, vínculos, referências de objetos e demais informações necessárias sobrevivem à recriação da aplicação. Conteúdo privado usa AES-256-GCM/envelope; a classificação final dos metadados e o formato serão validados antes de produção com dados reais.
- Não perder dados ao substituir a imagem da aplicação.
- Sincronização, agendas e geração de relatórios devem operar no servidor sem depender de navegador aberto.
- Configuração de idioma, moeda e fuso deve ser coerente entre interface e rotinas agendadas. Horário da máquina não substitui preferência do usuário.
- Atualizações devem informar mudanças de dados, necessidade de backup e etapas de recuperação. Procedimento de rollback depende da compatibilidade dos dados e deve ser documentado.
- Instalação utilizável em rede privada. Necessidade de domínio, HTTPS externo ou endpoint público depende do modo de acesso escolhido; webhooks não podem ser a única opção de sincronização.
- Interface básica deve informar estado da instalação e integrações, sem obrigar o usuário a inspecionar logs para tarefas rotineiras.

## RF-28 — Acesso, credenciais e auditoria

- Exigir autenticação para dados financeiros e funções administrativas, inclusive em implantação pessoal.
- Better Auth encapsulado pelo adaptador de identidade, com conta local, senha, TOTP e códigos de recuperação. Cadastro público fechado inicialmente; passkeys como evolução. Detalhes de recuperação, SSO e políticas de sessão continuam em discussão.
- Isolar dados por tenant desde a base, mesmo no primeiro uso pessoal. Verificar autorização em serviços, repositórios, jobs, IA, anexos, exportações, API/MCP e caches; recursos familiares podem evoluir depois.
- Chaves de OpenAI e Pluggy são segredos do servidor, com acesso restrito, rotação e remoção. Não retornar segredo completo depois de configurado.
- Conteúdo privado persistido em banco, object storage, filas e cópias derivadas é protegido na aplicação por AES-256-GCM/envelope; Google Cloud KMS fornece proteção das DEKs em produção. Metadados legíveis têm classificação explícita, ainda proposta em revisão. Não criar persistência privada em claro como fallback.
- Há um único administrador de plataforma; backend autorizado pode decifrar para processamento. Não descrever o modelo como E2EE. RLS está aprovado contra erros de escopo, com roles/contexto próprios e validação dos pools ainda a implementar.
- Separar conta admin do aplicativo das credenciais de migração/manutenção e das identidades KMS/S3. Credenciais administrativas PostgreSQL ficam fora de web/worker e exigem configuração explícita em ferramentas próprias, sem fallback para a conexão normal. Funções, bootstrap, recuperação e auditoria estão em [administração e manutenção](administracao-e-manutencao.md); funcionamento das políticas em [RLS](rls.md).
- Identidades de execução usam permissões criptográficas mínimas no recurso KMS, sem administração/destruição de chaves. Configuração local usa somente chave de desenvolvimento própria e dados sintéticos.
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

Stack, worker, PostgreSQL, S3, interfaces, AES-256-GCM/envelope e Google Cloud KMS em produção estão aprovados. Permanecem abertos formato/granularidade final das DEKs, recursos Google/IAM/ADC, classificação dos metadados, cache/rotação, roles/RLS, pools, hospedagem da aplicação, monitoramento, retenção e procedimentos de restauração. Supabase é opção externa de banco/storage e não escolhe autenticação ou SDK de frontend.
