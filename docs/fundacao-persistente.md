# Fundação persistente

Este documento resume a base de identidade, contas e autorização. O estado dos demais módulos está em [módulos persistentes](modulos-persistentes.md) e [módulos complementares](modulos-pendencias.md). Desenvolvimento e homologação usam dados financeiros pessoais sintéticos; produção privada continua bloqueada até o [aceite operacional e de recuperação](entrega-e-aceite.md).

## Fluxo de acesso

- A entrada pública é a [landing](landing-publica.md) em `/`; o login fica em `/login` e a área privada em `/app`.
- Cadastro público permanece fechado. O operador provisiona contas por processo explícito; a autenticação usa Better Auth, senha, TOTP e códigos de recuperação.
- Cada usuário tem um tenant exclusivo. O admin de plataforma não recebe tenant financeiro nem pode ler ou assumir a identidade financeira de outra pessoa.
- A API `/access` revalida a sessão e encaminha ao destino autorizado: `/app`, `/admin` ou `/change-password`.

## Persistência e classificação

PostgreSQL/Drizzle guarda identidade, tenants, contas e pedidos idempotentes. O banco de identidade é separado do financeiro; o login ocorre antes de existir contexto de tenant.

| Dado | Tratamento |
| --- | --- |
| IDs, tipo técnico, tenant e relações mínimas | Legíveis e escopados por chave estrangeira. |
| E-mail de cadastro | Legível no campo de lookup, conforme aprovação expressa do usuário. |
| Nome, senha, sessões, tokens, TOTP e códigos de recuperação | Conteúdo autenticado e cifrado; senha usa hash apropriado antes da proteção do registro. |
| Apelido e metadados de conta | Legíveis conforme D-36; não contêm valores financeiros. |
| Conteúdo financeiro de outras tabelas | Valores cifrados; metadados ficam legíveis conforme D-36. Ver [módulos persistentes](modulos-persistentes.md#política-de-cifra-d-36). |

O e-mail legível é uma exceção de autenticação, não uma permissão para expor outros campos privados. Detalhes da autenticação estão em [classificação de autenticação](classificacao-autenticacao.md).

## Cifra e chaves

Registros de identidade usam AES-256-GCM com envelope, AAD vinculado ao tenant/registro/finalidade/revisão, e DEK protegida pelo KeyProvider. A chave local é restrita a desenvolvimento e homologação sintética. Google Cloud KMS está aprovado como provedor de produção, mas IAM/ADC, recuperação e operação real ainda precisam de aceite. Não há fallback em claro nem promessa de E2EE; o backend autorizado pode decifrar.

A implementação financeira e a separação de DEKs por tenant/finalidade/versão estão em [criptografia e chaves](criptografia-e-chaves.md). O mapa físico e limites de exposição ficam nos documentos de módulos.

## Roles e processos

- `vintilha_web` e `vintilha_worker` usam conexões restritas e não têm privilégios de migração/administração.
- `vintilha_migrator` e manutenção são processos separados, configurados explicitamente; a web/worker não podem assumir essas roles nem elevar `DATABASE_URL`.
- Tabelas privadas usam RLS/contexto transacional conforme [guia de RLS](rls.md). O schema de identidade pré-login tem grants próprios e não usa política financeira genérica.
- Exclusão de conta remove o tenant e os registros ligados por cascata, sem leitura administrativa dos dados.

Os detalhes operacionais estão em [ambiente de desenvolvimento](ambiente-desenvolvimento.md), [homologação](ambiente-homologacao.md) e [administração/manutenção](administracao-e-manutencao.md). A homologação usa Compose isolado, builds otimizados e KEK local; flags de homologação não detectam dados reais.
