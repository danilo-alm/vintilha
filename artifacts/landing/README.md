# Capturas sintéticas da landing

Recortes de componentes reais do aplicativo para a página pública. Substituem as telas inteiras de 04/11/2026, que mostravam a interface anterior e ficavam ilegíveis quando reduzidas.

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

| Arquivo | Largura da tela | Densidade |
| --- | --- | --- |
| `{tela}-{idioma}-{tema}-wide.webp` | 820 px | 2 |
| `{tela}-{idioma}-{tema}-phone.webp` | 390 px | 3 |

| Tela | Recorte |
| --- | --- |
| `free` | Bloco noite da visão geral: mês, contas e “Livre para gastar” |
| `month` | “Resultado do mês”, na visão geral |
| `invoices` | As duas próximas faturas futuras do primeiro cartão |
| `budgets` | Orçamentos do mês anterior, porque no começo do mês eles ficam quase vazios: o que passou do limite e os primeiros dentro dele, com o título de cada grupo (três cartões na largura maior, dois no celular) |
| `goals` | A meta da viagem, com o aporte mensal sugerido |
| `net-worth` | “Evolução do patrimônio” |

As imagens usam WebP sem perdas: em interface de alta densidade ele fica menor que a qualidade 90 e preserva todo o texto.

## Guardas da captura

Antes de cada imagem, o utilitário espera o título, a remoção de `[data-page-skeleton]`, idioma, tema, a IBM Plex Sans carregada, os gráficos desenhados e o componente visível. Usa movimento reduzido, verifica que não há rolagem horizontal e só aceita dois quadros consecutivos idênticos. Exceção JavaScript, erro de console ou erro apontado pelo Next reprovam o lote. O aviso de desenvolvimento do Next sai da imagem, e o que envolve o componente fica transparente, para os cantos terem a cor da página. O componente e os pixels não são editados.

## Limitações

- As datas seguem o calendário do dia da captura. Refazer as imagens muda valores e meses. O utilitário termina com erro e a lista dos valores de `Landing.screens` que não estão mais na tela; as imagens já foram salvas, falta atualizar os textos alternativos. Os meses citados precisam de conferência manual.
- O segundo cartão vence no dia 28 para que quase sempre haja fatura a pagar em `free`. Capturada depois do dia 28, a tela perde a linha “Faturas a pagar”, e a frase de `Landing.screens.free` precisa mudar.
- Sem instituições, os componentes mostram o ícone neutro em vez da identidade do banco.
