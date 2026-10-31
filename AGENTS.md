# Instruções para agentes e colaboradores do Vintilha

## Leitura inicial

Leia [agent.md](agent.md) como contrato do produto, [arquitetura técnica](docs/arquitetura-tecnica.md) para a stack aprovada e [segurança multi-tenant](docs/seguranca-multitenant.md) para as fronteiras de acesso e proteção. Use o índice do [README](README.md) para os detalhes do módulo. Este arquivo orienta o trabalho no repositório.

## Diretrizes

- Preserve as decisões explícitas do usuário registradas no `agent.md` e no registro de decisões. Instruções mais recentes do usuário prevalecem; atualize a documentação correspondente.
- O projeto tem requisitos funcionais e diretrizes técnicas aprovadas; implementação não iniciada. Siga a stack registrada. Criptografia de aplicação com envelope e Google Cloud KMS em produção está aprovada; consulte [chaves](docs/criptografia-e-chaves.md) e não preencha os detalhes ainda pendentes por inferência.
- TypeScript/Node.js, React/Next.js, PostgreSQL/Drizzle, pg-boss, Better Auth e demais ferramentas constam na arquitetura. Meu Pluggy + API, OpenAI com chave própria e Docker/Compose permanecem aceitos; cada integração exige validação.
- Domínio e casos de uso dependem de interfaces internas. SDKs, APIs e tipos de fornecedores ficam nos adaptadores e no bootstrap. O mesmo vale para banco, fila, storage, PDF e futuras fontes de mercado.
- Use object storage para anexos, PDFs e arquivos privados persistidos. RustFS e PostgreSQL são dependências locais; produção usa serviços externos, como Supabase, sem exigir instâncias locais.
- URLs/endpoints e credenciais de infraestrutura vêm de `.env`/variáveis de ambiente. Não hardcode conexões nem versionar `.env` real; exemplos apenas em `.env.example`.
- Multi-tenancy é requisito desde a base. Toda operação privada exige contexto de tenant e autorização, inclusive jobs, API/MCP, IA, exportação, relacionamentos, cache e objetos.
- Proteger conteúdo privado com AES-256-GCM na aplicação e criptografia por envelope; KeyProvider usa Google Cloud KMS em produção. Backend/worker são autorizados a decifrar: não prometer E2EE nem bloqueio criptográfico ao dono da infraestrutura. KEK de produção não fica no Supabase, `.env` ou imagem.
- A [pesquisa de metadados](docs/metadados-consultaveis.md) é proposta para revisão, não aprovação automática de todas as colunas. Não introduzir valores, descrições, carteira ou agregados financeiros em claro para facilitar SQL. Fixar política de metadados e detalhes de chaves antes de persistir dados reais em produção; até validar, usar dados sintéticos localmente.
- Há um único administrador de plataforma; isso não elimina autorização por tenant. RLS está aprovado como barreira complementar contra falhas de escopo, com roles/contexto/pool a implementar e testar. Não adicionar exigência de dois administradores ou alegar proteção contra controle total do backend.
- Consulte [RLS](docs/rls.md) e [administração/manutenção](docs/administracao-e-manutencao.md). Conta admin do aplicativo não é credencial administrativa do banco. Web/worker não recebem conexões administrativas nem podem assumir suas roles; migrações/manutenção exigem configuração explícita em processos separados, sem fallback para elevar DATABASE_URL.
- Priorize regras financeiras brasileiras e suporte real a múltiplas contas. Nenhuma instituição é referência ou prioridade sobre as outras; aplique a identidade visual da instituição selecionada em cada conta e cartão.
- Todas as funcionalidades catalogadas são escopo desejado. Fases de entrega não autorizam excluir módulos ou apresentar um subconjunto como produto completo.
- Planeje cada fluxo para celular, tablet e desktop, com teclado, toque, leitores de tela e temas claro/escuro.
- Use I18n desde o início da interface. Português brasileiro e inglês devem ter cobertura equivalente; novos idiomas devem ser adicionáveis sem alterar regras financeiras.
- Separe idioma, moeda, fuso horário e regras de negócio. Trocar o idioma não transforma uma conta brasileira em uma conta estrangeira.
- Use a identidade da instituição em contas, cartões e contextos relevantes. Preserve nome textual e alternativa visual quando o logo falhar.
- Cálculos financeiros devem ser determinísticos, precisos e auditáveis. IA explica resultados calculados e não inventa valores, histórico ou disponibilidade de dados.
- Respeite edições do usuário durante reimportações e sincronizações. Nunca elimine histórico local porque uma resposta externa veio vazia.
- Trate transferências próprias, parcelas, faturas, pendências e estornos conforme as regras documentadas para impedir dupla contagem.
- Não inclua credenciais reais, extratos pessoais ou dados financeiros do usuário em código, logs, exemplos, fixtures ou documentação versionada. Use dados sintéticos identificados.
- Chaves de OpenAI e Pluggy ficam no servidor. Não solicitar credenciais para tarefas exclusivamente documentais.
- Não prometa privacidade integralmente local: a conexão bancária usa Pluggy e o uso habilitado de IA envia o contexto necessário à OpenAI.
- Verifique condições atuais dos provedores antes da implementação e registre fonte e data quando houver mudança relevante.
- Atualize requisitos e critérios de aceite quando comportamentos mudarem. Registre decisões técnicas somente depois de discutidas ou autorizadas.

## Validação

Em alterações de documentação, verifique links locais, referências de requisitos, configuração e consistência das decisões. Quando houver código, valide regras financeiras, contratos de adaptadores, isolamento entre tenants, proteção da persistência, importação repetida, localização e responsividade relevantes à mudança. Não marque como implementado ou testado algo que existe apenas como requisito.
