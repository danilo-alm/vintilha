# Aplicativo para celular

O aplicativo mora em `mobile/`, feito com React Native e Expo (D-55). Fala com a mesma API da web e usa o mesmo código de domínio, visão, tokens, ícones e textos. O que muda é a tela: barra, abas, folhas, menus, calendário e controles são os do sistema.

## Como o código é compartilhado

| No app | É |
| --- | --- |
| `@/…` | `src/…` da raiz, sem cópia |
| `~/…` | `mobile/src/…` |
| `next-intl` | `use-intl`, a mesma API |
| `src/components/icons/create-icon.tsx` | trocado por `mobile/src/ui/create-icon.tsx`, que desenha os mesmos ícones em nativo |

Pode vir da raiz tudo que não desenha HTML: `src/modules/*/{domain,contracts,commands,read-models}`, `src/lib/entity-selectors.ts` (os mesmos hooks da web), `src/lib/use-day-month.ts`, `src/lib/format-money.ts`, `src/lib/money-input.ts`, `src/design/tokens.ts` e `src/messages`. Se uma regra que o app precisa estiver dentro de um componente da web, tire-a de lá para um arquivo comum e use nos dois lados. Componente não calcula valor financeiro.

`mobile/` tem dependências e `pnpm-lock.yaml` próprios. O Metro resolve os pacotes importados de `src/` pelos de `mobile/node_modules`, para haver um React só.

## Pastas

- `mobile/app`: uma rota por arquivo, com o mesmo caminho da web sem `/app`. `appPath` (`~/navigation`) converte o endereço que os modelos de leitura devolvem.
- `mobile/app/(app)`: tudo que exige sessão. `login` e `register` ficam fora dele.
- `mobile/app/(app)/(tabs)`: Início, Lançamentos, Cartões, Planejamento e Mais, na barra de abas nativa. Os detalhes ficam por cima das abas.
- `mobile/app/(app)/sheet`: formulários. Todo arquivo desta pasta abre como folha, sem registro à parte; `appPath` leva `/new` e `/edit` da web para cá. Uma folha que termina em outra página chama `router.dismiss()` antes de `router.push`; sem isso, a página abre dentro da folha.
- `mobile/app/+not-found.tsx`: endereço que o app não tem.
- `mobile/src/ui`: texto, dinheiro, cartões, gráficos e ícones. `mobile/src/forms`: folha e campos. `mobile/src/session` e `mobile/src/data`: sessão, leitura, escrita e cópia local.

## Sessão e dados

- O login é o da web. O cookie de sessão fica no Keychain ou Keystore (`expo-secure-store`), só neste aparelho, e vai em cada requisição com a origem do servidor. Conta de administrador entra só pelo site.
- As entidades lidas ficam numa cópia local em SQLite cifrado (SQLCipher). A chave é aleatória, fica no Keychain ou Keystore e é apagada com o banco ao sair da conta. Um arquivo ilegível é descartado e lido de novo do servidor.
- A cópia permite abrir e consultar sem rede. **Escrever exige rede**: a fila de escritas sem rede da D-55 não existe.

## Regras de tela

- Componente do sistema primeiro: voltar, abas, folha com X à esquerda e confirmação à direita, menu de contexto, calendário, seletor segmentado, chave, puxar para atualizar e retorno tátil.
- O nome da área (`AreaTitle`) fica na mesma linha das ações, sem o título grande do sistema, que empurra a página para baixo. No topo ficam só o olho, a lupa onde há busca e as reticências no detalhe de um item, com editar, arquivar e apagar (`HeaderActions`). As ações raras de uma área são linhas no fim da página. Uma página sem valores não mostra o olho. Ao rolar, `scrollEdgeEffects: { top: "hard" }` cobre o que passa sob o nome; sem ele, o conteúdo se mistura com o título. A tela de entrada desliga esse efeito, porque o bloco azul-noite vai até o topo.
- Entrada, cadastro e código de verificação seguem a trilha (D-95): topo azul-noite, fundo violeta nos dois temas e uma linha que passa pelos campos até o botão (`Stops`, em `src/session/access-trail.tsx`). Cheia é o que já foi preenchido, o ponto branco é o que falta agora e pontilhado é o que vem depois (`stopStates`). O botão nunca fica apagado: com algo vazio, leva até lá. O teclado move a tela só o necessário para não cobrir o botão. As cores vêm de `entranceColors`, em `src/design/tokens.ts`.
- Adicionar é o botão violeta no canto inferior direito, acima das abas (`FloatingAdd`), escrito depois da lista para ficar por cima dela.
- Lançamentos e Favorecidos são duas visões da mesma aba, em um seletor segmentado (`?view=payees`).
- A aba Planejamento tem as quatro áreas da web em um seletor segmentado (`?area=`): Agenda, Limites, Metas e Projeção. A mesma tela abre em página própria quando se chega por um link (`PlanningArea`, `PlanningTitle`). Um segundo seletor dentro da área usa `Chips`.
- O que é detalhe fica recolhido em uma linha que já traz a soma (`Fold` nos cartões, `FoldRow` nos formulários): meses distantes da Agenda, “Todo mês”, frequência e silêncio dos avisos. O que precisa de correção nunca fica escondido.
- O que parece se repetir se resolve na Revisão. Recorrência só existe em reais: sugestão de conta em outra moeda só pode ser descartada (`holdsSeries`).
- Na página do ativo, tipos de registro ainda vazios dividem um cartão.
- A busca da barra é `useBarSearch`: a lupa abre o campo do sistema.
- Atalho de filtro sem nada a mostrar não aparece.
- Ícones das barras são imagens, geradas de nossos desenhos e do lucide por `pnpm native-icons`. Os símbolos do sistema saem maiores e não aceitam tamanho.
- Ícone é decoração para o leitor de tela (`Sign` fica escondido dele): o texto da linha ou o rótulo do botão diz tudo.
- Campo de valor: digitar 1 é um real. Fora do campo aparece 1,00; ao voltar, o campo mostra 1 de novo, para o próximo dígito continuar o número (`src/forms/money-text.ts`).
- `Screen` já rola, respeita as áreas seguras e atualiza ao puxar. Um bloco azul-noite (`Anchor`) por página; o resto em `Panel` e `Row`.
- Valor sempre por `Money` ou `useMoney`, que respeitam o modo privado. Texto sempre por `Text`, com a fonte do produto.
- Cores só por `useColors`, espaço e raio só pelos tokens.
- Ação que apaga pede confirmação do sistema (`Alert.alert` com `style: "destructive"`).

## Comprovantes

"Adicionar comprovante", no detalhe do lançamento, abre a câmera, as fotos ou os arquivos do sistema. A rota, os tipos, o limite de 5 MB e as mensagens de erro são os da web (`sendAttachment` e `attachmentRefusal`, em `src/modules/transactions/presentation/attachments.ts`); o servidor cifra o arquivo antes de guardá-lo.

- Foto vira um JPEG novo de até 12 megapixels, reduzido de novo se passar do limite. Assim HEIC é aceito, e o local e o aparelho gravados na foto original não vão junto. Arquivo escolhido em "Escolher arquivo" segue como está, com os dados que tiver.
- Só a câmera pede permissão. Negada, a tela explica e leva aos Ajustes. O seletor de fotos do sistema entrega só a foto escolhida, sem dar acesso à galeria.
- As cópias que os seletores e a folha de compartilhar deixam em claro são apagadas ao terminar, ao abrir o app e ao sair da conta (`eraseReceiptFiles`). No Android, o arquivo escolhido é o original da pessoa e nunca é apagado.
- Enviar exige rede. Apagar um comprovante ainda é feito no site; no Android, abrir também.
- O corpo da requisição é montado em `multipartFile`: o `FormData` do Expo grava "nota fiscal.pdf" como "nota%20fiscal.pdf".

## O que fica no site

Importar e exportar, conciliação, relatórios, as regras de categorização, a verificação em duas etapas e as chaves de API abrem no navegador, com a seta que indica saída do app.

## Diferenças do motor

O Hermes não tem tudo que o código comum usa. `mobile/src/polyfills.ts` completa o que falta e é importado antes de tudo.

## Rodar

Com a web local em `http://localhost:3000`:

```sh
cd mobile
pnpm install
pnpm expo prebuild --platform ios  # gera ios/, que não é versionado
pnpm ios                           # compila e abre no simulador
pnpm start                         # só o Metro, depois de compilado uma vez
pnpm check                         # tipos, lint, formatação e testes
```

`EXPO_PUBLIC_API_URL` muda o servidor. Módulo nativo novo pede `prebuild` e nova compilação; mudança em TypeScript, não.
