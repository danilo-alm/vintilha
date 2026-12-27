# Módulos complementares

O que está implementado além de [saldos, lançamentos, cartões, planejamento e investimentos](modulos-persistentes.md), as escolhas provisórias e o que falta. O requisito completo está em [requisitos funcionais](requisitos-funcionais.md). Dados reais, só na instalação do dono (D-69); abrir a outras pessoas depende do [aceite](entrega-e-aceite.md).

## Estado atual

| Área | Requisito | Rotas | Estado |
| --- | --- | --- | --- |
| Contas e análise de taxas | RF-01 | `/app/accounts`, `/app/accounts/rates` | Ordenação, identificador mascarado, comparação entre saldo informado/calculado e análise de várias contas |
| Organização e lançamentos | RF-02/03 | `/app/transactions`, `/app/organization` | Edição em lote com prévia, desfazer, anexos, regras, categorias/tags, ajustes, reembolsos e associação de transferências |
| Favorecidos | RF-02 | `/app/transactions/payees`, `/app/transactions/payees/view` | [Sugestão de nomes](#favorecidos) nos formulários e visão por favorecido, juntando contas e cartões |
| Conciliação | RF-04 | `/app/reconciliation`, `/app/review` | Conferência por conta/período, ajustes com prévia e justificativa, registros protegidos e fila de revisão, inclusive criar ou descartar recorrências sugeridas |
| Cartões | RF-05 | `/app/cards` | Compras, estornos, faturas, parcelamento, rotativo e revisão de fechamento sem reescrever faturas confirmadas |
| Visão geral | RF-06 | `/app` | Resumo de períodos, faturas, agenda, orçamento, metas, patrimônio e itens para revisar |
| Planejamento | RF-07/08 | `/app/planning/*` | Envelopes, calendário, recorrências, mudanças de preço/frequência e sugestões de assinaturas (decididas em `/app/review`) |
| Investimentos e dívidas | RF-11 | `/app/investments/*` | Operações, custos, eventos, posições, evolução e alocação; ver [regras de investimentos](investimentos.md) |
| Importação e exportação | RF-12 | `/app/imports` | CSV/OFX, prévia, mapeamento com [leitura e memória das colunas](#leitura-do-csv), repetição idempotente, correção de rejeições e [exportação integral](exportacao-integral.md) |
| Acertos | RF-13 | `/app/sharing` | Divisões, obrigações entre pessoas, pagamentos parciais, sem inflar receitas/despesas |
| Multimoeda | RF-14 | Contas e câmbio | Valores originais, conversão com taxa/fonte/data e variação cambial explícita |
| Notificações | RF-15 | `/app/notifications` | Central, preferências, agrupamento, revisão de hipóteses e contador atualizado pelo servidor |
| Relatórios | RF-21 | `/app/reports` | Relatórios interativos/exportáveis com o período anterior equivalente, fechamento periódico, agendamento e PDF. Na tela, o resumo mostra três totais, com os outros a um toque, e leva a Limites e Cartões no último mês do período; a versão salva, o PDF e o CSV trazem tudo |
| Cadastro e acesso | RF-28 | `/register`, `/login` | Cadastro aberto que cria só participante (D-59), [limites de tentativa](limites-de-requisicao.md) e verificação em duas etapas opcional |
| Conta | RF-25/28 | `/app/settings` | Dados de acesso, senha, verificação em duas etapas e [tokens de API](api-publica.md) |
| API e MCP | RF-30 | `/api/v1/*`, `/api/mcp` | Leitura autorizada, tokens com escopo e revogação |
| Conectores | RF-16, 17 | `/app/connections` | Pluggy ou Polp, [escolhido no servidor](open-finance.md#escolha-do-provedor), com prévia/confirmação e sync; falta exercitar com conta real. Serviço desligado some do menu ([interface](interface-i18n.md#acessibilidade-e-estados)) |

## Persistência e proteção

Anexos são cifrados por inteiro com a DEK do tenant antes do object storage, com AAD vinculado ao arquivo. O tipo declarado deve corresponder à assinatura real.

Acertos usam tabelas próprias para divisões e obrigações. A exportação integral inclui cada tipo sem exportar chaves ou credenciais. Pagamentos e lançamentos ligados são aplicados na mesma transação, com idempotência e revalidação de tenant/capacidades. Valores originais e pagamentos ficam cifrados; direções, datas, descrições e vínculos permanecem legíveis segundo D-36.

## Acertos

- **Dividir ao lançar:** em um gasto em reais, “Dividir” oferece “Entre categorias” ou “Com alguém”. Com alguém, salvar leva a `/app/sharing?split=<id>`, que abre a divisão preenchida e pergunta só com quem. Compra no cartão é copiada, sem vínculo com o lançamento.
- **Dividir uma despesa:** partes iguais, proporcionais ou por valor; mantém quem pagou, vínculo opcional ao lançamento e os significados de Desembolso/Minha parte.
- **Registrar uma obrigação:** devedor, recebedor, valor em BRL, data e descrição. A pessoa escolhe Vou receber ou Vou pagar e informa a outra parte; o cadastro não cria despesa nem lançamento artificial.
- **Liquidar:** pagamentos parciais usam uma conta BRL e um lançamento de reembolso. Não contam como receita/despesa. Saldo exato e limite são verificados sob lock transacional; excesso, duplicação e referências de outro tenant são recusados.
- O detalhe mostra pagamentos ligados e saldo restante; registros pagos não podem ser removidos. Não há edição ou estorno de pagamento neste fluxo.

## Favorecidos

Não há tabela (D-64): tudo sai do texto dos lançamentos e do estabelecimento das compras, em `src/modules/transactions/read-models/payees.ts`.

- **Quem é o mesmo:** nomes iguais sem contar acento, maiúscula e espaço. Vale a grafia mais recente que a pessoa escreveu. Registro sem favorecido entra quando a descrição é igual ao nome de um favorecido existente. Compra no cartão importada sem estabelecimento usa como nome a descrição enviada pelo banco (escolha provisória). A digitada sem estabelecimento não entra na lista, mas o detalhe dela ainda encontra as outras de mesma descrição.
- **Sugestão:** usa o que a aba já carregou e não faz leitura própria. Nomes escritos ou corrigidos pela pessoa, ou por regra dela, vêm antes dos que só o banco enviou; depois contam o uso e a data. Ao descrever um lançamento, vêm por último as descrições que a pessoa já escreveu sem favorecido; o texto vindo do banco em um lançamento de conta não é sugerido.
- **Categoria:** o nome escolhido, ou digitado inteiro, traz a última categoria usada com ele, do mesmo tipo, enquanto a pessoa não escolher outra. Em conta, uma regra dela vem antes. A categoria aparece antes de salvar, e o leitor de tela diz de onde ela veio.
- **Totais:** gasto, recebido e reembolso ficam separados. Compra no cartão conta uma vez, na data da compra, sem o que foi estornado. Pagamento de fatura, transferência própria e ajuste ficam fora. Pendente, parcela avulsa e moeda sem taxa aparecem na lista, fora dos totais, com aviso.
- **Histórico no registro:** o detalhe do lançamento e o da compra no cartão mostram o total, os meses e as últimas vezes com o mesmo nome (`PayeeCard`), com link para a página do favorecido. Sem outra vez, o bloco não aparece.
- **Limite:** renomear um favorecido exige editar os lançamentos, em lote ou por regra. Nomes diferentes do mesmo lugar não se juntam sozinhos.

## Escolhas provisórias ainda abertas

Estas escolhas de implementação aguardam confirmação do usuário e permanecem isoladas para permitir revisão:

- Apagar na interface deixa uma lápide definitiva; não há lixeira nem restauração.
- Novo lançamento em período conciliado é aceito e reaparece na fila de revisão; o registro já conciliado é protegido.
- Editar um item conciliado com confirmação remove sua conciliação.
- Ajuste afeta caixa, mas não receita, despesa ou resultado.
- Regras preenchem apenas campos vazios e seguem prioridade numérica; edição manual impede reaplicação automática.
- Hipótese de transferência considera mesmo valor, contas distintas e até três dias. Suspeita de duplicata considera mesma conta/valor, até dois dias, e descrição ou favorecido iguais. Nada é associado ou apagado automaticamente.
- Cobrança suspeita exige valor acima de três vezes a mediana do estabelecimento e ao menos quatro compras anteriores.
- Sugestão de recorrência exige três lançamentos efetivados, intervalo de 26 a 35 dias e variação de valor de até 10%.
- Câmbio usa BRL, taxa informada manualmente e a última taxa até a data do movimento; sem taxa, o movimento fica fora dos totais consolidados. Moeda da conta não muda após criação.
- Crédito de fatura importada vira estorno sem compra associada; os sinais importados são normalizados para a representação do Vintilha. **Registrar estorno**, no detalhe da compra, oferece esses créditos para ligar (mesmo cartão, data igual ou posterior e valor dentro do que resta) antes do formulário, que já vem com o valor restante. Partindo do estorno, a compra é buscada por nome, data ou valor; com mais de uma possível, nenhuma vem escolhida.
- Importação reconhece FITID ou combinação revisável de data, valor, descrição e posição entre iguais. Possíveis duplicados de lançamentos manuais exigem decisão do usuário.
- Venda usa custo médio; declaração de posição posterior prevalece sobre operações anteriores a ela.
- Alterar fechamento/vencimento vale da fatura atual em diante, salvo revisão explícita na prévia.
- O limite atual é de 20.000 lançamentos por tenant. Leituras carregam todos os registros; volumes maiores exigem avaliação.

## O que falta

- Open Finance real: cobertura, jornada regulatória, termos, custos e limites da Polp ([gates](open-finance.md#cobertura-conservadora-e-pendências-de-produção)).
- Cobrança da assinatura: preço, planos e meio de pagamento em aberto (D-58).
- Confirmação de e-mail, recuperação de senha, termos de uso e política de privacidade, antes de publicar (D-59).
- Operação de produção: ensaio completo de restauração e política de retenção; o [backup diário](operacao.md#backup-e-recuperação) existe ([aceite](entrega-e-aceite.md)).
- Avisos em tempo real por SSE ([fase 5](sincronizacao-por-entidades.md#eventos-em-tempo-real)).
- QR para configurar a verificação em duas etapas; hoje a chave é copiada.
- Procedência das bandeiras de cartão; até lá, texto sem logotipo.

## Leitura do CSV

- **Tabela:** `suggestConfig` (`read-models/csv-mapping.ts`) procura a linha de títulos nas primeiras 51 linhas não vazias. `skipRows` guarda quantas ficam acima dela, e `csvTable` (`domain/parsers.ts`) é a única função que separa títulos e dados, na tela, na API e em investimentos. A numeração das linhas conta as que ficaram de fora e ignora as vazias. Uma linha quebrada logo acima dos dados continua na tabela e aparece como rejeitada.
- **Memória:** o lote guarda as escolhas e o layout do arquivo em `options` (`savedCsvOptions`, em `domain/csv-layout.ts`), sem tabela própria. `rememberedLayouts` devolve até 5 layouts por destino, do mais novo ao mais antigo, só de arquivos que tiveram alguma linha reconhecida.
- **Quando vale:** mesmo destino e mesmos nomes de coluna, em qualquer linha do topo. Sem títulos, vale o mesmo número de colunas. Se as escolhas não lerem nenhuma linha, a tela volta a adivinhar.
- **Cifra:** `options` fica legível no banco. Por isso os nomes das colunas são gravados sem dígitos: uma linha de dados escolhida por engano como título não deixa valor em claro.
- **Limite:** a memória não passa de uma conta para outra, mesmo no mesmo banco.
