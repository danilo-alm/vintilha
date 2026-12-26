# Identidade das instituições brasileiras

Detalha RF-26. Objetivo: reconhecer rapidamente cada instituição de uma conta ou cartão por **logo, cor e nome**. Todas as instituições cadastradas recebem o mesmo tratamento; nenhuma é padrão ou prioritária. A única exceção são as sugestões ao cadastrar conta e cartão (D-67), abaixo.

## Regras de apresentação

D-38: os logos ficam na própria aplicação, em `public/institutions/`, e valem também para contas e cartões criados manualmente. O logo aparece inalterado, sempre com o nome visível e sobre uma base branca fixa, para que marcas escuras continuem visíveis no tema escuro. A cor da instituição é só um acento: faixa no cartão, nunca fundo inteiro ou cor de texto. O layout do cartão é do Vintilha e não imita o cartão físico. A escolha de banco mostra o logo; isso não promete cobertura bancária.

Logos em SVG copiados do repositório comunitário [Tgentil/Bancos-em-SVG](https://github.com/Tgentil/Bancos-em-SVG), somente para as 18 instituições deste catálogo. Os arquivos foram mantidos sem alterações e renomeados para identificadores estáveis da aplicação. A presença no repositório não confirma autoria, autorização de uso, atualidade ou caráter oficial; as condições de redistribuição de cada marca não foram verificadas.

As cores são referências de reconhecimento, não paleta oficial: algumas foram amostradas de favicon. Revalide ativos e condições de uso antes de ampliar a distribuição. A aplicação não carrega marca de servidor externo.

## Catálogo

A tabela não é ranking nem promessa de cobertura pela Polp.

| Instituição | Nomes e variantes | Cor de referência | Arquivo local | Origem no repositório | Site oficial |
| --- | --- | --- | --- | --- | --- |
| Nubank | Nubank, Nu; variantes PF/PJ identificadas separadamente | Roxo; variante Ultravioleta precisa de tratamento próprio | `public/institutions/nubank.svg` | `Nu Pagamentos S.A/nubank-logo-2021.svg` | [Nubank](https://nubank.com.br/), [orientação de marca](https://www.blog.nubank.com.br/brand-refresh-como-renovamos-a-identidade-visual-do-nubank/) |
| Itaú | Itaú, Itaú Unibanco; segmentos por produto | Laranja, com elementos azuis conforme ativo | `public/institutions/itau.svg` | `Itaú Unibanco S.A/itau.svg` | [Itaú](https://www.itau.com.br/) |
| Bradesco | Bradesco; segmentos identificados pelo produto | Vermelho | `public/institutions/bradesco.svg` | `Bradesco S.A/bradesco com nome.svg` | [Bradesco](https://banco.bradesco/) |
| Banco do Brasil | Banco do Brasil, BB | Amarelo e azul | `public/institutions/bb.svg` | `Banco do Brasil S.A/banco-do-brasil-sem-fundo.svg` | [Banco do Brasil](https://www.bb.com.br/) |
| Caixa Econômica Federal | Caixa, Caixa Econômica Federal | Azul e laranja | `public/institutions/caixa.svg` | `Caixa Econômica Federal/caixa-economica-federal-1.svg` | [Caixa](https://www.caixa.gov.br/) |
| Santander | Santander Brasil | Vermelho | `public/institutions/santander.svg` | `Banco Santander Brasil S.A/banco-santander-logo.svg` | [Santander](https://www.santander.com.br/) |
| Inter | Inter, Banco Inter | Laranja | `public/institutions/inter.svg` | `Banco Inter S.A/inter.svg` | [Inter](https://inter.co/) |
| C6 Bank | C6, C6 Bank | Preto e neutros; produto pode variar | `public/institutions/c6.svg` | `Banco C6 S.A/c6 bank- nome- preto .svg` | [C6 Bank](https://www.c6bank.com.br/) |
| BTG Pactual | BTG, BTG Pactual; banking/investimentos separados | Azul | `public/institutions/btg.svg` | `Banco BTG Pacutal/btg-pactual-nome .svg` | [BTG Pactual](https://banking.btgpactual.com/) |
| XP | XP, XP Investimentos | Preto e branco | `public/institutions/xp.svg` | `XP Investimentos/xp-investimentos-logo-nome.svg` | [XP](https://www.xpi.com.br/) |
| Mercado Pago | Mercado Pago | Azul-claro | `public/institutions/mercado-pago.svg` | `Mercado Pago/mercado-pago-nome.svg` | [Mercado Pago](https://www.mercadopago.com.br/) |
| PicPay | PicPay | Verde | `public/institutions/picpay.svg` | `PicPay/Logo-PicPay -nome .svg` | [PicPay](https://picpay.com/) |
| PagBank | PagBank; nomes legados exigem conferência | Verde | `public/institutions/pagbank.svg` | `PagSeguro Internet S.A/logo-pagbank.svg` | [PagBank](https://pagbank.com.br/) |
| Neon | Neon | Azul/turquesa | `public/institutions/neon.svg` | `Neon/header-logo-neon.svg` | [Neon](https://neon.com.br/) |
| Sicredi | Sicredi; cooperativa identificável quando disponível | Verde | `public/institutions/sicredi.svg` | `Sicredi/logo-sicred-preto.svg` | [Sicredi](https://www.sicredi.com.br/) |
| Sicoob | Sicoob; cooperativa identificável quando disponível | Verde/turquesa | `public/institutions/sicoob.svg` | `Sicoob/sicoob-vector-logo.svg` | [Sicoob](https://www.sicoob.com.br/) |
| Safra | Safra, Banco Safra | Azul-escuro | `public/institutions/safra.svg` | `Banco Safra S.A/logo-safra-nome.svg` | [Safra](https://www.safra.com.br/) |
| Banco do Nordeste | Banco do Nordeste, BNB | Vermelho/bordô | `public/institutions/bnb.svg` | `Banco do Nordeste do Brasil S.A/Logo_BNB_nome.svg` | [Banco do Nordeste](https://www.bnb.gov.br/) |

Também deve ser possível usar qualquer outra instituição e contas sem instituição. O catálogo será ampliado conforme uso real e cobertura do provedor.

## Metadados e fontes

A cobertura de conexão e os campos de identidade retornados pela Polp/Celcoin ainda precisam ser validados por instituição e produto. O catálogo visual local não indica que uma instituição possa ser conectada.

Cada entrada do catálogo deve permitir registrar:

- Identidade estável, nome de apresentação e aliases de busca.
- País, tipo de instituição e relação com variantes ou segmentos.
- Referências externas que permitam associar instituição/conector sem usar o nome como único identificador.
- Logo principal, variante adequada para tema escuro e alternativa monocromática quando fornecida.
- Cor de reconhecimento e cores de superfície/texto que atendam ao contraste.
- Fonte dos ativos/metadados, data de verificação e estado de validação.
- Indicação separada de instituição reconhecida visualmente e conexão disponível no contexto atual.

Não confundir instituição emissora com bandeira de cartão. Mastercard e Visa, quando exibidas, são identificação adicional ao banco e não o substituem.

## Selecionar instituição ao criar conta ou cartão

1. Tocar em uma sugestão ou buscar pelo nome, com logo e nome legível em cada resultado. Ver [sugestões do cadastro](#sugestões-do-cadastro-d-67).
2. Selecionar instituição e produto/tipo, mantendo opção de cadastro manual.
3. Aplicar identidade visual da instituição automaticamente. Em cartões, mostrar logo e nome do emissor e usar a cor como acento no layout do Vintilha (D-38).
4. Permitir apelido, favorito, ícone/cor personalizados e distinção entre vários produtos; a personalização não altera a identidade institucional registrada.
5. Conservar a identidade da instituição mesmo quando o usuário personaliza o produto; permitir restaurar o padrão.

Exemplos: cartão do Banco do Brasil usa o logo e o acento amarelo e azul do BB; cartão Nubank usa o logo e o acento roxo do Nubank. Ambos têm a mesma qualidade visual e não imitam o cartão físico. Não usar a paleta de uma instituição como tema padrão de cartões emitidos por outra. A bandeira do cartão é uma camada adicional à identidade do banco emissor.

Uma conta importada deve receber associação automática quando houver identidade confiável; casos ambíguos pedem revisão. Não associar um banco apenas porque o texto de um favorecido contém seu nome.

### Sugestões do cadastro (D-67)

A primeira etapa começa por uma lista curta, com a busca sempre à vista, sem foco automático:

- **Cartão:** os bancos em que a pessoa tem conta ativa, sem repetir e em ordem alfabética. Sem nenhuma conta com banco, valem as sugestões da conta.
- **Conta:** os bancos com mais clientes, na ordem do ranking.
- **A lista rola** e segue com os outros bancos em ordem alfabética; a última opção, “Dinheiro na mão ou outra” ou “Outro banco”, fica sempre à vista (D-80).
- **Busca:** ignora acento e maiúsculas e acha pelo nome completo, pelo curto e por `aliases` do catálogo (BB, CEF). Enter escolhe quando sobra um só. Sem resultado, oferece seguir com outro banco. `legalNames` guarda a razão social que difere do nome comercial e serve só para reconhecer o banco em textos importados.

A lista dos mais usados é um dado em `src/modules/institutions/suggestions.ts`, sem consulta em tempo de execução. Vale só para essas sugestões; logo, cor e tamanho são iguais para todos.

Fonte: Banco Central do Brasil, [ranking de reclamações de bancos e financeiras](https://www3.bcb.gov.br/rdrweb/rest/ext/ranking/arquivo?ano=2026&periodicidade=TRIMESTRAL&periodo=3&tipo=Bancos+e+financeiras), 3º trimestre de 2026, coluna “Quantidade total de clientes – CCS e SCR”, consultada em 23/12/2026.

| Posição | Instituição | Clientes (milhões) | Sugerida |
| --- | --- | --- | --- |
| 1 | Caixa | 160,9 | sim |
| 2 | Nubank | 119,6 | sim |
| 3 | Bradesco | 110,7 | sim |
| 4 | Itaú | 98,4 | sim |
| 5 | Banco do Brasil | 85,1 | sim |
| 6 | Mercado Pago | 77,5 | sim |
| 7 | Santander | 72,9 | não |
| 8 | PicPay | 72,2 | não |
| 9 | Inter | 45,9 | não |

## Onde aplicar logo e cor

| Contexto | Aplicação esperada |
| --- | --- |
| Seleção de instituição | Logo, nome e tipo; indicação de cobertura separada. |
| Listas de contas e cartões | Logo, apelido, tipo e acento da instituição. |
| Dashboard e favoritos | Resumo identificável da conta, com saldo e atualização. |
| Cabeçalho de conta/cartão | Identidade mais evidente e detalhes do produto. |
| Transações | Identificação compacta da conta/cartão de origem. |
| Transferências | Origem e destino com identidades distintas. |
| Faturas e agenda | Identificar cartão e instituição associados ao compromisso. |
| Filtros | Logo e nome, sem depender apenas da miniatura. |
| Conexões e revisão | Instituição real afetada pelo estado ou problema. |
| Relatórios | Legendagem e detalhamento por instituição/conta com texto. |

Em gráficos com categorias, a cor representa a categoria; em gráficos por conta/instituição, pode representar a origem. A legenda deve deixar a dimensão explícita e distinguir bancos com cores semelhantes.

## Aplicação consistente por instituição

- Criar ou importar conta/cartão deve resultar na mesma identidade institucional, qualquer que seja o emissor.
- Nome, logo e cores da instituição aparecem nos contextos relevantes; cartões usam o acento do emissor no layout do Vintilha (D-38).
- Banco do Brasil, Nubank e qualquer outra instituição suportada têm a mesma prioridade visual e funcional. Conta e cartão são produtos distintos: a estética não pode fazer o saldo da conta parecer limite do cartão, nem misturar seus históricos.
- Favoritos e ordenação são preferências pessoais, sem regra global para privilegiar uma instituição.
- Variantes de produto com identidade própria podem ter tratamento específico quando confirmadas pelo catálogo/provedor ou pelo usuário; não inferir uma variante somente a partir de uma compra ou apelido.

As referências de marca na tabela servem para identificar cada instituição, não estabelecem prioridade entre elas. Validar os ativos e variantes vigentes quando forem incorporados.

## Alternativas e qualidade visual

- Quando não houver logo, usar monograma ou ícone de instituição acompanhado do nome. Quando faltar cor validada, usar superfície neutra e texto legível.
- Logo indisponível ou sem rede não deve quebrar layout nem impedir uso da conta.
- Não recolorir, distorcer ou recriar logos com IA; usar ativos identificados e registrar sua procedência.
- Aplicar marca como identificação, sem sugerir parceria ou produto oficial do banco.
- Usar versões adequadas para fundos claros/escuros, manter proporção e respeitar contraste. Cor de marca não é autorização para texto ilegível.
- Ativos públicos de marca validados podem ser distribuídos com a aplicação, com fonte/versionamento; eventuais arquivos privados ficam no object storage. Detalhar atualização/cache sem criar dependência obrigatória de carregamento externo a cada tela.
- Testar Banco do Brasil, Nubank e instituições com paletas semelhantes ou diferentes, além de contas genéricas, para garantir distinção além da cor.

## Aceite de RF-26

Selecionar qualquer instituição aplica seu nome, logo e cores nos contextos previstos; cartões recebem o acento do emissor sem imitar o produto físico; conta e cartão continuam distinguíveis; nenhuma instituição é priorizada; preferência personalizada não se perde ao sincronizar; ausência de imagem mantém identificação; instituições da mesma cor são diferenciáveis por texto e símbolo; idioma inglês preserva nomes próprios e identificação.
