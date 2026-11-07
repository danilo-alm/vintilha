# Vintilha

**Atualização em 05/11/2026:** [worker funcional](docs/worker.md) para relatórios agendados, notificações e PDFs cifrados, integrado ao ambiente local. Somente dados sintéticos; produção privada continua bloqueada.

**Atualização em 06/11/2026:** há um Compose isolado para [homologação em servidor próprio](docs/ambiente-homologacao.md), com builds otimizados, PostgreSQL, RustFS e Redis locais. Ele gera chaves na primeira inicialização e continua limitado a dados sintéticos.

Vintilha é um tracker financeiro pessoal self hosted, pensado para o Brasil e múltiplas contas. O produto completo continua definido em [agent.md](agent.md), RF-01 a RF-30.

**Estado em 02/11/2026:** primeira fatia persistente de identidade e contas: login Better Auth, segundo fator, espaço exclusivo, PostgreSQL/Drizzle, migrations, RLS e conteúdo privado cifrado. A [landing pública](docs/landing-publica.md) é a entrada em `/`; oferece `/login` para visitantes e `/app`, a visão geral, para participantes autenticados, preservando os destinos administrativos e de troca obrigatória de senha, sem expor dados privados. As rotas `/demo`, `/sandbox` e `/api/sandbox`, seus fixtures e a interface sintética foram removidos a pedido do usuário. E-mail de cadastro permanece legível por autorização do usuário. Os [limites, mapa físico e operação](docs/fundacao-persistente.md) distinguem código entregue de produção ainda bloqueada. Em 02/11/2026 também foram entregues, só para desenvolvimento, as fatias persistentes de [saldos, lançamentos, cartões, planejamento e investimentos manuais](docs/modulos-persistentes.md), cada uma com seus limites; os demais módulos (conciliação, importação, multimoeda, integrações, IA, relatórios, API) não estão concluídos.

O [inventário e sequência](docs/evolucao-produto.md) mapeia todos os requisitos. A infraestrutura e a interface de demonstração foram removidas; os registros e testes dos protótipos permanecem como histórico e não representam rotas ou jornadas atuais. Nenhuma integração financeira externa está ativa e dados reais em produção continuam bloqueados até o aceite de proteção e recuperação.

A [primeira fatia administrativa do beta](docs/administracao-e-manutencao.md#primeira-fatia-entregue--operação-do-beta) acrescenta `/admin`, gestão de participantes, senha inicial/temporária com troca obrigatória e auditoria. Bootstrap controlado por `npm run dev:provision-admin` no desenvolvimento ou `npm run homolog:provision-admin` na homologação, via stdin privado; sem conta/senha padrão ou espaço financeiro para o administrador.

## Executar e verificar

Use Node.js LTS (referência local em `.nvmrc`: 22.22.3), npm e Docker/Compose. O [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md) agora sobe **web + worker + PostgreSQL + RustFS**, prepara roles/migrations e bucket privado e gera configuração local fora do Git. Não há usuário/senha padrão, cadastro público nem bootstrap administrativo por primeiro acesso. Não colocar credenciais ou dados reais no chat.

```sh
npm ci
npm run dev:up
npm run dev:status
npm run dev:check
```

A apresentação fica em [localhost:3000](http://localhost:3000/) e o acesso em [login](http://localhost:3000/login); RustFS em [localhost:9000](http://localhost:9000/health) e [console:9001](http://localhost:9001). PostgreSQL fica na rede interna, sem publicar porta no host. `npm run dev:watch` ativa live reload; `npm run dev:down` preserva volumes. Acesso é provisionado por `npm run dev:provision` com JSON privado via stdin, conforme o guia. Não inserir dados financeiros reais neste estágio.

Verificações ([estratégia de testes](docs/estrategia-de-testes.md)): `npm run test`, `npm run test:coverage`, `npm run lint`, `npm run typecheck`, `npm run check:messages`, `npm run format:check` e `npm run build`. `npm run test:integration` usa Docker para criar e remover PostgreSQL e RustFS temporários e verificar isolamento, cifra, adaptadores e PDF Chromium. `npm run test:e2e` também usa o Chrome local e um servidor Next temporário para percorrer os fluxos, com axe em todas as páginas. Nenhum dos dois conecta ao banco existente do operador. As suítes E2E antigas de demo/sandbox foram removidas a pedido do usuário e permanecem apenas no histórico Git.

O Compose local usa volumes persistentes e tarefas operacionais separadas da web. O [Compose de produção](compose.production.yaml) continua independente, com banco/storage externos, como Supabase, sem containers PostgreSQL/RustFS locais. Anexos e PDFs já usam storage cifrado; recuperação e produção privada continuam pendentes. Os limites do worker estão no guia de operação.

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
- Cada usuário tem um espaço exclusivo, sem participação em outros espaços. O único administrador cuida da plataforma e não recebe acesso financeiro aos usuários.
- Saldo inicial imediatamente anterior aos movimentos do dia e DEKs por tenant/finalidade/versão aprovados. Implementação de saldo e proteção ainda pendentes.
- Metadados legíveis têm exposição reconhecida; a [lista proposta](docs/metadados-consultaveis.md#lista-aprovada-de-metadados-consultáveis) ainda exige revisão física antes dos dados reais. Esquema, roles e recuperação serão validados.
- RLS PostgreSQL aprovado como proteção complementar entre tenants, além da autorização no backend e da criptografia; implementação e testes de políticas ainda pendentes.
- Conta administrativa do proprietário e credenciais operacionais separadas para migrações/manutenção; execução normal sem credencial administrativa do banco.
- Modelo OpenAI, plano da brapi e demais escolhas detalhadas ainda pendentes constam na documentação técnica. Versões do primeiro scaffold estão fixadas em `package.json` e `package-lock.json` como proposta inicial, sem estabelecer política permanente de atualização.

## Documentação

- [Ambiente local PostgreSQL/RustFS/web](docs/ambiente-desenvolvimento.md): inicialização, volumes, credenciais por processo, comandos e evidências.
- [Ambiente de homologação](docs/ambiente-homologacao.md): Compose isolado para servidor próprio, configuração inicial, acesso e limites do beta.
- [Worker: execução e operação](docs/worker.md): responsabilidades, autorização, persistência, PDF, configuração e recuperação em desenvolvimento.
- [Plano de implementação do worker](docs/plano-worker.md): diagnóstico atual, autorização de serviço, fila, relatórios, notificações, PDFs, testes e operação; proposta inicial de 05/11/2026, acompanhada pelo guia da implementação.

- [Fundação persistente e evidências](docs/fundacao-persistente.md): código entregue, mapa físico, configuração, limpeza e limites.
- [Landing pública](docs/landing-publica.md): redesign, pesquisa de conversão, CTAs por sessão, FAQ, capturas sintéticas responsivas e aceite.
- [Redesign da interface](docs/redesign-interface.md): sistema visual, D-37 (zero neutro), estados vazios e estrutura de cada página.
- [Pendências implementadas](docs/modulos-pendencias.md): conciliação, importação, multimoeda, acertos, notificações, relatórios, API e o que continua pendente.
- [E-mail transacional](docs/email-transacional.md): conector Brevo, outbox cifrado, fila, painel, configuração e limites; nenhum fluxo do produto envia e-mail.
- [Dados de mercado](docs/dados-de-mercado.md): conector brapi, cache compartilhado Redis → PostgreSQL sem tenant, registro de cotações pela pessoa, fontes e limites do plano.
- [Conectores externos](docs/conectores-externos.md), [API pública e MCP](docs/api-publica.md) e [exportação integral](docs/exportacao-integral.md).
- [Módulos persistentes](docs/modulos-persistentes.md): saldos, lançamentos, cartões, planejamento e investimentos, mapa físico, escolhas provisórias e verificação; indica o commit onde a interface demo/sandbox pode ser consultada.
- [Inventário RF-01 a RF-30](docs/evolucao-produto.md): lacunas, dependências e sequência.
- [Classificação de autenticação](docs/classificacao-autenticacao.md): revisão aprovada com e-mail legível.

| Documento                                                                                 | Conteúdo                                                                                                             |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [agent.md](agent.md)                                                                      | Contrato funcional, decisões do usuário e índice dos requisitos.                                                     |
| [AGENTS.md](AGENTS.md)                                                                    | Instruções para agentes e colaboradores deste repositório.                                                           |
| [Arquitetura técnica](docs/arquitetura-tecnica.md)                                        | Stack aprovada, módulos, interfaces e adaptadores.                                                                   |
| [Plano de implementação](docs/plano-implementacao.md)                                     | Inventário, rotas de todos os módulos, fluxos, etapas e lacunas.                                                     |
| [Navegação por área](docs/navegacao-por-area.md)                                          | Registro histórico da interface demo/sandbox removida.                                                               |
| [Interface funcional e gráficos](docs/interface-funcional.md)                             | Registro histórico dos fluxos e gráficos sintéticos removidos.                                                       |
| [Análise comparativa de finanças pessoais](docs/analise-comparativa-financas-pessoais.md) | Pesquisa de código e interface de Maybe, Actual, Firefly III e ezBookkeeping, com estudos por projeto e prioridades. |
| [Melhorias do comparativo](docs/melhorias-comparativo.md)                                 | Consultas rápidas, contexto na lista e CSV sintético autorizado do recorte.                                          |
| [Ciclo local de contas e lançamentos](docs/ciclo-local-contas-lancamentos.md)             | Registro histórico dos fluxos sintéticos removidos.                                                                   |
| [Cenários sintéticos reutilizáveis](docs/cenarios-sinteticos.md)                          | Registro histórico dos conjuntos de teste que foram removidos da interface.                                          |
| [Base da aplicação](docs/base-aplicacao.md)                                               | Registro histórico da fatia sintética anterior à persistência.                                                       |
| [Fundação visual](docs/fundacao-visual.md)                                                | Registro histórico do scaffold visual e demo removidos.                                                              |
| [Configuração](docs/configuracao.md)                                                      | PostgreSQL/RustFS locais, serviços externos e contrato de variáveis de ambiente.                                     |
| [Segurança multi-tenant](docs/seguranca-multitenant.md)                                   | Isolamento obrigatório, criptografia e decisões criptográficas pendentes.                                            |
| [RLS explicado](docs/rls.md)                                                              | Exemplos de isolamento por linha, contexto transacional, roles, limites e validação.                                 |
| [Painel administrativo](docs/painel-administrativo.md) | Brainstorm dos módulos, exclusão de conta, integrações e auditoria. |
| [Administração e manutenção](docs/administracao-e-manutencao.md)                          | Conta admin, credenciais operacionais, funções administrativas, bootstrap, auditoria e recuperação.                  |
| [Criptografia e chaves](docs/criptografia-e-chaves.md)                                    | Envelope, Google Cloud KMS, permissões, rotação, cache e recuperação.                                                |
| [Metadados consultáveis](docs/metadados-consultaveis.md)                                  | Pesquisa e proposta de campos legíveis, exposição e estratégias de consulta.                                         |
| [Visão do produto](docs/visao-produto.md)                                                 | Objetivo, público, princípios, jornadas e vocabulário.                                                               |
| [Requisitos funcionais](docs/requisitos-funcionais.md)                                    | Contas, lançamentos, cartões, orçamento, metas, patrimônio e espaços exclusivos.                                     |
| [Investimentos](docs/investimentos.md)                                                    | Aba de carteira, posições manuais, regras de cálculo e avaliação de APIs de preços/custódia.                         |
| [Open Finance e Meu Pluggy](docs/open-finance.md)                                         | Conexão, limites, sincronização, consentimentos e qualidade dos dados.                                               |
| [IA, insights e relatórios](docs/ia-insights-relatorios.md)                               | Usos da IA, chave própria, evidências, privacidade e relatórios.                                                     |
| [Select personalizado](docs/select-personalizado.md)                                      | Componente visual reutilizável, integração aos formulários e matriz de verificação.                                  |
| [Interface e internacionalização](docs/interface-i18n.md)                                 | Navegação, responsividade, acessibilidade, idiomas e formatação.                                                     |
| [Identidade das instituições](docs/identidade-instituicoes.md)                            | Catálogo brasileiro, logos, cores e identificação de contas e cartões.                                               |
| [Operação self hosted](docs/operacao-self-hosted.md)                                      | Docker, persistência, backup, segurança e diagnóstico.                                                               |
| [Entrega e critérios de aceite](docs/entrega-e-aceite.md)                                 | Etapas propostas, cenários de validação e pendências.                                                                |
| [Decisões e fontes](docs/decisoes-e-fontes.md)                                            | Registro das decisões, limites das referências e fontes oficiais.                                                    |

## Como usar esta documentação

Comece pelo `agent.md`, leia a arquitetura e consulte os documentos de domínio antes de implementar cada módulo. A stack já foi discutida e registrada; detalhes ainda abertos não devem ser presumidos. O [.env.example](.env.example) distingue as variáveis usadas agora dos contratos futuros de infraestrutura; não contém segredos. Compose injeta somente as variáveis necessárias ao web. Mantenha documentação e implementação alinhadas.

As condições de serviços externos foram consultadas em **31/10/2026** e devem ser verificadas novamente na implementação. Não há promessa de cobertura bancária universal, histórico completo ou atualização em tempo real.
