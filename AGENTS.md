# Instruções para agentes e colaboradores do Vintilha

## Leitura inicial

Leia [agent.md](agent.md) como contrato do produto, [arquitetura técnica](docs/arquitetura-tecnica.md) para a stack aprovada e [segurança multi-tenant](docs/seguranca-multitenant.md) para as fronteiras de acesso e proteção. Use o índice do [README](README.md) para os detalhes do módulo. Este arquivo orienta o trabalho no repositório.

## Diretrizes

- A [fundação persistente](docs/fundacao-persistente.md) de 02/11/2026 acrescenta Better Auth, contas cifradas PostgreSQL/Drizzle, RLS e fluxo `/login` → `/app` (visão geral). Desenvolvimento e homologação usam contas, extratos e valores pessoais sintéticos; dados públicos de mercado podem ser reais. A homologação usa builds otimizados: `NODE_ENV=production` seleciona o runtime, e as flags `VINTILHA_HOMOLOGATION` + `VINTILHA_SYNTHETIC_DATABASE` liberam a aplicação privada e a KEK local nesse Compose; elas não detectam dados reais. O usuário delegou seleção criptográfica, autorizou RLS e aprovou [e-mail de cadastro legível](docs/classificacao-autenticacao.md); isso não flexibiliza a proteção financeira. Rotas, APIs e interface da demo/sandbox foram removidas; os documentos e testes antigos são apenas registros históricos. Não habilitar dados financeiros pessoais reais em produção até o aceite operacional/recuperação.

- Preserve as decisões explícitas do usuário registradas no `agent.md` e no registro de decisões. Instruções mais recentes do usuário prevalecem; atualize a documentação correspondente.
- A fundação visual, a fatia sintética e as jornadas `/demo` e `/sandbox` são históricas; suas rotas, APIs, fixtures e componentes foram removidos em 02/11/2026 a pedido do usuário. A fundação é a identidade persistente e contas, com `/login` levando à visão geral em `/app`; em 02/11/2026 foram acrescentadas fatias persistentes de [saldos, lançamentos, cartões, planejamento e investimentos](docs/modulos-persistentes.md), cada uma parcial e só para desenvolvimento. As [pendências implementadas](docs/modulos-pendencias.md) de 03/11/2026 acrescentam conciliação, importação, multimoeda, acertos, notificações, relatórios, API e MCP, também só para desenvolvimento. Escolhas de implementação marcadas como provisórias nesses documentos aguardam confirmação do usuário. D-41: IA e Pluggy existem apenas como [conectores](docs/conectores-externos.md), com o aviso "Serviço indisponível" nas ações que dependem deles; a brapi saiu dessa regra com D-51. Siga a stack registrada. Criptografia de aplicação com envelope e Google Cloud KMS em produção está aprovada; consulte [chaves](docs/criptografia-e-chaves.md) e não preencha os detalhes ainda pendentes por inferência.
- TypeScript/Node.js, React/Next.js, PostgreSQL/Drizzle, pg-boss, Better Auth e demais ferramentas constam na arquitetura. Meu Pluggy + API, OpenAI com chave própria e Docker/Compose permanecem aceitos; cada integração exige validação.
- D-51: dados de mercado usam a brapi por `MarketDataConnector`, com token só na web e cache compartilhado, sem tenant: Redis (opcional) e depois PostgreSQL no schema `vintilha_market`. Cotações e histórico não têm polling ou acompanhamento ao vivo. Preço de mercado só vira cotação da pessoa quando ela o registra, e nunca sobrescreve cotação existente. A série diária do provedor pode vir ajustada e não entra em avaliações. Ver [dados de mercado](docs/dados-de-mercado.md).
- D-53: o worker atualiza diariamente no PostgreSQL o catálogo completo de tickers públicos da brapi, depois de validar todas as páginas. A busca do cadastro consulta o banco, sem uma chamada externa por texto digitado. A rotina atualiza metadados, não preços, e não exige token. Termos do provedor restringem redistribuição e precisam de validação antes de ampliar a oferta a terceiros. Ver [dados de mercado](docs/dados-de-mercado.md).
- D-50: e-mail transacional usa Brevo por `EmailConnector`, com a chave só no worker e conteúdo sempre via modelo do catálogo. **Nenhum fluxo do produto envia e-mail até nova autorização do usuário.** Ver [e-mail transacional](docs/email-transacional.md).
- Domínio e casos de uso dependem de interfaces internas. SDKs, APIs e tipos de fornecedores ficam nos adaptadores e no bootstrap. O mesmo vale para banco, fila, storage, PDF e futuras fontes de mercado.
- Use object storage para anexos, PDFs e arquivos privados persistidos. RustFS, PostgreSQL e Redis são dependências locais; produção usa serviços externos, como Supabase, sem exigir instâncias locais.
- O [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md) agora inclui PostgreSQL, RustFS, Redis (cache de mercado) e web com volumes persistentes e bootstrap por processo (`npm run dev:up`). Não voltar a um Compose somente web para o desenvolvimento persistente. Produção mantém seu arquivo independente com serviços externos; anexos de lançamentos já usam o bucket, cifrados; Desde 05/11/2026, o [worker](docs/worker.md) executa agendas, atualiza notificações e gera PDFs cifrados no bucket; download só entrega artefato pronto. Continua somente desenvolvimento sintético.
- Trabalho paralelo no mesmo checkout reutiliza uma única web local: se necessário, um agente inicia e mantém `npm run dev:watch`; os demais consultam a rota em `http://localhost:3000` (ou na porta configurada em `WEB_PORT`). Não executar `npm run dev`/`next dev` nem iniciar outro `dev:watch` por agente.
- URLs/endpoints e credenciais de infraestrutura vêm de `.env`/variáveis de ambiente. Não hardcode conexões nem versionar `.env` real; exemplos apenas em `.env.example`.
- Multi-tenancy é requisito desde a base. Toda operação privada exige contexto de tenant e autorização, inclusive jobs, API/MCP, IA, exportação, relacionamentos, cache e objetos.
- **D-36:** cifrar somente dados financeiros (valores monetários). Datas, categorias, tags, nomes, descrições e demais metadados ficam em colunas legíveis para consulta em SQL; filtre no banco e decifre só o necessário. Em dev local com dados sintéticos é permitido apagar dados para mudar o esquema.
- Proteger conteúdo privado com AES-256-GCM na aplicação e criptografia por envelope; KeyProvider usa Google Cloud KMS em produção. Backend/worker são autorizados a decifrar: não prometer E2EE nem bloqueio criptográfico ao dono da infraestrutura. KEK de produção não fica no Supabase, `.env` ou imagem.
- A [pesquisa de metadados](docs/metadados-consultaveis.md) é histórica: D-36 a substitui. Valores, saldos, limites, custos, quantidades e metas continuam cifrados; não colocar valores financeiros em claro.
- Há um único administrador de plataforma; isso não elimina autorização por tenant. RLS está aprovado como barreira complementar contra falhas de escopo, com roles/contexto/pool a implementar e testar. Não adicionar exigência de dois administradores ou alegar proteção contra controle total do backend.
- Consulte [RLS](docs/rls.md) e [administração/manutenção](docs/administracao-e-manutencao.md). Conta admin do aplicativo não é credencial administrativa do banco. Web/worker não recebem conexões administrativas nem podem assumir suas roles; migrações/manutenção exigem configuração explícita em processos separados, sem fallback para elevar DATABASE_URL.
- D-49: admin pode excluir contas de acesso; a exclusão apaga o espaço financeiro por cascata, sem leitura. Toda tabela nova com `tenant_id` declara `REFERENCES vintilha.tenants(id) ON DELETE CASCADE`. Ver [painel administrativo](docs/painel-administrativo.md).
- Priorize regras financeiras brasileiras e suporte real a múltiplas contas. Nenhuma instituição é referência ou prioridade sobre as outras; aplique a identidade visual da instituição selecionada em cada conta e cartão.
- Todas as funcionalidades catalogadas são escopo desejado. Fases de entrega não autorizam excluir módulos ou apresentar um subconjunto como produto completo.
- Planeje cada fluxo para celular, tablet e desktop, com teclado, toque, leitores de tela e temas claro/escuro.
- Na criação de novos componentes de interface, sempre delegue o desenho e a implementação a um subagente capaz. Oriente-o explicitamente a pensar como um designer de UI/UX sênior: manter as informações compactas, definir hierarquia visual e separar identidade, dados e ações para que não disputem o mesmo espaço. A composição deve preservar legibilidade, responsividade, acessibilidade, temas claro/escuro e cobertura equivalente em pt-BR/en. Revise o resultado integrado antes de concluir a entrega.
- Cuidados obrigatórios ao criar ou revisar componentes, apontados pelo usuário em 02/11/2026:
  - **Use o espaço disponível:** no desktop, prefira grades (cards com metade da largura) a linhas finas de largura total, que afastam identidade e dados. O componente pode crescer na vertical para respirar; não comprima informação em uma só linha.
  - **Proximidade:** o que se lê junto fica junto. O nome, o ícone e o dado principal (como o saldo) não ficam em extremos opostos do componente.
  - **Metadados curtos ao lado do que qualificam:** favorita, estado e selos semelhantes ficam na mesma linha do nome da conta ou da instituição, nunca em uma fileira própria. Só crie uma linha se o conteúdo justificar a altura que ela ocupa.
  - **Ações não competem com dados:** em cards de coleção, o card inteiro é o link e a edição fica na página de detalhe. Permite-se no máximo uma ação contextual compacta de próximo passo (D-37), que só aparece quando necessária. O mesmo vale para as linhas de movimentação.
  - **Sem faixas para uma só ação:** em telas pequenas, uma ação não vira uma barra de largura total sob o conteúdo. Reavalie se ela precisa estar ali antes de reposicioná-la.
  - **Detalhe com contexto:** a página de um item mostra também o que está ligado a ele (por exemplo, as movimentações da conta), e não apenas seus atributos e formulários. Não mostre cards, painéis ou contagens de histórico de revisões: passam impressão de inacabado, e os dados continuam preservados no domínio.
  - **Componentes vivos e consistentes:** cards clicáveis têm hover e foco visíveis no contorno inteiro, sem ação exclusiva de hover, e filtros rápidos preservam o contexto. Antes de criar outra variação para coleções, reutilize `CollectionCard`, para que a regra fique no componente, não em cada página.
  - **Confira o resultado na tela:** inspecione capturas em celular, tablet e desktop com dados variados (nomes longos, valores extremos, campos opcionais presentes e ausentes). Lint e testes não revelam espaço mal distribuído.
- D-42: textos auxiliares que explicam conceitos, campos e componentes ficam em ajuda contextual por ícone de interrogação e pop-up sobreposto, sem deslocar o conteúdo ao abrir. Use `HelpPopover`; preserve erros, consequências de confirmação e avisos operacionais/de cobertura visíveis. Ver [ajuda contextual](docs/redesign-interface.md#ajuda-contextual--03112026).
- D-43: em telas estreitas, substituir a navegação inferior por menu lateral fechado por padrão, aberto pelo ícone no canto superior esquerdo. O drawer abre pela esquerda, com somente a largura necessária para boa leitura, e reaproveita os módulos e títulos da navegação desktop. Em tablets com espaço suficiente, pode-se manter a sidebar desktop. Ver [redesign](docs/redesign-interface.md#navegação-móvel-em-drawer--03112026).
- D-46: toda rota sob `/app` tem `loading.tsx` próprio com `page-skeleton`; pop-ups usam `DialogSurface` ou `useExitAnimation` para animar a saída, com `.modal-backdrop` nos modais. Ver [movimento e skeletons](docs/redesign-interface.md#movimento-e-skeletons--04112026).
- Use páginas com foco por área (D-27), com visão geral compacta e Investimentos em página própria; preserve contexto, filtros e privacidade na navegação. Ver [navegação por área](docs/navegacao-por-area.md).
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

## Refinamentos confirmados em 01/11/2026

- D-28: saldo inicial anterior aos movimentos de sua data; histórico anterior exige revisão. A convenção está aprovada, mesmo que o cálculo ainda não esteja implementado.
- D-29/D-31: um espaço pessoal exclusivo por usuário, sem participação ou compartilhamento financeiro. Admin atua apenas na plataforma/contas de acesso e informações operacionais mínimas de conexões; não lê/edita dados financeiros nem assume a identidade de outros usuários.
- D-30: DEKs separadas por tenant, finalidade e versão aprovadas. Formato, biblioteca, arquivos, IAM/recuperação continuam a detalhar.
- D-32: reutilizar a interface visual aprovada nos fluxos funcionais, com gráficos derivados dos casos de uso e jornadas completas; não tratar páginas de preparação como módulos concluídos. D-33 aceita a exposição necessária, mas exige apresentar/revisar a lista física de metadados antes de persistência real.

- D-37: telas não mostram "Indisponível" ou "Sem dados"; valor não calculado é `R$ 0,00` neutro com o próximo passo. Isso é só apresentação: domínio mantém `null` e totais nunca somam ausência como zero. Valor ausente não usa cartão de destaque. Use os componentes de [redesign da interface](docs/redesign-interface.md).

- D-38: logos ficam em `public/institutions/`, inalterados e com o nome visível; cor da instituição é só acento e o cartão não imita o físico. Registre a procedência em [instituições](docs/identidade-instituicoes.md); sem fonte oficial validada, mantenha o fallback neutro.

## Commits

- Use Conventional Commits for every repository commit, including documentation-only changes, with the format `<type>(optional-scope): description`. Keep the type lowercase and the summary short and imperative. Mark breaking changes with `!` and a `BREAKING CHANGE:` footer.
- Keep each commit focused on one task; leave unrelated pre-existing working-tree changes out.

## Testes

**Toda feature ou correção entregue vem acompanhada de teste na mesma alteração.** Código sem teste não está concluído. Sem exceção por tamanho; a única dispensa é mudança puramente visual ou de documentação, e ela deve ser declarada na entrega. Uma correção de defeito começa por um teste que falha sem a correção. Guia completo em [estratégia de testes](docs/estrategia-de-testes.md).

| O que mudou | Onde testar |
| --- | --- |
| Regra de domínio, cálculo, validação | `tests/unit`, com casos de borda e valores monetários exatos |
| Caso de uso | `tests/unit`: autorização, conflito de versão, idempotência, isolamento entre tenants, ausência tratada como `null` |
| Rota de API | Entra sozinha no contrato de `tests/api/route-contract.test.ts` (autenticação, origem, sessão, erros). Comportamento específico ganha teste próprio em `tests/api`; exceção ao contrato precisa de motivo escrito |
| Componente ou formulário | `tests/components`, por papel e nome acessíveis, com os catálogos reais: payload enviado, erros, pendência, foco e, para valores, modo privado e D-37 |
| Adaptador, RLS, cifra, migração | `tests/integration` (PostgreSQL real, sem navegador) |
| Fluxo de tela | `tests/e2e`, um teste por comportamento, com pessoa própria (`signedIn`) e dados criados pela API (`support/seed.ts`). Página nova entra em `pageUrls` |

- **Cubra o comportamento em cada camada afetada.** Continue criando testes de integração quando a mudança tocar em persistência, e testes e2e quando ela alterar o que a pessoa vê ou faz na tela. Um defeito que chegou à tela ganha um teste e2e que falharia com ele, para não voltar.
- **Rode primeiro os testes pertinentes à mudança.** Durante o trabalho, use o arquivo ou caso específico do módulo alterado, por exemplo `npm run test:e2e -- tests/e2e/cards.test.ts` ou `npm run test:integration -- tests/integration/postgres.test.ts -t "ticker snapshot|lease expired"`. Não rode a suíte inteira de outra área por uma mudança localizada.
- Antes de concluir, rode `npm run typecheck`, `npm run lint` e `npm run format:check`, além dos arquivos unitários, de API e de componente pertinentes com `npm test -- <arquivos>`. Para persistência e tela, selecione os casos afetados, por exemplo `npm run test:integration -- tests/integration/postgres.test.ts -t "ticker snapshot|lease expired"` e `npm run test:e2e -- tests/e2e/market-data.test.ts tests/e2e/investment-forms.test.ts`. `npm run test:coverage` aplica limiares globais e executa toda a suíte coberta; use-o quando a mudança for ampla, alterar os limiares ou o usuário pedir, não por padrão em uma mudança localizada. Rode uma suíte completa somente quando a mudança afetar comportamento compartilhado ou vários módulos, quando a execução focada não cobrir os riscos relevantes, ou quando o usuário pedir. Relate os comandos executados e seus resultados.
- **O CI não roda os testes de navegador.** Execute localmente os arquivos E2E pertinentes à mudança; a CI não substitui essa verificação.
- Os limites de cobertura em `vitest.config.mts` só sobem. Não os reduza, não remova nem enfraqueça teste para fazer a suíte passar, e não use `skip`.
- Um defeito conhecido e ainda não corrigido fica como `it.fails`, com comentário explicando o motivo. Ao corrigir, troque por `it`.
- Teste comportamento, não implementação; use apenas dados sintéticos identificados. Cobertura mostra o que não foi testado, não prova que o que foi executado está correto: afirme o resultado.

## Validação

Em alterações de documentação, verifique links locais, referências de requisitos, configuração e consistência das decisões. Quando houver código, valide regras financeiras, contratos de adaptadores, isolamento entre tenants, proteção da persistência, importação repetida, localização e responsividade relevantes à mudança. Não marque como implementado ou testado algo que existe apenas como requisito.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
