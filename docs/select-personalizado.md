# Select personalizado

Referência: 01/11/2026. Pedido do usuário: substituir a aparência nativa dos selects, incluindo o menu aberto. Recorte de RF-23/24/25, preservando os fluxos de RF-01/02/03/06. O [plano anterior ao código](plano-implementacao.md#ciclo-de-select-personalizado--01112026) registra inventário, dependências e aceite. Alterações preexistentes de outras tarefas foram preservadas.

## Comportamento e uso

Em 03/11/2026, o Select e o MultiSelect passaram a usar a mesma fonte de estilos dos demais [campos de formulário](redesign-interface.md#campos-de-formulário--03112026). O comportamento e o menu não mudaram; o texto do campo fechado usa 16 px no celular, como os outros campos, e o estado inválido ganhou um ícone.

`src/components/ui/select.tsx` reúne campo e menu, usando Radix Select 2.3.8 e os tokens do Vintilha. `LabeledSelect` acrescenta o rótulo. A lista é desenhada pela aplicação em um portal; não depende da aparência do seletor do sistema operacional. O painel acompanha o tema, marca a seleção com um sinal de confirmação, realça o item em foco, suporta texto longo e limita sua altura e posição ao espaço disponível na tela. Campo e opções têm alvo mínimo de 44 px.

Teclado: Espaço/setas abrem, Home/End e setas navegam, digitação procura opções, Enter seleciona e Escape cancela. Clicar fora também cancela. Ao fechar, o foco volta ao campo e a página volta a receber interações. Enquanto aberto, o fundo fica inerte; o estado anterior é preservado e restaurado. Não se removem verificações de acessibilidade para aceitar o menu.

O componente recebe `id`, `options` (`value`, `label`, `disabled` opcional), `value`/`onValueChange` ou `defaultValue`, `name`, `disabled`, `form`, `ref` e atributos ARIA do botão. O ref aponta ao campo visível, permitindo foco de erro pelo React Hook Form. `defaultValue` define o valor inicial; use estado controlado ou uma `key` para mudar a seleção após navegação com novos filtros. Opção vazia é um valor válido para “Todos”, “Sem categoria” e “Sem instituição”. O código auxiliar usado pelo primitive nunca é enviado ao caso de uso: o campo de formulário contém o valor original. Selects desabilitados por um fieldset mantêm as regras de envio do formulário.

Em 02/11/2026, a [revisão de Organização](redesign-interface.md#revisão-de-organização--02112026) acrescentou `portalContainer` opcional: dentro de um `<dialog>` nativo, passar o elemento do diálogo para que o menu fique na mesma camada modal e receba foco/interações. Fora desse contexto, o portal continua no destino padrão.

Na [revisão dos cadastros financeiros](redesign-interface.md#cadastros-em-pop-ups-nos-módulos-financeiros--02112026), o Select passou a reconhecer automaticamente o contexto de `FormDialog` e montar seu portal no diálogo ativo. `portalContainer` explícito continua disponível para diálogos nativos que não usem o componente compartilhado.

```tsx
<Select
  id="filter-account"
  name="accountId"
  defaultValue=""
  options={[
    { value: "", label: "Todas as contas" },
    { value: "synthetic-account", label: "Conta Sintética" },
  ]}
/>
```

O rótulo deve estar associado ao `id`, por `label`/`htmlFor` ou `aria-label`. Mensagens, moeda, natureza e validações pertencem aos fluxos; o select não traduz valores de domínio nem cria regras financeiras. A internacionalização vem dos rótulos fornecidos. Nenhum select visual nativo permanece nas preferências, demo, contas, lançamentos, organização ou filtros. O Radix pode manter um controle nativo oculto de compatibilidade; ele não apresenta um menu ao usuário nem substitui o campo visível nos testes.

## Migração

- Preferências de idioma/tema e filtros da demo: `LabeledSelect`, `DisplayPreferences`, `DemoFilters` e `RecentTransactions` usam `onValueChange`.
- Contas e lançamentos: `Controller` mantém valores, refs, validação e histórico dos casos de uso. Opções, nomes institucionais e identificação existente foram preservados.
- Organização: seleção do tipo, categoria superior e reset após salvar, com pai desabilitado para tags.
- Filtros GET: visão geral e lançamentos enviam os IDs originais, inclusive seleção vazia. Novos defaults de navegação remontam o campo, preservando o recorte apresentado.
- Testes existentes agora escolhem opções pelo menu visível, usando `tests/e2e/select-helper.ts`; não manipulam o controle nativo oculto.

## Matriz de verificação

Somente dados sintéticos. Ambiente: Node 22.22.3/macOS; Playwright com Chrome local e servidor Next dev isolado. Containers: Linux arm64, desenvolvimento/produção locais. Resultados finais registrados abaixo, distinguindo regressão ampla e reexecução dos fluxos afetados.

| Requisito e comportamento | Cenários automatizados | Comando / ambiente | Resultado | Limites |
| --- | --- | --- | --- | --- |
| RF-23/24/25: campo e menu consistentes | 12 combinações pt-BR/en × claro/escuro × 360/768/1440; menu real, cores, limites de viewport, alvo de toque, seleção com rolagem até XP, cancelamento e foco; axe com menu aberto | `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- tests/e2e/select.spec.ts` | Passou; ver execuções abaixo | Sem dispositivo físico, leitor de tela manual, Safari/Firefox ou certificação WCAG |
| RF-24: teclado e toque | Espaço, setas, Home/End, busca digitada, Enter, Escape, cancelamento por clique fora, Tab, restauração das interações da página e toque em viewport 360 | Mesmo comando | Passou; ver execuções abaixo | Toque emulado no Chrome |
| RF-23: formulário e recuperação | GET com nome longo, IDs originais e valor vazio; erro de conta ausente foca o select visível, associa mensagem e permite corrigir/salvar | Mesmo comando | Passou; ver execuções abaixo | Sem requisito de formulário sem JavaScript; componente fica indisponível antes da hidratação |
| RF-01/02/03/06/24/25: regressão | Cadastro/edição de conta; instituição; transferências; categorias/tags/pai/reset; filtro/origem/evidência; idioma/tema/privacidade; conflitos e submissão repetida | `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`, testes anteriores | Passou; ver execuções abaixo | Adaptadores financeiros exclusivamente sintéticos, sem mudança de autorização/persistência |
| Tipagem, domínio e localização | Tipos, lint, mensagens equivalentes, formatação e regressão unitária existente | `npm run typecheck`, `npm run lint`, `npm run check:messages`, `npm run format:check`, `npm run test` | Passou; ver execuções abaixo | Nenhuma nova regra financeira foi introduzida |
| RF-27: execução local | Configurações, builds dev/prod, API financeira com duas sessões; produção recusa sandbox com flag true; UID sem root | Docker/Compose e `node scripts/check-container.mjs` | Passou; ver execuções abaixo | Sem deploy, provedor financeiro, credenciais ou infraestrutura financeira real |

## Execuções em 01/11/2026

- `npm run test`: **51/51** testes existentes passaram no código final; não foram criados testes unitários que apenas espelham classes ou estrutura do componente.
- `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`: a execução ampla teve **96 aprovados e sete falhas**, em 103 cenários coletados. As falhas afetaram jornadas inglesas de lançamentos: parte usava um rótulo inglês incorreto ao migrar para interação pelo menu; outra parte evidenciou a liberação tardia do estado inerte entre fechar o select e preencher o próximo campo. O rótulo do teste e a liberação síncrona do fundo foram corrigidos. O foco também é restaurado após uma troca de idioma que desabilita temporariamente o campo.
- No código final, `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- tests/e2e/select.spec.ts tests/e2e/ledger.spec.ts`: **35/35** passaram, em uma execução de dois minutos. Incluem todos os 19 cenários financeiros afetados e os **16 cenários do select**, inclusive um novo cenário de foco de erro pelo RHF. Não houve outra execução integral após a correção; as jornadas de contas/demo/entrada/visão geral haviam passado na execução ampla. O cenário de erro do RHF confirma o ID original e o valor R$ 10,20 no resultado do caso de uso.
- Os 12 casos da matriz de menu aberto passaram com axe WCAG 2 A/AA, 2.1 AA e 2.2 AA, sem violações nas regras executadas; limites da tela, temas, seleção, cancelamento, rolagem e ausência de erros de execução capturados também foram verificados. Os controles são botões/comboboxes e as opções são acionadas na lista visível. Capturas pt-BR clara 360 e inglês escura 1440 foram inspecionadas, assim como o menu de instituições aberto no app local.
- Os testes de teclado verificaram Home/End, setas, busca digitada, Enter/Escape, clique fora, Tab, restauração das interações e foco após mudança para inglês. O teste de toque emulado em 360 passou. Os casos de organização verificaram categoria/tag, pai, reset após salvar e edição concorrente.
- `npm run lint`, `npm run typecheck`, `npm run check:messages` e `npm run format:check` passaram no código final. Os catálogos atuais têm **378 chaves** equivalentes/não vazias, incluindo trabalho paralelo preservado; o select reutiliza as traduções existentes. Uma exceção de lint foi documentada junto da navegação completa já existente em cenários sintéticos, preservando seu descarte de estado privado na troca de espaço, sem mudar esse fluxo.
- Docker: configurações dev/prod validadas; targets development e production reconstruídos com a correção final; Next standalone compilou/tipou com sucesso. A área de desenvolvimento em `localhost:3000` recebeu o componente; a correção final foi sincronizada sem reiniciar os espaços em memória. O script de container verificou transferência decimal vinculada, repetição/evidências e duas sessões em desenvolvimento, e recusa de sandbox/API/sessão com flag true em produção. UID **1000** em ambas as imagens; container de produção temporário removido. Sem deploy.

Documentação: **268 links locais e 21 âncoras** conferidos, sem alvos ausentes; `git diff --check` passou. O arquivo gerado `next-env.d.ts` foi restaurado ao caminho dev original após a geração de tipos.

As primeiras iterações encontraram controles do fundo ainda focalizáveis com o menu aberto. O estado inerte e sua restauração foram implementados e verificados; nenhuma regra do axe foi desativada. Há um aviso de hidratação do atributo `open` de um `details` nativo durante a interação rápida com filtros GET no servidor de desenvolvimento. O cenário passou e não houve exceção de página nesse fluxo; não se suprimiram avisos globais. Esse aviso é distinto da validação financeira e da acessibilidade do select.

## Fontes e limites técnicos

Foram consultados os guias Server/Client da versão instalada do Next em `node_modules/next/dist/docs`, a [documentação oficial do Radix Select](https://www.radix-ui.com/primitives/docs/components/select) e os tipos/código da versão instalada, em 01/11/2026. O componente usa o primitive como dependência, sem copiar uma implementação de select de terceiros. A separação entre apresentação, casos de uso e domínio permanece.

Não se implementaram autenticação, RLS, criptografia, persistência ou novos módulos financeiros por esta alteração. O ambiente continua exclusivamente sintético; este ciclo trata da interface do select e da preservação dos fluxos existentes.
