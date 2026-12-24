# Capturas sintéticas da landing

Telas e recortes reais do aplicativo para a página pública (D-68).

## Dataset

`synthetic-data.json` contém apenas dados inventados para a autoria das imagens públicas e declara isso em `classification`. Cobre cerca de seis meses até a data de referência, para que visão geral, faturas, orçamentos, agenda, metas, investimentos e fila de revisão apareçam preenchidos.

- **Identificação:** dois tenants, um por idioma, com e-mails `@synthetic.invalid` e nomes exibidos "Exemplo sintético" e "Synthetic example". Notas e fontes de cotação levam a marca sintética. Os nomes visíveis são plausíveis, sem sufixo, e a landing não diz que os dados são de exemplo.
- **Idiomas:** textos digitados têm versões pt-BR e inglês, e cada idioma é capturado no próprio tenant. Nomes próprios inventados, como "Mercado Alvorada", são iguais nos dois. Valores e moeda da conta também: trocar o idioma não transforma uma conta brasileira em estrangeira.
- **Nada real:** sem pessoas, CPF, telefone ou número de conta. Estabelecimentos, fundos e ativos são inventados, sem ticker. `institutionId` é sempre nulo, para que material público não sugira parceria com bancos (D-38); por isso as telas mostram "Sem instituição / outra" e o ícone neutro.
- **Variedade:** nomes curtos e longos, centavos, valores pequenos e grandes, conta em dólar com taxa informada, campos opcionais presentes e ausentes, parcelas em andamento, faturas pagas e abertas, estorno, transferências próprias, venda de ativo e proventos.
- **Fila de revisão:** contém itens legítimos criados de propósito, como duplicado, transferência a associar, lançamentos sem categoria, linha rejeitada na importação e recorrências sugeridas.

Os valores não representam projeção, rentabilidade ou recomendação financeira. As datas são escritas em torno de `referenceDate` e o utilitário as desloca em meses até o mês corrente, porque a aplicação calcula "este mês" a partir da data real. Datas futuras são descartadas.

## Reprodução isolada

Na raiz do checkout, com as dependências do projeto, Docker e Chrome disponíveis:

```sh
npm run capture:landing
```

O [utilitário de autoria](../../scripts/capture-product.mts) ignora conexões e credenciais existentes e não carrega `.env`. Ele cria PostgreSQL descartável em tmpfs com porta aleatória somente em loopback, aplica as migrations com uma role operacional separada, provisiona as identidades `@synthetic.invalid` em tenants próprios e faz login Better Auth. Toda criação financeira passa pelos endpoints privados autorizados, com a role web restrita e RLS preservado.

O servidor de autoria usa o runtime de desenvolvimento numa cópia temporária com lista de permissão. A IBM Plex Sans é baixada pelo `next/font`, como no build, então a captura precisa de rede.

Chaves e senhas são aleatórias, temporárias e ausentes de dataset, imagens e manifesto. Navegador, servidor, chaves, diretório e container são encerrados ou removidos ao final. Não há seed, rota de demonstração ou endpoint sintético no runtime do produto. O Compose e os volumes de desenvolvimento não são usados.

Para iterar sem tocar em `public/product`, defina `CAPTURE_OUTPUT=<diretório>` e, se quiser, `CAPTURE_SCREENS`, `CAPTURE_LOCALES`, `CAPTURE_THEMES` e `CAPTURE_SIZES` (listas separadas por vírgula). Nesse modo o manifesto não é escrito e cada imagem também é salva em PNG.

## Arquivos

[captures.json](captures.json) registra cada arquivo com tela, idioma, tema, viewport, densidade, pixels, bytes e SHA-256. `public/product/` contém exatamente esses arquivos, e `src/components/landing/captures.json` guarda as medidas que a página reserva. `tests/unit/product-captures.test.ts` confere as três coisas.

O nome é `{tela}-{idioma}-{tema}-{wide|phone}.webp`: `wide` tem a disposição do computador ou do tablet, `phone` a do celular. Cada tela é capturada perto da largura em que a página a mostra, com densidade 2 ou 3 (`viewports`, no utilitário).

| Tela | `wide` | `phone` |
| --- | --- | --- |
| `overview` | Início inteiro, em 1440 px | |
| `home`, `charts` | | Início no topo e a partir do orçamento, como cabe em um celular |
| `transactions`, `savings`, `inbox` | | Lançamentos, Metas e Revisão, como cabem em um celular |
| `projection` | Bloco principal da Projeção | O mesmo |
| `cards` | Bloco principal e os dois cartões | O mesmo |
| `budgets` | Mês anterior, porque no começo do mês os orçamentos ficam quase vazios: o que passou do limite e os primeiros dentro dele | O mesmo, com dois cartões |
| `goals` | As quatro primeiras metas | Só a da viagem |
| `portfolio` | “Evolução da carteira” | O bloco principal e a evolução |
| `review` | Possíveis duplicados e possíveis transferências | |
| `calendar`, `month` | Calendário da agenda, sem a legenda e a nota | O mesmo, no celular |
| `days` | “Próximos 14 dias”, do Início | O mesmo |
| `invoices` | “Faturas”, do Início | |

As imagens usam WebP sem perdas: em interface de alta densidade ele fica menor que a qualidade 90 e preserva todo o texto.

## Guardas da captura

Antes de cada imagem, o utilitário espera o título, a remoção de `[data-page-skeleton]`, idioma, tema, a IBM Plex Sans carregada, os gráficos desenhados e o componente visível. Usa movimento reduzido, verifica que não há rolagem horizontal, não abre diálogos e só aceita dois quadros consecutivos idênticos. Exceção JavaScript, erro de console ou erro apontado pelo Next reprovam o lote. O aviso de desenvolvimento do Next sai da imagem, e o que envolve o componente fica transparente, para os cantos terem a cor da página. O componente e os pixels não são editados.

## Limitações

- As datas seguem o calendário do dia da captura. Refazer as imagens muda valores e meses. O utilitário termina com erro e a lista dos valores de `Landing.screens` que não estão mais na tela; as imagens já foram salvas, falta atualizar os textos alternativos. Os meses citados precisam de conferência manual.
- O segundo cartão vence no dia 28 para que quase sempre haja fatura a pagar. Capturada depois do dia 28, a tela perde a linha “Faturas a pagar”, e as frases de `cards`, `days` e `invoices` precisam mudar. Pelo mesmo motivo, a altura de `days` e de `invoices` depende de quantos itens há, e as duas colunas de “O que vence” podem deixar de terminar juntas.
- Sem instituições, os componentes mostram o ícone neutro em vez da identidade do banco.
