# Registro de decisões

As decisões abaixo complementam o [contrato funcional](../agent.md). As regras de domínio, arquitetura e operação estão detalhadas nos documentos temáticos; o estado entregue por módulo está em [módulos persistentes](modulos-persistentes.md) e [módulos complementares](modulos-pendencias.md). Decisões provisórias estão identificadas no guia correspondente.

| ID | Decisão vigente |
| --- | --- |
| D-01 | Mercado e regras principais: Brasil; primeiro uso pessoal. |
| D-02 | Múltiplas contas bancárias e cartões com visão individual e consolidada. |
| D-03 | Provedor inicial de Open Finance: Polp pela API v2/Celcoin; sandbox gratuito obrigatório em desenvolvimento/homologação quando o adaptador for implementado. Uso real depende de contrato, validação de cobertura e aceite operacional. |
| D-04 | Provedor inicial de IA: OpenAI, com chave própria do proprietário da instalação. |
| D-05 | Operação self hosted por Docker e Docker Compose. |
| D-06 | Interface bela, funcional e responsiva para celular, tablet e desktop. |
| D-07 | I18n desde o início: pt-BR padrão, inglês disponível e extensão para outros idiomas. |
| D-08 | Logos, cores e identidade visual de cada instituição brasileira nos contextos relevantes; nenhuma instituição é prioritária. Cartões devem refletir a instituição e o produto selecionados. |
| D-09 | Funcionalidades do brainstorming integram o escopo desejado, inclusive módulos de evolução. |
| D-10 | Decisões técnicas exigem discussão/registro; detalhes não cobertos pelas escolhas aprovadas continuam abertos. |
| D-11 | Acompanhamento de investimentos em bolsa com aba própria e declaração manual das quantidades de ações e cotas. |
| D-12 | Stack e monólito modular com worker aprovados conforme arquitetura técnica. |
| D-13 | Conectores/interfaces internas para provedores e infraestrutura, com SDKs/APIs encapsulados em adaptadores. |
| D-14 | Anexos, PDFs e arquivos privados persistidos em object storage S3; RustFS local. |
| D-15 | PostgreSQL local; produção com banco e storage externos, como Supabase, via conexões e credenciais em `.env`/ambiente. |
| D-16 | Arquitetura multi-tenant desde a base, com isolamento obrigatório de dados e operações. |
| D-17 | Conteúdo privado persistido é protegido por criptografia; a regra vigente é D-36, que cifra valores financeiros e mantém metadados consultáveis. |
| D-18 | brapi como provedor inicial de dados de mercado, encapsulado em conector substituível; plano comercial ainda não definido. |
| D-19 | Histórico de quantidades por data e proventos manuais por valor unitário ou total, com origem e base de quantidade rastreáveis. |
| D-20 | Paleta visual B, violeta, para ações da interface, com variantes clara/escura e tokens definidos em [interface](interface-i18n.md). |
| D-21 | Criptografia simétrica na aplicação com AES-256-GCM e envelope; backend autorizado a decifrar para processamento, sem E2EE. |
| D-22 | Google Cloud KMS em produção por KeyProvider; KEK separada do Supabase e DEKs persistidas somente protegidas. |
| D-23 | Um único administrador de plataforma, o proprietário; isolamento entre tenants e usuários permanece obrigatório. |
| D-24 | RLS no PostgreSQL complementa o isolamento por tenant. Roles restritas e contexto transacional estão implementados; tabelas novas seguem o mesmo padrão e recebem testes. |
| D-25 | Nome do produto: Vintilha, criado a partir de vintém + trilha; preservar a grafia em todos os idiomas. |
| D-26 | Documentar conta administrativa do proprietário e credenciais separadas para migrações/manutenção, com funções, limites, auditoria e recuperação; credenciais privilegiadas fora de web/worker. |
| D-27 | Páginas separadas por área, com visão geral compacta, detalhes e insights contextualizados em cada seção; Investimentos com página própria. |
| D-28 | Saldo inicial representa o saldo imediatamente anterior aos movimentos da data informada; histórico anterior exige revisão da referência. |
| D-29 | Cada usuário tem um único espaço pessoal exclusivo e não participa de espaços de outros usuários. Sem convites, colaboração ou compartilhamento de acesso financeiro. |
| D-30 | DEKs independentes por tenant, finalidade e versão; separação aprovada, mantendo formato/biblioteca, arquivos, rotação e recuperação a detalhar. |
| D-31 | Admin do aplicativo gerencia somente a plataforma e informações operacionais sanitizadas; não pode ler, editar ou assumir o espaço financeiro de outros usuários. |
| D-32 | A interface visual aprovada deve ser a interface dos fluxos funcionais, com gráficos calculados e jornadas completas; o catálogo restante continua no escopo, ressalvada a revisão explícita de RF-13 por D-29. |
| D-33 | A exposição de metadados necessários é reconhecida; o esquema físico deve seguir a regra vigente D-36 e não ganhar campos financeiros em claro por inferência. |
| D-34 | A classificação A/B/C foi aprovada e depois substituída por D-36: somente valores financeiros são cifrados; os metadados permanecem legíveis. |
| D-35 | Escolhas de cálculo de cartões e agenda confirmadas: [módulos persistentes](modulos-persistentes.md#escolhas-de-implementação-confirmadas). |
| D-36 | Cifrar somente valores financeiros; datas, categorias, nomes, descrições e demais metadados ficam legíveis e consultáveis ([módulos persistentes](modulos-persistentes.md#política-de-cifra-d-36)). |
| D-37 | Telas nunca mostram "Indisponível" ou "Sem dados": valor não calculado aparece como `R$ 0,00` neutro com o próximo passo, e listas e gráficos vazios têm placeholders estilizados. Somente apresentação: cálculos seguem sem tratar ausência como zero ([redesign da interface](redesign-interface.md)). |
| D-38 | Logos das instituições ficam na aplicação (`public/institutions/`), inalterados e com o nome visível; a cor é só acento e o cartão usa o layout do Vintilha, sem imitar o cartão físico. Limita o tema de cartão de D-08. Sem fonte oficial validada, usa-se o fallback neutro ([instituições](identidade-instituicoes.md)). |
| D-39 | Beta fechado: administrador único com conta/e-mail separados, área própria sem finanças e login por e-mail/senha, sem MFA obrigatório. Cadastro público fechado; painel cria participantes com senha inicial entregue pessoalmente. Admin define senha temporária em caso de esquecimento; flag persistente exige troca antes do aplicativo. Bootstrap explícito e controlado, sem senha padrão ou promoção automática. Ver [administração](administracao-e-manutencao.md). |
| D-40 | Cards de coleção e linhas de movimentação são clicáveis e não oferecem edição na lista; coleções usam grade a partir de tablet, a conta mostra suas movimentações e o histórico de revisões não aparece como painel ou contagem. |
| D-41 | Open Finance e IA não têm chamadas de produto ativas. Polp/Celcoin é o provedor escolhido; desenvolvimento deve usar sandbox server-side quando o adaptador for implementado. brapi é exceção para dados públicos de mercado conforme D-51. Ver [conectores](conectores-externos.md). |
| D-42 | Textos auxiliares que explicam conceitos, campos e componentes ficam ocultos até a interação com um ícone de ajuda. A explicação abre em pop-up sobreposto, sem alterar o espaçamento ao abrir. Ver [ajuda contextual](redesign-interface.md). |
| D-43 | Em telas estreitas, usar menu lateral fechado por padrão, aberto no canto superior esquerdo. Reaproveitar os módulos e títulos da navegação desktop; em tablets com espaço suficiente, pode permanecer a sidebar. Ver [design da interface](redesign-interface.md). |
| D-44 | Usar a logo fornecida em `artifacts/branding/vintilha-logo.svg` no lugar da marca genérica e como favicon. Preservar o desenho vetorial; derivados rasterizados podem ser usados quando adequados. Ver [identidade visual](interface-i18n.md#responsividade-e-identidade). |
| D-45 | Na interface em português, chamar de **Acertos** o módulo de despesas divididas, valores avulsos entre pessoas e reembolsos. |
| D-46 | Skeleton por módulo, animação breve ao abrir e fechar pop-ups, blur na página atrás deles e animações discretas na interface, respeitando movimento reduzido. Ver [design da interface](redesign-interface.md). |
| D-47 | Toda feature ou correção vem acompanhada de teste na mesma alteração, conforme a [estratégia de testes](estrategia-de-testes.md). Os limites de cobertura só sobem. |
| D-48 | O seletor de tema volta ao menu superior da aplicação, do login e da página pública; a seção Exibição das configurações o mantém. |
| D-49 | O admin pode excluir contas de acesso após reautenticação; a operação apaga o espaço financeiro por cascata, sem leitura administrativa. O fluxo atual é imediato após a confirmação. Retenção e expurgo de backups ainda precisam de política. D-29/D-31 e o administrador único seguem valendo. Ver [painel administrativo](painel-administrativo.md). |
| D-50 | Brevo é o provedor de e-mail transacional, atrás de um conector. Nenhum fluxo do produto envia e-mail até nova autorização. Ver [e-mail transacional](email-transacional.md). |
| D-51 | brapi ativa no conector de mercado, com cache compartilhado sem tenant em Redis e PostgreSQL. Cotações e histórico não têm acompanhamento ao vivo; preço de mercado vira cotação da pessoa só quando ela registra, sem sobrescrever a existente. Ver [dados de mercado](dados-de-mercado.md). |
| D-52 | Investimentos destaca o preço de mercado atrasado e o sugere em operações. Preço negociado digitado ou derivado do total sem custos pode gerar cotação manual no dia, preservando a já existente. O cadastro usa busca de tickers e um tipo por ativo, com ações ON e PN na mesma classe. A interface de Investimentos omite o nome do provedor. Ver [dados de mercado](dados-de-mercado.md). |
| D-53 | O worker atualiza diariamente no PostgreSQL o catálogo completo de tickers públicos da brapi, depois de validar todas as páginas. A busca do cadastro consulta o banco, sem uma chamada externa por texto digitado. Essa rotina atualiza metadados, não preços. A lista não exige token; redistribuição depende de validação dos termos do provedor. Ver [dados de mercado](dados-de-mercado.md). |
| D-54 | A web sincroniza por entidades. Cada escrita devolve as entidades alteradas com seus valores e um cursor; um registro de mudanças por tenant alimenta `snapshot` e `changes`. O cliente aplica as mudanças no cache e recalcula os derivados com modelos de leitura puros compartilhados com o servidor, que continua a autoridade. O cache web permanece só em memória, sem armazenamento permanente. Ver [sincronização por entidades](sincronizacao-por-entidades.md). |
| D-55 | O futuro app Expo é local-first: banco local cifrado (SQLCipher, chave no Keychain/Keystore), escritas offline em fila com `requestId`, versão e ID gerado no aparelho, sincronizadas na volta da conexão pelo mesmo protocolo da web. Open Finance, cotações, PDFs, IA, conteúdo de relatórios e binários de anexos funcionam só online. Regras de negócio têm código único: domínio, contratos, comandos de escrita e modelos de leitura são puros e importados por servidor, web e app, sem reimplementação; toda duplicação exige explicação e aprovação do usuário. O início do app exige nova autorização. Ver [sincronização por entidades](sincronizacao-por-entidades.md). |
| D-56 | A web recebe avisos de mudança por SSE (`GET /api/sync/events`), alimentado por PostgreSQL `LISTEN/NOTIFY` no próprio container web, sem container, Redis ou serviço de tempo real adicional. O aviso leva só tenant e cursor; os dados vêm de `changes`. A escuta usa conexão direta ou pooler em modo sessão, e o polling continua como reserva. Ver [eventos em tempo real](sincronizacao-por-entidades.md#eventos-em-tempo-real). |


## Implementação autorizada de Open Finance — 07/11/2026

A pedido explícito do usuário nesta data: implementar Polp API v2/Celcoin com sandbox exclusivo em desenvolvimento/homologação sintética; configurar modo no servidor, credenciais separadas e bloqueio de produção real. Primeira importação exige prévia e confirmação; sincronizações posteriores aplicam a mesma lógica idempotente, sem eliminar histórico ou correções manuais. CPF fica efêmero, pois sua persistência não foi aprovada. A exclusão do tenant deixa somente referência operacional para confirmar revogação, sem leitura financeira administrativa.

Fontes e cobertura verificável estão em [Open Finance](open-finance.md#fontes-oficiais-consultadas-em-07112026). A implementação não valida plano, SLA, cobertura real, jornada bancária ou produção e não altera os gates de [aceite](entrega-e-aceite.md).
