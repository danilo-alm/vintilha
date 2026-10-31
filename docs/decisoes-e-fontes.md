# Decisões e fontes

Registro inicial: 31/10/2026. As fontes externas são referências de pesquisa e devem ser verificadas novamente quando a implementação depender de seus contratos ou condições.

## Decisões confirmadas

| ID | Decisão | Origem |
| --- | --- | --- |
| D-01 | Uso pessoal e funcionalidades principais voltadas ao Brasil. | Instrução explícita do usuário. |
| D-02 | Suporte a múltiplas contas e cartões com consolidação. | Pedido inicial do usuário. |
| D-03 | Meu Pluggy + API no limite gratuito atual. | Escolha explícita após pesquisa. |
| D-04 | OpenAI como provedor inicial com chave própria. | Escolha explícita do usuário. |
| D-05 | Docker/Compose como base de distribuição self hosted. | Usuário autorizou registrar Docker; Compose integra a proposta de operação aceita. |
| D-06 | Interface responsiva e com acabamento visual. | Instrução explícita; documentação abrange celular, tablet e desktop. |
| D-07 | I18n com pt-BR padrão, inglês e extensão para outros idiomas. | Instrução explícita do usuário. |
| D-08 | Identificação por logos, cores e tema de cartão correspondentes à instituição/produto selecionados, com tratamento igual para todos os bancos. | Instrução explícita do usuário; esclarecida em 31/10/2026. |
| D-09 | Preservar o conjunto de funcionalidades do brainstorming. | Usuário considerou os detalhes e funcionalidades essenciais. |
| D-10 | Discutir/registrar escolhas técnicas; detalhes além dos aprovados continuam pendentes. | Instrução inicial, atualizada pela aprovação da stack. |
| D-11 | Aba de investimentos e declaração manual de quantidades de ações e cotas. | Necessidade expressa pelo usuário ao solicitar avaliação técnica. |
| D-12 | Stack TypeScript/Next.js/PostgreSQL e ferramentas registradas na arquitetura; monólito modular com worker. | Aprovação da recomendação técnica pelo usuário. |
| D-13 | Interfaces/conectores internos para provedores e infraestrutura; SDKs restritos aos adaptadores. | Instrução explícita do usuário. |
| D-14 | Arquivos privados em object storage S3, RustFS local. | Correção explícita à proposta anterior de volumes locais para anexos. |
| D-15 | PostgreSQL local e serviços externos, como Supabase, em produção; conexões via `.env`/ambiente. | Instrução explícita do usuário. |
| D-16 | Multi-tenancy e isolamento obrigatórios desde a base. | Instrução explícita do usuário; primeiro uso continua pessoal. |
| D-17 | Conteúdo privado persistido precisa de criptografia; metadados legíveis exigem classificação explícita, ainda em revisão. | Instrução inicial e discussão de equilíbrio entre consulta e proteção. |
| D-18 | brapi como provedor inicial de mercado por conector interno substituível; plano ainda não definido. | Escolha explícita do usuário após a avaliação; não autoriza contratação paga. |
| D-19 | Guardar quantidades por data e aceitar proventos manuais por unidade ou total, identificando origem e quantidade de referência. | Fluxo solicitado pelo usuário; mudanças de quantidade não equivalem automaticamente a rendimento. |
| D-20 | Adotar a paleta B, violeta, com variantes clara/escura e tokens de cor registrados em [interface](interface-i18n.md). | Preferência explícita do usuário em 31/10/2026, após comparação entre as opções azul e violeta. |
| D-21 | AES-256-GCM na aplicação e criptografia por envelope, com backend autorizado a decifrar; sem promessa de E2EE. | Modelo sugerido e aceito na discussão, priorizando automações e proteção contra exposição do banco/storage. |
| D-22 | Google Cloud KMS em produção, encapsulado por KeyProvider; KEK fora do Supabase, DEKs persistidas protegidas. | Escolha explícita do usuário ao pedir persistência da discussão de chaves. |
| D-23 | Administrador de plataforma único: proprietário. | Informação explícita do usuário; não altera a natureza multi-tenant do aplicativo. |
| D-24 | Adotar RLS no PostgreSQL como defesa complementar, com roles restritas e contexto de tenant autorizado por transação. | Usuário confirmou explicitamente manter RLS; implementação ainda não iniciada. |
| D-25 | Adotar Vintilha como nome do produto, com grafia preservada em todos os idiomas. | Escolha explícita do usuário em 31/10/2026, após explorar nomes com identidade brasileira e raízes latinas. |
| D-26 | Documentar conta administrativa e credenciais operacionais separadas para migrações/manutenção, sem credencial privilegiada no runtime normal. | Usuário pediu a documentação da credencial administrativa e funções úteis; detalhamento em [administração](administracao-e-manutencao.md), sem provisionar acesso real. |

### D-20 — Direção de cor da interface

- Problema: definir uma paleta funcional para ações e estados, legível nos temas claro e escuro e compatível com a identificação de múltiplas instituições.
- Escolha e motivo: opção B, violeta, por preferência explícita do usuário; a opção A, azul, foi a alternativa apresentada.
- Consequências: ações e foco usam os tokens violeta; neutros e cores semânticas compartilhados completam a paleta. A identidade de cada banco permanece em contexto próprio, com logo e nome, inclusive quando a instituição também usa roxo.
- Limite da aprovação: esta escolha confirma a paleta de cores. Tipografia, espaçamentos, raios e composição apresentados na proposta continuam sujeitos a refinamento; não há telas ou código de interface implementados.

### Esclarecimento de D-08 — Identidade das instituições

Nubank foi citado pelo usuário como exemplo de instituição para demonstrar o uso de cores e identidade visual, não como prioridade, modelo de produto ou referência para os demais bancos. Toda instituição deve receber tratamento equivalente. Ao cadastrar um cartão, aplicar a identidade e um tema visual coerente com o emissor e o produto selecionados; por exemplo, Banco do Brasil usa sua identidade amarela e azul, enquanto Nubank usa a sua identidade roxa. Esta regra corrige as interpretações anteriores que colocavam Nubank como cenário principal.

### D-25 — Nome do produto

- Escolha: **Vintilha**, nome aprovado pelo usuário em 31/10/2026.
- Origem: criação a partir de **vintém + trilha**, associando o dinheiro do cotidiano à construção de um caminho financeiro.
- Uso: substituir a identificação provisória do produto por Vintilha; preservar a grafia sem acento e o nome próprio em todos os idiomas da interface e da documentação.

## Propostas funcionais para refinamento

Estas propostas refinam os requisitos; a stack aprovada está na [arquitetura técnica](arquitetura-tecnica.md):

- Navegação e organização visual descritas em [interface](interface-i18n.md).
- Etapas de entrega, respeitando o escopo integral.
- `America/Maceio` como fuso inicial sugerido para esta instalação, com preferência editável.
- Visões separadas de compra/consumo, compromisso mensal e caixa; escolha do padrão ainda pendente.
- Catálogo inicial de 18 instituições e referências qualitativas de cores; ativos e tons finais ainda pendentes.
- Limites locais e controles de custo para IA; valores e mecanismo ainda pendentes.
- Compartilhamento familiar e API/MCP como evolução, condicionados a permissões e às condições de aquisição de dados.
- [Investimentos](investimentos.md): pesquisa em 31/10/2026, seguida da escolha da brapi pelo usuário (D-18). HG Finance continua como alternativa pesquisada e Pluggy para custódia conforme cobertura. Plano, contratos detalhados e métodos de rentabilidade continuam abertos; fontes e limites estão no documento do módulo.
- [Metadados consultáveis](metadados-consultaveis.md): proposta pesquisada de IDs/estados operacionais e recorte mensal consultável; datas exatas, valores, descrições e vínculo da carteira continuam protegidos. Classificação física ainda em revisão, sem migração ou benchmark executados.
- [Administração e manutenção](administracao-e-manutencao.md): funções úteis do painel e rotinas operacionais detalhadas a pedido do usuário. Nomes/grants das roles, catálogo final de permissões e comandos ainda serão validados; nenhuma credencial foi criada.

## Questões técnicas abertas

Framework, linguagem, banco, ORM, componentes, I18n, autenticação, fila, SDKs encapsulados e protocolo de storage foram escolhidos na discussão técnica. O [contrato de configuração](configuracao.md) e as [exigências de segurança](seguranca-multitenant.md) complementam essas escolhas.

AES-256-GCM, envelope e Google Cloud KMS em produção estão definidos no [modelo de chaves](criptografia-e-chaves.md). Continuam pendentes formato/biblioteca e granularidade final das DEKs, recursos Google e configuração IAM/ADC, parâmetros de cache/rotação/recuperação, lista física dos metadados, consultas/índices, roles/RLS, modelo OpenAI, plano/capacidades da brapi, escalas/arredondamentos, rentabilidade, versões e topologia final. A decisão não contrata serviço, cria recurso cloud nem configura acesso real.

Docker/Compose local poderá prover PostgreSQL e RustFS; produção usa conexões externas e não exige esses containers. Supabase não implica Supabase Auth. Meu Pluggy não garante cobertura de todos os dados de todas as instituições nem autorização para coleta de terceiros.

## Fontes oficiais consultadas

| Fonte | O que sustenta | Limites de uso |
| --- | --- | --- |
| [Pierre: como funciona](https://ajuda.pierre.finance/pt-BR/articles/16020658-como-o-pierre-funciona) | Referência de consolidação bancária, chat e avisos proativos. | Inspiração funcional; não define identidade, arquitetura ou contrato deste projeto. |
| [Actual: regras](https://actualbudget.org/docs/budgeting/rules/) | Normalização e automações editáveis a partir do comportamento do usuário. | Não pressupõe adotar seu mecanismo ou metodologia. |
| [Actual: conciliação](https://actualbudget.org/docs/accounts/reconciliation/) | Conferência de registros e saldo. | Regras locais precisam ser implementadas e validadas. |
| [Actual: transferências](https://actualbudget.org/docs/transactions/transfers/) | Associação das duas pontas e tratamento por conjunto de contas. | A política do tracker deve permanecer explícita. |
| [Actual: sincronização](https://actualbudget.org/docs/advanced/bank-sync/) | Exemplo de tracker self hosted integrado a provedores. | Cobertura e condições não são herdadas pelo projeto. |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Referência de recorrências, metas, relatórios, API e operação própria. | Nenhum código, licença de código ou arquitetura foi incorporado. |
| [Sure: IA](https://github.com/we-promise/sure/blob/main/docs/hosting/ai.md) | Referência de assistente e categorização configuráveis. | O provedor inicial escolhido aqui é OpenAI; outros modelos locais não são compromisso inicial. |
| [Banco Central: Open Finance](https://www.bcb.gov.br/meubc/faqs/s/open-finance) | Contexto de participação no ecossistema brasileiro. | Não constitui validação jurídica de uma futura operação comercial. |
| [Pluggy: uso pessoal](https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use) | Caminho pessoal, limite, atualização e autorização do acesso. | Condições externas podem mudar; validar antes de implementar. |
| [Meu Pluggy: guia API](https://meu.pluggy.ai/api-guide) | Orientação de configuração e acesso aos próprios dados. | Não implica atualização em tempo real ou cobertura universal. |
| [Pluggy: conectores Open Finance](https://v2.docs.pluggy.ai/pt/docs/open-finance/overview) | Distinção de conectores e cobertura por produtos. | Não confundir acesso comercial com o proxy pessoal escolhido. |
| [Pluggy: item e metadados de conector](https://v2.docs.pluggy.ai/en/reference/items/items-create) | Campos de identificação e referência visual. | Exposição da instituição subjacente no MeuPluggy ainda precisa de validação. |
| [OpenAI: visão geral e autenticação](https://developers.openai.com/api/reference/overview) | Proteção da chave e uso no servidor. | Modelo, custos, retenção e configuração exata continuam pendentes. |
| [Nubank: identidade de marca](https://www.blog.nubank.com.br/brand-refresh-como-renovamos-a-identidade-visual-do-nubank/) | Exemplo de referência oficial para identificar a cor e o logo do Nubank no catálogo, com o mesmo propósito das referências de outras instituições. | Não atribui prioridade ao Nubank nem substitui validação do arquivo e da variante utilizados. |
| [Next.js: self hosting](https://nextjs.org/docs/app/guides/self-hosting) | Base da aplicação e operação em servidor próprio. | Configuração real de deploy ainda não existe. |
| [Drizzle: transações](https://orm.drizzle.team/docs/transactions) | Implementação dos repositórios e unidade transacional. | Não define sozinho o modelo financeiro nem a criptografia. |
| [pg-boss](https://pgboss.io/introduction) | Fila PostgreSQL e necessidade de handlers idempotentes. | Não garante que efeitos externos ocorram apenas uma vez. |
| [RustFS: SDKs](https://docs.rustfs.com/en/developer/sdk) | Acesso por protocolo S3 e SDKs compatíveis. | Validar operações e release utilizados. |
| [Supabase: autenticação S3](https://supabase.com/docs/guides/storage/s3/authentication) | Endpoint S3 e credenciais de servidor. | Access keys de servidor têm alcance amplo e ignoram RLS; autorização da aplicação é obrigatória. |
| [Supabase: conexões e pools](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits) | Escolha de URL para processos e migrações. | Modo de conexão e limites precisam de validação no ambiente contratado. |
| [pg-boss: workers](https://pgboss.io/api/workers) | Polling e restrições de sessão de LISTEN/NOTIFY opcional. | Não assumir suporte desse recurso em pool por transação. |
| [Google Cloud: envelope](https://docs.cloud.google.com/kms/docs/envelope-encryption) | Separação de DEK/KEK e uso do KMS. | Backend autorizado ainda recebe chaves de dados; não é E2EE. |
| [Google Cloud: AAD](https://docs.cloud.google.com/kms/docs/additional-authenticated-data) | Vinculação autenticada de contexto. | AAD não substitui autorização nem deve conter conteúdo privado. |
| [Google Cloud: IAM](https://docs.cloud.google.com/kms/docs/iam) e [ADC](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc) | Identidade de execução e permissões de chaves. | Recursos/credenciais reais não foram provisionados. |
| [Google Cloud: rotação](https://docs.cloud.google.com/kms/docs/key-rotation) | Rotação não recifra automaticamente os dados existentes. | Recuperação depende da retenção das versões necessárias. |
| [PostgreSQL: row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) | Barreira por linha e limites para owners/superusuários/BYPASSRLS. | Um administrador único não elimina falhas de escopo da aplicação. |
| [PostgreSQL: SET LOCAL](https://www.postgresql.org/docs/current/sql-set.html) e [set_config](https://www.postgresql.org/docs/current/functions-admin.html) | Contexto limitado à transação. | Backend autoriza o tenant; contexto, rollback e reuso do pool precisam de testes. |
| [PostgreSQL: pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) | Dump consistente e comportamento diante de RLS. | Validar acesso a todos os tenants esperados; dump parcial não equivale a backup completo. |
| [Supabase: roles](https://supabase.com/docs/guides/database/postgres/roles) | Distinção entre roles PostgreSQL e papéis de APIs do fornecedor. | Privilégios gerenciados exigem validação; service_role não é DSN de manutenção. |
| [PostgreSQL: índices multicoluna](https://www.postgresql.org/docs/current/indexes-multicolumn.html) | Seleção de candidatos por metadados e predicados. | Índices propostos exigem schema/planos e benchmark do projeto. |
| [CipherSweet: blind indexes](https://ciphersweet.paragonie.com/internals/blind-index) | Referência para lookup de igualdade com chave. | Não aprova biblioteca, busca geral nem indexação de todos os campos. |

As referências institucionais dos demais bancos estão no [catálogo de identidade](identidade-instituicoes.md). Alguns portais não disponibilizam texto extraível, podem redirecionar por região ou restringir acesso automatizado; os links não significam que logos e paletas foram baixados, licenciados ou visualmente verificados nesta tarefa.

## Como manter o registro

- Decisão futura deve registrar problema, escolha, motivo, alternativas relevantes e consequências.
- Diferenciar requisito do usuário, proposta de produto, limitação do fornecedor e decisão técnica.
- Quando uma condição externa mudar, atualizar o documento do domínio, o contrato funcional e os critérios de aceite afetados.
- A documentação só deve marcar uma funcionalidade como implementada após existir comportamento verificável no produto.
