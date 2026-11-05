# Capturas sintéticas da landing — 04/11/2026

Estas imagens substituem as capturas anteriores, em que o usuário apontou baixa definição. A causa era a densidade: os arquivos tinham 1280 × 800, 768 × 1024 e 390 × 844 pixels (densidade 1) e ainda passavam pelo otimizador de imagens, então cada pixel era esticado em telas de alta densidade. As novas imagens são capturadas em densidade nativa 2 ou 3.

## Dataset

`synthetic-data.json` contém apenas dados inventados para a autoria das imagens públicas e declara isso em `classification`. Cobre cerca de seis meses até a data de referência, para que visão geral, faturas, orçamentos, agenda, metas, investimentos e fila de revisão apareçam preenchidos.

- **Identificação:** dois tenants, um por idioma, com e-mails `@synthetic.invalid` e nomes exibidos "Exemplo sintético" e "Synthetic example". Notas e fontes de cotação levam a marca sintética. Os nomes visíveis são plausíveis, sem sufixo: quem identifica a imagem como sintética é a legenda da landing.
- **Idiomas:** textos digitados têm versões pt-BR e inglês, e cada idioma é capturado no próprio tenant. Nomes próprios inventados, como "Mercado Alvorada", são iguais nos dois. Valores e moeda da conta também: trocar o idioma não transforma uma conta brasileira em estrangeira.
- **Nada real:** sem pessoas, CPF, telefone ou número de conta. Estabelecimentos, fundos e ativos são inventados, sem ticker. `institutionId` é sempre nulo, para que material público não sugira parceria com bancos (D-38); por isso as telas mostram "Sem instituição / outra" e o ícone neutro.
- **Variedade:** nomes curtos e longos, centavos, valores pequenos e grandes, conta em dólar com taxa informada, campos opcionais presentes e ausentes, parcelas em andamento, faturas pagas e abertas, estorno, transferências próprias, venda de ativo e proventos.
- **Fila de revisão:** contém itens legítimos criados de propósito, como duplicado, transferência a associar, lançamentos sem categoria, linha rejeitada na importação e recorrências sugeridas.

Os valores não representam projeção, rentabilidade ou recomendação financeira. As datas são escritas em torno de `referenceDate` e o utilitário as desloca em meses até o mês corrente, porque a aplicação calcula "este mês" a partir da data real. Datas futuras são descartadas.

## Reprodução isolada

Na raiz do checkout, com as dependências do projeto, Docker e Chrome disponíveis:

```sh
npm run build
node --import tsx scripts/capture-product.mts
```

O [utilitário de autoria](../../scripts/capture-product.mts) exige um build anterior com a fonte Inter real, ignora conexões e credenciais existentes e não carrega `.env`. Ele cria PostgreSQL descartável em tmpfs com porta aleatória somente em loopback, aplica as migrations com uma role operacional separada, provisiona as identidades `@synthetic.invalid` em tenants próprios e faz login Better Auth. Toda criação financeira passa pelos endpoints privados autorizados, com a role web restrita e RLS preservado.

A aplicação financeira continua bloqueada no bundle de produção. Para capturar os módulos privados sem mudar essa proteção, o servidor de autoria usa o runtime de desenvolvimento/teste numa cópia temporária com lista de permissão. O modo `VINTILHA_E2E_LOCAL_INTER=true` extrai do CSS de produção a face Latin Inter variável, copia os mesmos bytes WOFF2 e troca somente o transporte Google → `next/font/local` no layout copiado. O layout do repositório, os dados e os controles de autenticação/RLS não mudam.

Chaves e senhas são aleatórias, temporárias e ausentes de dataset, imagens e manifesto. Navegador, servidor, chaves, diretório e container são encerrados ou removidos ao final. Não há seed, rota de demonstração ou endpoint sintético no runtime do produto. O Compose e os volumes de desenvolvimento não são usados.

Para iterar sem tocar em `public/product`, defina `CAPTURE_OUTPUT=<diretório>` e, se quiser, `CAPTURE_SCREENS`, `CAPTURE_LOCALES`, `CAPTURE_THEMES` e `CAPTURE_SIZES` (listas separadas por vírgula). Nesse modo o manifesto não é escrito e cada imagem também é salva em PNG.

## Arquivos

[captures.json](captures.json) registra cada arquivo com tela, idioma, tema, viewport, densidade, pixels, bytes e SHA-256. O diretório `public/product/` contém exatamente esses arquivos; `tests/unit/product-captures.test.ts` confere essa igualdade e os mínimos de largura abaixo.

| Arquivo                              | Viewport CSS                    | Densidade | Pixels      |
| ------------------------------------ | ------------------------------- | --------- | ----------- |
| `{tela}-{idioma}-{tema}.webp`        | 1280 × 800                      | 2         | 2560 × 1600 |
| `{tela}-{idioma}-{tema}-1280.webp`   | derivado por redução (lanczos3) | 1         | 1280 × 800  |
| `{tela}-{idioma}-{tema}-tablet.webp` | 768 × 1024                      | 2         | 1536 × 2048 |
| `{tela}-{idioma}-{tema}-mobile.webp` | 390 × 844                       | 3         | 1170 × 2532 |

| Tela               | Rota                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `overview-private` | `/app`, com **Ocultar valores** ligado pelo botão real da barra superior                                          |
| `overview`         | `/app`                                                                                                            |
| `accounts`         | `/app/accounts`                                                                                                   |
| `cards`            | `/app/cards`                                                                                                      |
| `card-detail`      | `/app/cards/[id]` do primeiro cartão                                                                              |
| `transactions`     | `/app/transactions`                                                                                               |
| `budgets`          | `/app/planning/budgets?month=` do mês anterior, porque nos primeiros dias do mês os orçamentos ficam quase vazios |
| `goals`            | `/app/planning/goals`                                                                                             |
| `investments`      | `/app/investments`                                                                                                |
| `review`           | `/app/review`                                                                                                     |

## Codificação

As capturas em densidade nativa usam WebP **sem perdas** (`lossless`, `effort` 6). A derivada `-1280` usa WebP com perdas (qualidade 90, `smartSubsample`, `effort` 6).

Foram comparadas 24 imagens em inglês escuro, medindo o tamanho e olhando texto colorido a 100%. Nas imagens em densidade nativa, sem perdas ficou menor que a qualidade 90 em todos os casos (por exemplo, 105 KB contra 177 KB em Orçamentos no desktop) e preserva todo pixel. Isso ocorre porque interface em alta densidade tem grandes áreas de cor uniforme. Na derivada ocorre o contrário: a redução suaviza as bordas e sem perdas fica maior (102 KB contra 76 KB), então ela continua com perdas.

## Guardas da captura

Antes de cada imagem, o utilitário espera o título, a remoção de `[data-page-skeleton]`, um registro específico da rota, idioma, tema, `document.fonts.ready`, a face Inter carregada e aplicada e os gráficos desenhados. Ele usa movimento reduzido e verifica que não há overflow horizontal global. O screenshot só é aceito quando dois quadros consecutivos são idênticos. Uma destas condições reprova o lote:

- exceção JavaScript ou erro de console;
- sobreposição de desenvolvimento do Next visível;
- em `overview-private`, qualquer texto visível, inclusive em SVG, que pareça valor monetário ou percentual, ou qualquer dígito em gráfico.

Nada é ocultado por CSS nem editado nos pixels.

## Verificação e limitações

Lote final de 04/11/2026: 160 arquivos, 11,6 MB, sem exceção JavaScript, erro de console ou sobreposição do Next. As 12 capturas nativas de `overview-private` passaram pela verificação de texto financeiro; as 4 derivadas vêm delas. Folhas de contato em `test-results/product-contact-{idioma}-{tema}.png`, ignoradas pelo Git, cobrem toda a matriz, exceto as derivadas `-1280`.

- São imagens estáticas de um produto em desenvolvimento, não demonstração interativa nem liberação para dados reais.
- Sem instituições, os cards mostram "Sem instituição / outra" e o ícone neutro, em vez da identidade de banco que o produto oferece.
- Telas com data refletem o calendário da captura. Em `overview` e `overview-private`, o mês corrente tinha 4 dias, com poucas despesas no período e comparação contra os mesmos dias do mês anterior.
- O bloco Insights mostra "Serviço indisponível", que é o estado real sem IA ativa (D-41). O mesmo aviso aparece em Atualizar cotações, na tela de Investimentos.
