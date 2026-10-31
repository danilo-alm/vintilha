# Arquitetura técnica

Estado: **diretrizes técnicas aprovadas; implementação não iniciada**. Complementa o [contrato funcional](../agent.md). AES-256-GCM/envelope e Google Cloud KMS em produção estão aprovados no [modelo de chaves](criptografia-e-chaves.md). Versões e detalhes físicos permanecem pendentes; [metadados consultáveis](metadados-consultaveis.md) são proposta em revisão.

## Stack acordada

| Área | Escolha | Uso previsto |
| --- | --- | --- |
| Linguagem/runtime | TypeScript em modo estrito e Node.js LTS | Código de servidor, integrações, worker e tipos compartilhados. |
| Aplicação | React e Next.js com App Router | Interface web e endpoints HTTP no mesmo projeto. |
| Interface | Tailwind CSS e shadcn/ui | Componentes próprios, temas e responsividade. |
| Tabelas/estado remoto | TanStack Table e TanStack Query | Filtros, seleção em lote, paginação e atualização das telas interativas. |
| Formulários/validação | React Hook Form e Zod | Formulários e validação explícita nas fronteiras do servidor. |
| I18n | next-intl | pt-BR, inglês, pluralização e formatação. |
| Banco relacional | PostgreSQL | Persistência, integridade relacional e transações. |
| Acesso ao banco | Drizzle ORM e migrações SQL versionadas | Implementação dos repositórios, sem expor o ORM ao domínio. |
| Isolamento no banco | RLS PostgreSQL, além da autorização dos serviços | Políticas por tenant com role normal restrita e contexto transacional autorizado. |
| Criptografia | AES-256-GCM na aplicação e envelope; Google Cloud KMS em produção | Conteúdo privado protegido em repouso, com backend autorizado a decifrar. |
| Precisão | decimal.js e representação decimal exata | Valores, quantidades, custos, preços e arredondamentos explícitos. |
| Tarefas | pg-boss | Fila persistente, agendamento e novas tentativas sobre PostgreSQL. |
| Autenticação | Better Auth | Conta local, sessões, senha, TOTP e recuperação; passkeys suportadas como evolução. |
| Gráficos | Recharts | Gráficos financeiros interativos, com apresentação acessível. |
| Open Finance | Adaptador Meu Pluggy usando SDK oficial Node | Dados próprios, respeitando o caminho gratuito escolhido. |
| Dados de mercado | Adaptador brapi por MarketDataConnector | Instrumentos, cotações e histórico conforme cobertura/plano; posições e proventos manuais no domínio. |
| IA | Adaptador OpenAI usando SDK oficial e Responses API | Function calling e Structured Outputs validados pelo servidor. |
| Object storage | Interface S3 e adaptador com AWS SDK for JavaScript v3 | RustFS local e serviço S3 compatível externo em produção. |
| PDF | Adaptador Playwright/Chromium com templates HTML/CSS | Geração no worker e armazenamento do resultado no object storage. |
| Testes | Vitest, Playwright e fast-check | Regras, integração, jornadas e propriedades financeiras. |
| Distribuição | Docker e Docker Compose | Aplicação/worker; dependências locais opcionais por ambiente. |
| Proxy/HTTPS | Caddy, conforme ambiente de acesso | Terminação TLS e encaminhamento à aplicação. |
| Backup | pg_dump e restic como base inicial | Dump consistente, objetos, configuração recuperável e teste de restauração. |

Fixar releases estáveis e compatíveis no início da implementação, com dependências e imagens versionadas. Não presumir que versões intituladas `latest`, previews ou betas sejam adequadas para produção.

## Organização: monólito modular com worker

Uma aplicação, organizada por módulos de domínio, e um processo de worker independente. Interface, API, IA e tarefas reutilizam os mesmos serviços de aplicação e regras financeiras.

Módulos previstos: identidade/acesso, tenants/espaços, contas, lançamentos, conciliação, cartões, planejamento, investimentos, relatórios, documentos, instituições e integrações.

```mermaid
flowchart LR
    Browser["Celular / tablet / desktop"] --> Web["Next.js: interface e API"]
    Web --> App["Casos de uso e domínio compartilhados"]
    Worker["Worker Node.js"] --> App
    App --> Ports["Interfaces internas"]
    Ports --> PG["Adaptadores PostgreSQL / pg-boss"]
    Ports --> S3["Adaptador object storage S3"]
    Ports --> Providers["Adaptadores Pluggy / OpenAI / mercado"]
    Ports --> Crypto["EncryptionService / KeyProvider: Google Cloud KMS"]
```

O diagrama representa dependências de código, não um container por caixa. Regras financeiras não ficam em componentes React, handlers HTTP ou código específico de SDK. Next.js e worker são entradas diferentes dos mesmos casos de uso.

## Conectores internos obrigatórios

Domínio e casos de uso dependem de interfaces próprias. SDKs, chamadas HTTP a provedores, consultas Drizzle, detalhes S3 e bibliotecas de infraestrutura ficam restritos aos adaptadores e à composição da aplicação.

| Interface conceitual | Responsabilidade | Implementação inicial |
| --- | --- | --- |
| BankDataConnector | Consultar contas, cartões, movimentos e situação do vínculo externo. | Meu Pluggy / SDK Pluggy. |
| InvestmentPositionsConnector | Obter custódia e operações privadas quando cobertas. | Pluggy, após prova de cobertura. |
| MarketDataConnector | Consultar instrumentos, preços, histórico e eventos públicos conforme capacidades disponíveis. | brapi; plano, transporte/SDK e cobertura a validar. |
| AIConnector | Gerar respostas estruturadas, solicitar ferramentas permitidas e transmitir conteúdo. | OpenAI / Responses API. |
| Repositórios de domínio | Persistir e consultar entidades e projeções autorizadas, com unidade transacional. | PostgreSQL / Drizzle. |
| ObjectStorage | Armazenar, ler, inspecionar e remover objetos com contexto e escopo autorizados. | S3 / AWS SDK v3. |
| JobQueue e JobScheduler | Enfileirar, agendar, acompanhar e repetir tarefas com contexto de tenant. | pg-boss. |
| IdentityAccess | Identificar ator, sessão e capacidades de acesso. | Better Auth; autorização financeira nos serviços. |
| PdfRenderer | Transformar um relatório autorizado e versionado em PDF. | Playwright/Chromium. |
| EncryptionService / KeyProvider | Cifrar/verificar conteúdo e proteger/abrir DEKs com contexto autorizado. | AES-256-GCM/envelope; adaptador Google Cloud KMS em produção e local de teste. |

Os nomes são conceituais; assinaturas e organização de diretórios serão definidas na implementação. Preferir contratos pequenos por responsabilidade, sem criar uma abstração para cada chamada de biblioteca.

### Regras das fronteiras

- Objetos de domínio e DTOs internos não carregam classes, erros ou tipos específicos de SDKs externos.
- Traduzir erros de fornecedor para categorias próprias: autorização, limite, indisponibilidade, validação e cobertura parcial, mantendo diagnóstico sanitizado.
- Origem, identidade externa e limitações permanecem rastreáveis, sem tornar o ID do fornecedor a identidade primária local.
- Toda operação privada recebe um contexto de tenant e ator autorizado, inclusive em jobs, IA, relatórios e objetos.
- Injetar implementações no ponto de composição de web/worker; não construir clientes de fornecedores dentro das regras financeiras.
- Usar adaptadores falsos para testes de domínio e testes de contrato para cada implementação real.
- A interface web chama a API da aplicação; as APIs de Pluggy, brapi, OpenAI, banco e storage são acessadas pelo servidor através dos adaptadores.
- Separar integração com provedor de autorização: ter uma credencial válida não concede acesso ao conteúdo de qualquer tenant.

## Ambientes e serviços

| Ambiente | Aplicação | Dados e objetos |
| --- | --- | --- |
| Local | Web e worker em desenvolvimento ou Docker. | PostgreSQL e RustFS locais; volumes pertencem aos respectivos serviços. |
| Produção | Web e worker em containers persistentes; proxy quando necessário. | PostgreSQL gerenciado e object storage S3 externo, por exemplo Supabase. |

O Compose local poderá incluir `postgres` e `rustfs`. A implantação de produção deve aceitar apenas as conexões externas, sem iniciar nem exigir essas instâncias locais. Caddy e rotina de backup são componentes operacionais conforme o ambiente.

Supabase é infraestrutura externa compatível a validar. Essa escolha não implica adotar Supabase Auth, PostgREST, Realtime ou SDK de frontend; Better Auth e os contratos internos continuam sendo a base acordada.

Conexões, endpoints e credenciais são fornecidos por variáveis de ambiente, documentadas em [configuração](configuracao.md) e no [.env.example](../.env.example). Nenhum endpoint real, senha ou chave será versionado.

## Persistência financeira e criptografia

- Adotar uma base de movimentos efetivados balanceados, inspirada em partidas dobradas, com ajustes/correções rastreáveis. O modelo físico e as invariantes por moeda ainda serão detalhados.
- Separar registros de origem, interpretação normalizada, correções do usuário e previsões. Reimportações preservam os vínculos e não sobrescrevem correções silenciosamente.
- Usar decimal.js nos cálculos e strings decimais nos contratos. Precisão, escala e arredondamento são definidos por campo e moeda/produto.
- PostgreSQL `NUMERIC` é a representação exata de referência para campos numéricos cuja persistência nesse formato for permitida pelo desenho criptográfico. Essa escolha não autoriza salvar valores financeiros em texto claro.
- Conteúdo privado cifrado na aplicação com AES-256-GCM/envelope. KEK de produção fica no Google Cloud KMS por KeyProvider; DEKs persistem somente protegidas. Backend/worker podem decifrar e não há promessa de E2EE ou bloqueio ao dono da infraestrutura.
- A pesquisa de metadados propõe IDs/estados operacionais e recorte mensal legíveis para selecionar candidatos. Datas exatas, valores, descrições e vínculo privado da carteira permanecem cifrados; classificação física ainda em revisão. Não prometer `SUM`, ordenação ou filtros diretamente sobre ciphertext.
- Cálculos e filtros privados ocorrem após abertura autorizada; resumos persistidos também são cifrados e precisam de invalidação/versionamento.
- Avaliações, quantidades de ativos e custos podem exigir mais precisão que centavos; manter a distinção descrita em [investimentos](investimentos.md).
- Tenancy e criptografia são requisitos da base, não migrações opcionais para depois do compartilhamento familiar.

## Fila e integrações

- Web e worker compartilham serviços de domínio, mantendo limites de concorrência separados para banco, IA e renderização.
- Jobs são persistentes e podem executar mais de uma vez. Handlers devem ser idempotentes e preservar proveniência, sem duplicar compras, eventos ou relatórios.
- Payloads de fila contêm referências e o mínimo de metadados necessário. Conteúdo financeiro privado, tokens e documentos não devem ser copiados sem proteção para payload, saída, erros ou histórico de execução.
- Usar conexão PostgreSQL adequada ao processo. A URL do worker e a de migrações podem diferir da conexão web; todas apontam ao banco lógico esperado e são configuradas por ambiente.
- Migrações e manutenção usam processos e credenciais próprios, ausentes de web/worker; não elevar a role normal nem usar fallback administrativo para DATABASE_URL. A conta admin do produto mantém autorização financeira por tenant. Ver [RLS](rls.md) e [administração](administracao-e-manutencao.md) para fluxo, funções e limites.
- Validar privilégios de criação/migração do schema da fila e dimensionar os pools. `LISTEN/NOTIFY`, se habilitado, exige conexão com sessão preservada; polling é alternativa suportada, não uma justificativa para assumir que qualquer pooler serve a qualquer operação.
- brapi é o provedor inicial de mercado aprovado, por adaptador substituível. Domínio, fórmulas e interface não dependem de seus campos, tickers internos ou respostas. A escolha não contrata plano pago nem garante todos os endpoints.
- MarketDataConnector informa capacidades de busca, cotação, histórico e eventos, limites e indisponibilidade. Provento manual e histórico de quantidades não dependem de suporte de dividendos no provedor. Trocar adaptador preserva identidade local, dados privados, preços de referência e proveniência; não reescreve avaliações passadas silenciosamente.

## IA e relatórios

- AIConnector encapsula o SDK e Responses API. Function calling aciona uma lista de ferramentas internas autorizadas; não oferecer execução livre de SQL ou acesso arbitrário a tenants.
- Structured Outputs e Zod validam estrutura; correção financeira depende dos serviços determinísticos e das evidências.
- Chave própria, modelo configurável, controles de consumo e envio mínimo de contexto. Modelo específico e escopo futuro de BYOK por tenant permanecem pendentes.
- Relatórios geram uma versão com período, base e evidências. PDF e demais arquivos privados são enviados ao object storage; no PostgreSQL ficam os registros e referências protegidos conforme o esquema de segurança.
- Templates HTML/CSS têm tratamento próprio de impressão. Chromium pode ficar apenas na imagem/target do worker.

## Interface, marcas e localização

- Componentes financeiros próprios sobre shadcn/ui e Tailwind, com temas e acessibilidade verificados; biblioteca não substitui design ou testes.
- TanStack Table para tabelas e TanStack Query para estado remoto interativo, com chaves de cache segregadas por tenant e limpeza em troca de contexto.
- Catálogo de instituições com identidade estável, fontes e SVGs validados. Ativos públicos de marca podem ser distribuídos com a aplicação; anexos e PDFs privados pertencem ao object storage.
- next-intl desde o início, com idioma, moeda, fuso e regras brasileiras independentes.

## Verificação e pontos em aberto

Vitest para domínio e serviços; fast-check para invariantes financeiras; integração com PostgreSQL/RustFS reais em ambiente isolado; testes de contrato com cada adaptador externo; Playwright para fluxos responsivos, I18n e temas.

Antes de persistir dados privados reais em produção, definir e validar o esquema criptográfico e os testes de isolamento. O contrato mínimo está em [segurança multi-tenant](seguranca-multitenant.md).

Permanecem em aberto: formato/biblioteca e granularidade final das DEKs, parâmetros e recursos KMS, classificação física dos metadados, políticas RLS/roles, modelo OpenAI, plano/capacidades da brapi, escalas/arredondamentos, rentabilidade, topologia final, retenção/recuperação e versões das dependências. Um único administrador de plataforma não altera o isolamento obrigatório entre tenants.
