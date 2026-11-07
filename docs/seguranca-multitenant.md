# Segurança multi-tenant e criptografia

Atualização em **05/11/2026**: o [worker](worker.md#fluxo-e-autorização) reconstitui autorização por tenant/finalidade, sem cookies, com elegibilidade e lock transacional contra revogação. PDFs usam DEKs de finalidade `report-files`, separadas de `values`, e storage cifrado. O mapa físico novo e as lápides operacionais de exclusão estão documentados; não libera produção privada.

Atualização em 02/11/2026: a [primeira fatia persistente](fundacao-persistente.md) implementa RLS/transações, autenticação/titularidade e envelope de registros para contas. Não estende automaticamente proteção aos módulos futuros nem libera produção. A [classificação de identidade revisada](classificacao-autenticacao.md) permite e-mail de cadastro legível por instrução expressa; isso não altera a proteção dos dados financeiros, tokens e segredos.

Estado: **multi-tenancy, isolamento e criptografia do conteúdo privado são obrigatórios desde a base**. Modelo aprovado: AES-256-GCM na aplicação, envelope e Google Cloud KMS em produção. A classificação de metadados foi aprovada em D-34; schema físico e implementação continuam pendentes. Ver [chaves](criptografia-e-chaves.md) e [metadados consultáveis](metadados-consultaveis.md). A [base sintética](base-aplicacao.md) e o [ciclo de lançamentos](ciclo-local-contas-lancamentos.md) verificam acesso, relações e agregações isoladas em memória, sem dados reais, somente fora de produção. Não implementa autenticação Better Auth, RLS, criptografia ou proteção de persistência; esses requisitos permanecem pendentes.

A fatia administrativa de 02/11/2026 aplica D-39: admin sem tenant financeiro; papel/bloqueio/flag persistentes em schema de identidade. APIs, páginas e repositórios revalidam autorização no servidor; a troca atômica exige a credencial atual e revoga sessões. O provisionamento inicial usa somente o processo migrator explícito. RLS financeiro não é relaxado. [Mapa e limites](administracao-e-manutencao.md#fronteiras-e-esquema-físico).

## Modelo de ameaça aprovado

O backend é confiável e pode decifrar para sincronização, cálculos, relatórios, anexos e IA autorizada. A proteção visa exposição isolada de banco/storage e suas cópias, sem expor conteúdo privado cifrado junto com as chaves em claro. Não é E2EE e não promete impedir acesso por quem controla a aplicação ou suas permissões de decifragem.

O proprietário será o único administrador de plataforma. Isso não elimina usuários/tenants separados nem dispensa prevenção de erros de escopo. Metadados operacionais deliberadamente legíveis ainda revelam relações, contagens e atividade; a lista final será explicitamente classificada.

O [e-mail transacional](email-transacional.md#persistência-e-o-que-fica-guardado) de 05/11/2026 guarda destinatário e parâmetros só cifrados, sob RLS, com DEK de finalidade `email-content`, e os apaga ao concluir. A chave do provedor fica apenas no worker.

## Contexto e escopo de acesso

- Tenant é a fronteira de isolamento dos dados privados. D-29 define um espaço pessoal exclusivo por usuário, sem participação em outros espaços e sem compartilhamento de acesso.
- Vários usuários têm tenants separados. Não existe acesso financeiro global do admin, convite ou papel financeiro em tenant alheio. Serviços/jobs executam somente no escopo do usuário e finalidade autorizados.
- Toda operação privada exige contexto de tenant e ator autorizado, humano ou de sistema. Tenant enviado por parâmetro/header não é prova de autorização; validar titularidade exclusiva do espaço e capacidade no servidor.
- Propagar esse contexto em repositórios, anexos, PDF, importação, exportação, API/MCP, IA, jobs e logs de auditoria.
- Leituras, escritas, agregações e relacionamentos privados têm escopo obrigatório. IDs opacos não são controle de acesso.
- Jobs restauram o contexto de serviço/tenant e verificam se ainda podem atuar antes de acessar dados ou credenciais. Não usar uma sessão global irrestrita para contornar a autorização.
- Segregar caches e histórico por tenant, limpar contexto no logout ou revogação de sessão e não compartilhar resposta privada em cache público do Next.js.
- Catálogos públicos de bancos/ativos e preços públicos podem ter escopo compartilhado explicitamente definido; vínculo de carteira, quantidade, custo e interesse do usuário continuam privados.

## Isolamento no banco e no storage

- A autorização dos serviços e repositórios é obrigatória. RLS está aprovado como defesa complementar contra consultas sem escopo entre tenants, com roles e contexto a implementar/testar. RLS não protege contra o dono/superusuário do banco; o número de administradores humanos não define sua utilidade.
- Não presumir que conexão Drizzle, papel administrativo, worker ou chave de servidor estejam sujeitos às mesmas políticas de um cliente autenticado por JWT.
- Objetos privados são referenciados por identificadores internos e metadados de pertencimento. Prefixos de tenant ajudam na organização, mas não concedem autorização.
- Buckets de anexos e relatórios são privados. A aplicação verifica tenant e permissão antes de ler, excluir ou preparar acesso a um arquivo.
- Fluxos de URL assinada, se adotados, têm escopo e duração limitados e precisam ser compatíveis com a criptografia escolhida. Uma URL assinada não cifra o conteúdo.
- Decidir depois se entrega ocorre por streaming autenticado, URL assinada de conteúdo protegido ou outro fluxo adequado. Não impor agora um caminho que exija salvar cópia em claro no storage.
- **Exceção explícita (D-51):** o cache de dados públicos de mercado é compartilhado entre tenants por desenho, no schema `vintilha_market` e no Redis. Não tem `tenant_id` nem RLS, porque não guarda nada de uma pessoa: chaves por fonte e símbolo, colunas restritas por `CHECK`, web sem `DELETE` e worker sem acesso. O acesso continua passando por um caso de uso autorizado no tenant, que resolve o ativo da pessoa e consulta o cache só com o símbolo. Quantidades, custos e cotações registradas ficam nas tabelas privadas. Ver [dados de mercado](dados-de-mercado.md#persistência-e-isolamento).

## Fluxo de RLS aprovado

O [guia de RLS](rls.md) explica o comportamento com exemplos de leitura/escrita, roles e reuso de conexões. A [administração e manutenção](administracao-e-manutencao.md) detalha as credenciais operacionais e suas funções.

1. Better Auth autentica o usuário; o backend verifica que ele é o titular exclusivo do tenant e tem permissão da operação. Identidade de serviço/job também exige escopo autorizado.
2. O adaptador de persistência abre uma transação e define o tenant autorizado apenas naquele contexto transacional, na mesma conexão usada pelas consultas.
3. Políticas das tabelas privadas com escopo de tenant verificam linhas existentes por `USING` e novas versões/inserções por `WITH CHECK`, além dos grants e permissões da aplicação.
4. Ausência de contexto válido não autoriza linhas privadas. Ao finalizar por commit ou rollback, o contexto local termina; testar reuso da conexão/pool.
5. Role normal da aplicação não é superusuária, não tem BYPASSRLS e não deve ser owner das tabelas. Administração/migrações usam identidade separada; avaliar FORCE ROW LEVEL SECURITY como reforço conforme ownership real.

Web/worker não recebem credenciais administrativas PostgreSQL nem podem assumir suas roles. D-31: a conta admin do aplicativo não pode ler conteúdo financeiro de outros usuários; funções administrativas exigem autorização própria, e acesso privado continua vinculado ao tenant. Migrações/manutenção usam configuração explícita em processos separados, sem fallback para a conexão normal.

O backend e as políticas continuam confiando no contexto corretamente autorizado. Uma variável de sessão não prova por si só titularidade do tenant nem protege contra execução arbitrária capaz de alterá-la. RLS ajuda a conter filtros esquecidos e falhas de escopo; não substitui autorização, proteção de SQL ou criptografia.

Aplicar políticas ao modelo final de domínio e identificar explicitamente catálogos globais e schemas de infraestrutura, como fila/autenticação; não ativar uma política genérica em tabelas de terceiros por inferência. Acesso a objetos S3 e chaves KMS continua autorizado nos respectivos adaptadores, sem herdar automaticamente RLS da tabela.

Referências: [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html), [SET LOCAL](https://www.postgresql.org/docs/current/sql-set.html) e [set_config](https://www.postgresql.org/docs/current/functions-admin.html).

## Requisito de criptografia em repouso

A proteção obrigatória abrange conteúdo privado persistido no PostgreSQL e no object storage, incluindo valores financeiros, dados pessoais, anexos, PDFs, relatórios arquivados, entradas de integração e credenciais persistidas. Backups, réplicas e cópias derivadas preservam essa proteção. Metadados consultáveis são exceções explícitas conforme classificação aprovada em D-34; não se deve chamar esses metadados de anônimos.

- O desenho deve cobrir conteúdo privado em filas, falhas, logs, auditoria, caches persistentes e arquivos temporários. Preferir não gravar dados sensíveis quando bastarem referências sanitizadas.
- Criptografia não substitui autorização, isolamento ou proteção em trânsito; as três responsabilidades são exigidas.
- Não considerar criptografia de disco/do fornecedor como atendimento automaticamente suficiente ao requisito multi-tenant. Camadas de proteção e modelo de ameaça ainda precisam de definição explícita.
- AES-256-GCM e envelope estão escolhidos; KEK de produção fica no Google Cloud KMS, e DEKs independentes são persistidas somente protegidas. DEKs por tenant/finalidade/versão estão aprovadas. Formato, biblioteca, limites, arquivos, rotação e indexação continuam sujeitos ao desenho detalhado.
- EncryptionService/KeyProvider isolam as implementações. O SDK Google fica no adaptador; não há chave mestra em claro no Supabase, na imagem ou no `.env` de produção.
- Não adicionar fallback silencioso para gravar dados privados em claro se faltar chave, ocorrer erro ou o serviço de chaves estiver indisponível.
- `.env` configura provedor e recurso KMS, com autenticação ADC apropriada ao ambiente. O adaptador local só usa chave montada em desenvolvimento ou na homologação sintética explícita. Não há chave mestra padrão; o Compose normal de produção recusa o provedor local.

## Impacto no desenho financeiro

decimal.js e contratos decimais exatos permanecem acordados para cálculo. Valores e campos privados são abertos no backend autorizado; a classificação aprovada limita candidatos por tenant, IDs operacionais e mês, mantendo dia e conteúdo cifrados. O schema físico ainda precisa implementar a política.

Não assumir que campos criptografados continuam permitindo `SUM`, busca textual, ordenação, filtros, deduplicação ou índices convencionais. Também não introduzir cópias numéricas, índices ou resumos em claro como atalho antes de discutir o que podem revelar.

Relatórios, conciliação e totais são calculados no backend após decifrar os candidatos. Resumos financeiros persistidos continuam cifrados, com invalidação/versionamento. A lista final de metadados e os planos de consulta serão medidos; não paginar antes de filtros privados e apresentar uma lista parcial como completa.

## IA, fornecedores e documentos

- Adaptadores só acessam os dados e credenciais necessários à operação autorizada. Enviar dados à OpenAI depende de IA habilitada e do contexto permitido.
- Metadados de objetos, nomes de arquivos, títulos de relatórios, logs de ferramentas e exceções não podem se tornar canais de vazamento de valores ou identidade.
- Não armazenar a chave do tenant ou chave de plataforma em payload de job, documento ou mensagem de chat.
- Cotações públicas podem ser consultadas sem enviar posições privadas. Mesmo consultas públicas precisam ter credenciais e consumo atribuídos de forma controlada.
- Separar conteúdo persistido criptografado da apresentação após acesso autorizado. O modelo escolhido permite acesso pelo backend e não deve ser descrito como ponta a ponta.

## Decisões pendentes da discussão criptográfica

1. Lista física de campos/metadados, finalidade, exposição e classificação de autenticação.
2. Implementação de DEKs por tenant/finalidade/versão já aprovada, formato/versionamento, biblioteca, nonces e limites de uso; AES-256-GCM já escolhido.
3. Recursos Google, IAM/ADC, cache, rotação, revogação, recuperação e descarte; Google Cloud KMS/envelope já escolhidos.
4. Campos pesquisáveis, índices, agregações, deduplicação e implicações de confidencialidade.
5. Upload, geração de PDF, temporários, streaming e download com o formato escolhido.
6. Regras RLS/roles, pools, tarefas administrativas e acesso de suporte.
7. Requisitos locais versus produção, backups/restauração e migração de chaves/dados.
8. Escopo das chaves próprias de IA/integrações e eventual configuração por tenant.

## Critérios de aceite obrigatórios

- Tentativa de acessar outro tenant falha em interface, API, IA, worker, exportação e storage, inclusive com ID válido de um recurso alheio.
- Testes com dois tenants e dados sintéticos garantem que filtros, relacionamentos, caches e somas não misturam os contextos.
- Inspeção da persistência/cópias demonstra a proteção esperada: campos privados cifrados e somente metadados documentados legíveis, sem duplicatas financeiras em claro para consultas.
- Ausência/erro de chave impede a persistência privada afetada, sem downgrade silencioso nem corrupção do registro existente.
- Backup/restauração preserva pertencimento, proteção e capacidade de recuperar dados para o tenant correto; permissões e chaves são verificadas conjuntamente.
- Remoção ou revogação de acesso impede novas leituras e gera o tratamento previsto para tarefas, sessões e links temporários.

O esquema criptográfico e esses critérios precisam ser definidos e validados antes de uma entrega com dados privados reais em produção. Trabalho local anterior deve usar dados sintéticos e registrar explicitamente que a proteção ainda não está concluída.
