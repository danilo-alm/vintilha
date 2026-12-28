# Instruções para agentes do Vintilha

O Vintilha é um programa self-hosted de finanças pessoais para o Brasil: quem usa instala no próprio computador ou servidor, e uma instalação pode ter várias pessoas (D-93). Não é vendido nem cobrado. Ainda não está publicado e não tem usuários: mudanças incompatíveis são permitidas, e dados de desenvolvimento podem ser apagados para mudar o esquema.

Este arquivo traz as regras de quase toda tarefa. O resto fica em `docs/`: abra só o que a tabela indica. Um fato mora em um lugar só; se dois textos divergirem, valem o código e a decisão mais recente do Danilo, e o texto errado é corrigido na mesma alteração.

## Onde ler

| Vai mexer em | Leia antes |
| --- | --- |
| Escopo, requisito RF-xx, vocabulário, o que o produto não faz | [contrato do produto](docs/contrato-produto.md); regra detalhada em [requisitos funcionais](docs/requisitos-funcionais.md) |
| Decisão D-xx: o que vale e por quê | [registro de decisões](docs/decisoes-e-fontes.md) |
| O que já existe, limites e escolhas provisórias | [módulos persistentes](docs/modulos-persistentes.md) e [módulos complementares](docs/modulos-pendencias.md) |
| Camadas, pastas, onde colocar código | [arquitetura](docs/arquitetura-tecnica.md) |
| Cálculo, comando, modelo de leitura, store da web, `/api/sync` | [sincronização por entidades](docs/sincronizacao-por-entidades.md) |
| Rota de API | [limites de requisição](docs/limites-de-requisicao.md) e [segurança](docs/seguranca-multitenant.md); API com token em [API pública e MCP](docs/api-publica.md) |
| Tabela, migração, role | [RLS](docs/rls.md) e o mapa do que é cifrado em [módulos persistentes](docs/modulos-persistentes.md#política-de-cifra-d-36) |
| Cifra, chave | [criptografia e chaves](docs/criptografia-e-chaves.md) |
| Tela, componente, cor, ícone, vazio, movimento | [design da interface](docs/redesign-interface.md) |
| Texto, idioma, data, dinheiro em campo, `Select` | [interface e I18n](docs/interface-i18n.md) |
| Avaliar a interface: designer sênior sem contexto do produto, personas, capturas de todas as telas | [revisão de interface](docs/revisao-de-interface.md) |
| Landing, cadastro, login | [landing, cadastro e login](docs/landing-publica.md); capturas em [artifacts/landing](artifacts/landing/README.md) |
| Marca, voz, post, vídeo | repositório irmão `../vintilha-social`, a partir do `CLAUDE.md` dele |
| Aplicativo para celular (`mobile/`) | [aplicativo para celular](docs/app-mobile.md) |
| Logo ou cor de banco | [identidade das instituições](docs/identidade-instituicoes.md) |
| Investimentos | [investimentos](docs/investimentos.md); cotações e tickers em [dados de mercado](docs/dados-de-mercado.md) |
| Fornecedor externo | [conectores](docs/conectores-externos.md), depois [Open Finance](docs/open-finance.md) ou [e-mail](docs/email-transacional.md) |
| Agenda, notificação, PDF, fila | [worker](docs/worker.md) |
| Painel `/admin`, contas de acesso, credenciais do banco | [administração](docs/administracao-e-manutencao.md) |
| Exportação completa | [exportação integral](docs/exportacao-integral.md) |
| Variável de ambiente | [configuração](docs/configuracao.md) |
| Subir ou publicar | [desenvolvimento](docs/ambiente-desenvolvimento.md), [homologação](docs/ambiente-homologacao.md), [operação e produção](docs/operacao.md) |
| Teste | [estratégia de testes](docs/estrategia-de-testes.md) |
| O que falta para usar dados reais | [critérios de aceite](docs/entrega-e-aceite.md) |

## Regras que não se quebram

**Dados**

- Só dados pessoais sintéticos, em código, testes, logs, exemplos e documentação. A instalação de produção é só do Danilo, com os dados reais dele (D-69); foi apagada em 28/12/2026 e vai subir do zero. Nunca copie nada de lá para cá. Abrir para outras pessoas depende do [aceite](docs/entrega-e-aceite.md).
- Não versione `.env` real nem segredo. Conexões e credenciais vêm do ambiente, sem valor fixo no código; variável nova entra em `.env.example` e, se for de produção, em `compose.production.yaml`, só no serviço que a usa.
- D-50: **nenhum fluxo envia e-mail** até o Danilo autorizar. Em desenvolvimento e homologação, Open Finance só no sandbox. O produto não tem IA (D-73).

**Tenant (D-29, D-31)**

- Cada pessoa tem um espaço exclusivo. Toda operação privada exige tenant e autorização no caso de uso, inclusive em job, API/MCP, cache, arquivo e exportação. ID vindo do cliente não prova posse.
- O administrador cuida de contas de acesso e da operação: nunca lê, edita ou assume finanças de alguém.
- Tabela com `tenant_id` declara `REFERENCES vintilha.tenants(id) ON DELETE CASCADE`, RLS forçada, grants mínimos e teste com dois tenants. Web e worker não recebem credencial de migração; não eleve `DATABASE_URL`.

**Cifra (D-36)**

- Cifre valores financeiros (valor, saldo, limite, custo, quantidade, meta). Datas, nomes, categorias e descrições ficam legíveis, para consulta em SQL. Sem chave, a operação falha: não há alternativa em claro.
- Anexos e PDFs vão cifrados para o object storage. O backend pode decifrar: não prometa ponta a ponta nem operação só local.
- No navegador, dado financeiro fica só na memória da aba: nada em localStorage, IndexedDB ou service worker.

**Dinheiro**

- Use os tipos decimais do domínio, nunca ponto flutuante. Valor desconhecido é `null` e não entra em total como zero.
- Transferência própria, pagamento de fatura, parcela, pendência e estorno não contam duas vezes ([RF-03 e RF-05](docs/requisitos-funcionais.md)).
- Edição da pessoa prevalece sobre importação e sincronização. Resposta externa vazia nunca apaga histórico.

**Código único**

- Procure a função existente antes de escrever uma regra, e estenda-a. Cálculo, validação, comando e visão moram em `src/modules/<módulo>/{domain,contracts,commands,read-models}`, sem I/O, relógio ou framework, porque servidor, web e o app Expo (D-55) usam o mesmo código. **Componente não calcula valor financeiro.**
- Se duplicar parecer inevitável, pare e explique ao Danilo motivo, alternativas e custo. Aprovada, a cópia entra na [tabela de duplicações](docs/sincronizacao-por-entidades.md#duplicações-justificadas) com teste de paridade.
- SDK e tipo de fornecedor ficam em `src/adapters` e `src/bootstrap`; domínio e casos de uso dependem de interfaces internas.

**Rotas**

- Rota de API usa `privateHttp`, `identityHttp` ou `publicApi`, que aplicam sessão, origem, erro sanitizado e limite (D-57). Exceção: `/api/access/registration` não tem sessão e faz essas verificações por conta própria (D-59). Escrita privada passa sempre por `privateHttp`, que devolve as mudanças para a tela. Rota cara (arquivo, exportação, fornecedor) entra em `heavyReads`/`heavyWrites` de `src/modules/limits/limits.ts`.
- Página nova em `/app` tem `loading.tsx` próprio (D-46) e entra em `pageUrls` de `tests/e2e/support/seed.ts`.

**Texto**

- Todo texto existe em `src/messages/pt-BR.json` e `en.json`, com a mesma cobertura. Trocar o idioma não muda moeda, fuso nem regra brasileira.
- D-93: não fale de preço, assinatura, plano, gratuidade ou garantia do Vintilha, nem anuncie como pronto o que não existe.

## Interface

Direção (D-60): ver em vez de ler. Os detalhes de componentes e tokens estão em [design da interface](docs/redesign-interface.md).

- A resposta principal da tela se entende em 3 segundos, sem ler uma frase. Prefira número, soma que fecha (`Sum`), barra ou gráfico a parágrafo.
- Explicação de conceito vai para `HelpPopover` (D-42). Erro, confirmação e aviso de cobertura ficam visíveis.
- Em 320 e 390 px, nada quebra linha dentro de cartão e valor monetário nunca é truncado: reduza o conteúdo, não a letra.
- Azul-noite em menu, topo e **um** bloco principal por página. Violeta só para ação, lugar atual e foco. Verde e vermelho só com significado, junto de sinal ou texto.
- Cor, raio, espaço e letra vêm de `src/design/tokens.ts`; rode `pnpm tokens` e não edite `src/app/tokens.css`. Ícones de área e de conceito vêm de `src/components/icons`. Assim o app React Native reaproveita tudo.
- Valor não calculado aparece como `R$ 0,00` neutro com o próximo passo, sem destaque (D-37). Não escreva "Indisponível" ou "Sem dados".
- Coleção usa `CollectionCard`: o cartão inteiro é o link, a edição fica no detalhe e cabe no máximo uma ação compacta de próximo passo (D-40). Nome, estado e valor principal ficam próximos.
- O detalhe de um item mostra o que está ligado a ele. Não mostre histórico de revisões.
- No desktop, prefira grade a linhas finas de largura total. No celular, uma ação sozinha não vira faixa.
- Tudo funciona em celular, tablet e desktop, com teclado, toque e leitor de tela, nos temas claro e escuro. O modo privado oculta valores também em gráficos e textos acessíveis.
- Logo de banco fica inalterado, com o nome visível, e a cor é só acento (D-38). Nenhuma instituição é prioritária, exceto nas sugestões de banco do cadastro (D-67).
- Componente novo: delegue desenho e implementação a um subagente capaz, orientado a pensar como designer de UI/UX sênior, e revise o resultado integrado. Se você já é esse subagente, faça o trabalho.
- Quando o Danilo pedir "o designer" ou "as personas", siga [revisão de interface](docs/revisao-de-interface.md): quem avalia roda isolado, sem este arquivo nem as decisões, e quem conhece o produto tria e corrige.
- No celular, duas ou mais ações em fila preenchem a linha: use `action-row` (`PageHeader`, `Section` e `Panel` já usam).
- Antes de concluir, olhe capturas em celular, tablet e desktop com nomes longos, valores extremos e campos vazios. Lint e teste não veem espaço mal distribuído.

## Branches e PRs (D-96)

A `main` é a única branch permanente e tudo sai dela. O GitHub recusa push direto, inclusive do Danilo.

1. Trabalho novo, de agente ou subagente, começa em uma branch curta a partir da `main` atualizada, nunca de outra branch: `git fetch origin && git switch --no-track -c <tipo>/<assunto> origin/main`.
2. Para trabalhar em paralelo ou com o checkout ocupado, use uma worktree própria: `git worktree add --no-track -b <tipo>/<assunto> .claude/worktrees/<assunto> origin/main`. Não troque a branch de um checkout com mudanças de outra pessoa ou sessão.
3. Uma tarefa por branch, com PR para a `main`. Se a `main` andou, junte `origin/main` na branch e rode de novo o que a mudança afeta.
4. O merge é por squash, com o CI verde: o GitHub não exige, então confira. O título do PR (ou do commit, se houver um só) vira o commit na `main` e segue Conventional Commits, porque o release-please tira dele a versão e o `CHANGELOG.md`.
5. Depois do merge, apague a branch, local e no GitHub, e a worktree, conferindo antes se não há nada sem commit.
6. Versão só sai pelo PR do release-please. O merge dele **implanta em produção**: só com pedido do Danilo. Não crie tag nem mude a versão à mão ([releases](docs/operacao.md#releases-e-deploy-d-71)).

## Trabalho no checkout

- Uma única web local, em `http://localhost:3000` (ou `WEB_PORT`). Se não houver, um agente mantém `pnpm dev:watch`. Não rode `pnpm dev`, `next dev` ou outro watcher.
- Outros agentes podem estar editando: releia o arquivo antes de alterar e não desfaça mudanças alheias.
- Condição, preço e limite de fornecedor mudam: confira na fonte e registre link e data no documento do módulo.
- Decisão do Danilo vai para o [registro](docs/decisoes-e-fontes.md), sem renumerar as existentes. Escolha sua, ainda não confirmada, é marcada como provisória. Não registre como feito ou testado o que é só requisito.
- Mudou comportamento, mude o documento do módulo na mesma alteração, no presente, sem relato de entrega.
- Commits só quando pedidos, em Conventional Commits: `<type>(optional-scope): description`, tipo em minúsculas, resumo curto e imperativo, uma tarefa por commit. Mudança incompatível leva `!` e rodapé `BREAKING CHANGE:`.

## Testes

**Toda feature ou correção traz teste na mesma alteração** (D-47). Correção começa por um teste que falha sem ela. A única dispensa é mudança puramente visual ou de documentação, declarada na entrega.

| O que mudou | Onde testar |
| --- | --- |
| Domínio, cálculo, validação | `tests/unit`: bordas e valores exatos |
| Caso de uso | `tests/unit`: autorização, versão, idempotência, isolamento, `null` |
| Rota de API | entra sozinha em `tests/api/route-contract.test.ts`; comportamento próprio em `tests/api` |
| Componente, formulário | `tests/components`: papel e nome acessíveis, catálogos reais, payload, erro, pendência, foco, modo privado |
| Adaptador, RLS, cifra, migração | `tests/integration` |
| O que a pessoa vê ou faz | `tests/e2e`: um teste por comportamento, com `signedIn` e dados criados pela API |

```sh
pnpm test <arquivos>                                                # unidade, API e componente
pnpm test:integration tests/integration/postgres.test.ts -t "<caso>"
pnpm test:e2e tests/e2e/<a>.test.ts tests/e2e/<b>.test.ts           # um por vez na máquina
pnpm typecheck && pnpm lint && pnpm format:check                    # antes de concluir
```

- Rode só o que a mudança afeta. Suíte completa, só em mudança compartilhada ou a pedido. O CI não roda E2E: rode os pertinentes aqui, vários arquivos na mesma execução, porque cada uma compila o app antes de começar. Em matriz de telas, use `displays` do harness, sem multiplicar idioma, tema e largura.
- Formate apenas os arquivos que editou (`pnpm exec prettier --write <arquivos>`). `docs/*.md` fica fora do `format:check`: não passe prettier neles.
- Não reduza limite de cobertura, não enfraqueça teste e não use `skip`. Defeito conhecido fica como `it.fails`, com o motivo.
- Relate os comandos executados e o resultado de cada um.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
