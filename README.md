# Vintilha

Vintilha é um tracker financeiro pessoal self hosted, pensado para o Brasil, com múltiplas contas, conexão bancária pelo Meu Pluggy e insights com OpenAI usando chave própria. O nome combina **vintém + trilha**: o dinheiro do cotidiano construindo um caminho.

**Estado do projeto:** documentação funcional e diretrizes técnicas aprovadas; implementação não iniciada. Ainda não há aplicação, integração ativa ou configuração executável de Docker.

## Decisões confirmadas

- Uso pessoal no Brasil, com suporte equivalente a instituições diversas e identidade visual correspondente em cada conta e cartão.
- Meu Pluggy + API, respeitando o limite gratuito atual de cinco conexões próprias.
- OpenAI como provedor inicial de IA, com chave do proprietário da instalação.
- Docker e Docker Compose para distribuição e operação self hosted.
- Interface web responsiva para celular, tablet e desktop, com acabamento visual e acessibilidade.
- Português brasileiro como idioma padrão e inglês como segundo idioma; internacionalização preparada para outros idiomas.
- Todos os módulos do brainstorming fazem parte do escopo desejado. As etapas organizam a entrega e não removem requisitos.
- Investimentos com aba própria, histórico de quantidades por data e proventos manuais por unidade ou total; brapi como fonte inicial de mercado por conector substituível. Custódia automática depende de validação.
- Stack: TypeScript/Node.js, React/Next.js, PostgreSQL/Drizzle, pg-boss, Better Auth, Tailwind/shadcn/ui, TanStack, next-intl, Zod, decimal.js e ferramentas detalhadas na arquitetura.
- Conectores/interfaces internas isolam SDKs e APIs de provedores, persistência, filas, storage e geração de PDF.
- Anexos, PDFs e arquivos privados ficam em object storage S3: RustFS local e serviço externo compatível, como Supabase Storage, em produção.
- PostgreSQL local em desenvolvimento; conexões de banco/storage externos em produção, configuradas por `.env`/variáveis de ambiente.
- Arquitetura multi-tenant desde a base. Conteúdo privado cifrado na aplicação com AES-256-GCM/envelope; Google Cloud KMS em produção e backend autorizado a decifrar, sem promessa de E2EE.
- Um único administrador de plataforma. Política de metadados consultáveis pesquisada como proposta para revisão; detalhes de esquema, roles e recuperação ainda serão validados.
- RLS PostgreSQL aprovado como proteção complementar entre tenants, além da autorização no backend e da criptografia; implementação e testes de políticas ainda pendentes.
- Conta administrativa do proprietário e credenciais operacionais separadas para migrações/manutenção; execução normal sem credencial administrativa do banco.
- Modelo OpenAI, plano da brapi, versões exatas e demais escolhas detalhadas ainda pendentes constam na documentação técnica.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [agent.md](agent.md) | Contrato funcional, decisões do usuário e índice dos requisitos. |
| [AGENTS.md](AGENTS.md) | Instruções para agentes e colaboradores deste repositório. |
| [Arquitetura técnica](docs/arquitetura-tecnica.md) | Stack aprovada, módulos, interfaces e adaptadores. |
| [Configuração](docs/configuracao.md) | PostgreSQL/RustFS locais, serviços externos e contrato de variáveis de ambiente. |
| [Segurança multi-tenant](docs/seguranca-multitenant.md) | Isolamento obrigatório, criptografia e decisões criptográficas pendentes. |
| [RLS explicado](docs/rls.md) | Exemplos de isolamento por linha, contexto transacional, roles, limites e validação. |
| [Administração e manutenção](docs/administracao-e-manutencao.md) | Conta admin, credenciais operacionais, funções administrativas, bootstrap, auditoria e recuperação. |
| [Criptografia e chaves](docs/criptografia-e-chaves.md) | Envelope, Google Cloud KMS, permissões, rotação, cache e recuperação. |
| [Metadados consultáveis](docs/metadados-consultaveis.md) | Pesquisa e proposta de campos legíveis, exposição e estratégias de consulta. |
| [Visão do produto](docs/visao-produto.md) | Objetivo, público, princípios, jornadas e vocabulário. |
| [Requisitos funcionais](docs/requisitos-funcionais.md) | Contas, lançamentos, cartões, orçamento, metas, patrimônio e compartilhamento. |
| [Investimentos](docs/investimentos.md) | Aba de carteira, posições manuais, regras de cálculo e avaliação de APIs de preços/custódia. |
| [Open Finance e Meu Pluggy](docs/open-finance.md) | Conexão, limites, sincronização, consentimentos e qualidade dos dados. |
| [IA, insights e relatórios](docs/ia-insights-relatorios.md) | Usos da IA, chave própria, evidências, privacidade e relatórios. |
| [Interface e internacionalização](docs/interface-i18n.md) | Navegação, responsividade, acessibilidade, idiomas e formatação. |
| [Identidade das instituições](docs/identidade-instituicoes.md) | Catálogo brasileiro, logos, cores e identificação de contas e cartões. |
| [Operação self hosted](docs/operacao-self-hosted.md) | Docker, persistência, backup, segurança e diagnóstico. |
| [Entrega e critérios de aceite](docs/entrega-e-aceite.md) | Etapas propostas, cenários de validação e pendências. |
| [Decisões e fontes](docs/decisoes-e-fontes.md) | Registro das decisões, limites das referências e fontes oficiais. |

## Como usar esta documentação

Comece pelo `agent.md`, leia a arquitetura e consulte os documentos de domínio antes de implementar cada módulo. A stack já foi discutida e registrada; detalhes ainda abertos não devem ser presumidos. O [.env.example](.env.example) é um contrato documental sem segredos, não uma instalação executável. Mantenha documentação e implementação alinhadas quando o desenvolvimento começar.

As condições de serviços externos foram consultadas em **31/10/2026** e devem ser verificadas novamente na implementação. Não há promessa de cobertura bancária universal, histórico completo ou atualização em tempo real.
