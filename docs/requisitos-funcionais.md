# Requisitos funcionais

Este documento detalha o catálogo RF-01 a RF-30 do [contrato do produto](contrato-produto.md). RF-18, RF-19, RF-20 e RF-22 saíram do escopo (D-73). RF-26 em [identidade das instituições](identidade-instituicoes.md) e RF-27 e RF-29 em [operação](operacao.md). Os demais requisitos continuam no escopo, mesmo quando a entrega é parcial. O estado e as limitações atuais estão em [módulos persistentes](modulos-persistentes.md), [módulos complementares](modulos-pendencias.md) e [conectores](conectores-externos.md). Produção privada segue bloqueada pelos [critérios de aceite](entrega-e-aceite.md).

## Apresentação pública — RF-23, RF-24 e RF-25

A [landing](landing-publica.md) em `/` apresenta o Vintilha como serviço por assinatura, sem preço nem oferta enquanto não forem definidos. Mostra telas reais do aplicativo com dados inventados (D-68), com temas e idiomas equivalentes, e não lê dados privados do visitante. O servidor escolhe a chamada: Criar conta (`/register`), Entrar (`/login`) quando o cadastro está fechado, ou Abrir meu espaço para quem tem sessão, preservando destinos administrativos (D-39) e a troca obrigatória de senha. Recursos futuros não são anunciados como disponíveis.

## RF-01 — Contas e consolidação

- Criar, editar, favoritar, ordenar e arquivar contas correntes, poupanças, carteiras digitais, dinheiro, investimentos e passivos.
- Manter instituição, apelido, tipo, moeda, titular/espaço, saldo inicial com data e inclusão nas visões de orçamento e patrimônio.
- Na interface, a referência de saldo (D-28) chama-se “saldo inicial”. O formulário de lançamento avisa quando a data é anterior a ele, porque o movimento entra no histórico sem mudar o saldo. O detalhe da conta calcula qual seria o saldo inicial antes desses movimentos e oferece “Contar no saldo”, que abre o formulário preenchido; nada muda sem salvar.
- Diferenciar contas da mesma instituição por apelido, tipo e identificador mascarado, quando disponível. Não exigir número completo de conta.
- Mostrar saldo informado pela origem com data e saldo calculado pelo Vintilha; explicar divergências sem substituí-los silenciosamente.
- Permitir incluir/excluir contas de uma análise e apresentar visão individual ou consolidada.
- Arquivar preserva histórico e referências. Remover vínculo externo, arquivar e apagar dados são operações distintas.
- Conta manual pode ser associada a conta importada com prévia revisão do histórico; não criar automaticamente uma segunda conta para o mesmo produto.
- Decisão D-28: o saldo inicial é imediatamente anterior aos movimentos de sua data. Importar histórico mais antigo exige revisão dessa referência; saldo inicial e movimentos já incluídos nele não podem ser somados novamente.

## RF-02 — Lançamentos e organização

- Registrar receitas, despesas, transferências, ajustes e reembolsos, preservando sua natureza.
- Guardar valor, moeda, descrição original, nome legível do favorecido, datas relevantes, conta/cartão, categoria, tags, notas, status e origem.
- Categorias e subcategorias editáveis, com possibilidade de reorganizar sem apagar o histórico. Filtrar por uma categoria inclui as subcategorias; os resumos somam no grupo e, dentro de um grupo, mostram cada subcategoria. Tags atendem recortes como viagem, casa e trabalho.
- Cada categoria, subcategoria e tag tem um ícone do catálogo local (família própria e Tabler Icons), selecionável na organização; o identificador é validado e a interface preserva o nome textual junto ao símbolo.
- Organização apresenta categorias e tags em abas com busca por nome e cadastro sob demanda, adaptado a celular e desktop. Tags pedem nome e ícone; categorias também oferecem categoria superior opcional. O catálogo de ícones, em grupos e com busca em português e inglês, abre ao acionar o ícone padrão e preenche o nome somente quando vazio. Ver [design da interface](redesign-interface.md).
- Dividir um lançamento entre categorias, pessoas ou projetos sem alterar o total original. Evitar erro no ajuste dos centavos.
- Buscar por texto e combinar filtros de data, conta, instituição, cartão, categoria, valor, status, tag e origem; salvar visões úteis.
- Oferecer edição em lote com prévia dos itens afetados e opção de desfazer quando aplicável.
- A prévia de lote informa categoria anterior/nova, quantidade e itens sem mudança; aplicação revalida versões e pertencimento de toda a seleção antes de publicar. Conflito não permite alterações parciais nem muda origem, valor ou histórico anterior. Transferências próprias não compõem o trabalho de receitas/despesas sem categoria.
- Anexar comprovantes e documentos, com acesso restrito ao mesmo escopo do lançamento.
- Persistir anexos e arquivos privados em object storage S3 via interface interna; PostgreSQL guarda referências e metadados protegidos. Aplicar isolamento de tenant e criptografia conforme [segurança](seguranca-multitenant.md).
- Renomear estabelecimentos e categorizar por regras editáveis; permitir exceções específicas.
- Sugerir os favorecidos já usados ao registrar lançamento ou compra no cartão, sem impedir um nome novo, e reunir os registros de cada um em uma visão própria (D-64).
- Correções manuais têm precedência sobre sugestões automáticas. Uma sincronização não deve sobrescrever apelido, categoria ou notas corrigidos sem tratamento explícito do conflito.
- Manter rastreabilidade entre registro original e apresentação normalizada.

## RF-03 — Transferências e pagamentos de cartão

- Reconhecer as duas pontas de Pix ou outras transferências entre contas próprias e permitir associação manual.
- Ao consolidar o mesmo conjunto de contas, transferência interna não aumenta receita ou despesa. Ao analisar uma conta isolada, pode aparecer como entrada/saída identificada como transferência.
- Não assumir que qualquer Pix é transferência própria; usar conta de destino, titularidade e demais evidências disponíveis, com revisão em caso de dúvida.
- Aceitar datas diferentes nas duas instituições; manter tarifa cambial ou bancária como despesa separada quando aplicável.
- Vincular pagamento da fatura à saída da conta e à liquidação da obrigação do cartão. Pagamento parcial precisa reduzir apenas o valor liquidado.
- Gastos e pagamento da fatura não podem ser somados como duas despesas de consumo. A visão de caixa deve explicar a saída para pagar a fatura. O pagamento tem indicador próprio (“Pagamentos de fatura”) nos totais, registros e relatórios: não é despesa nem transferência enviada, e não gera aviso de conta fora do recorte.
- Se uma conta estiver fora do conjunto analisado, explicitar o tratamento da transferência no relatório.

## RF-04 — Conciliação e fila de revisão

- Comparar movimentos e saldo de referência com o registro local para um período e uma conta específicos.
- Diferenciar pendente, efetivado e conciliado; manter informação da origem e da revisão do usuário.
- Atualizar o registro correspondente quando um movimento pendente se tornar efetivado, evitando duplicá-lo.
- Distinguir possível duplicação de ingestão de possível cobrança duplicada pelo estabelecimento. A segunda hipótese não autoriza apagar registros bancários. Na primeira, a fila marca qual registro é a cópia (o digitado antes do vindo do banco, nunca um já conciliado) e oferece apagá-lo, com Desfazer.
- Mostrar candidatos à duplicação com valor, datas, descrição, origem e conta. Permitir manter ambos, associar ou corrigir.
- Mesmo valor em datas próximas não basta para sugerir duplicação: é preciso a mesma descrição ou o mesmo favorecido preenchido. Movimento importado sem categoria não entra na fila ([importação](open-finance.md#como-a-importação-é-organizada)).
- Fila única com filtros para categorias incertas, transferências sem par, diferenças de saldo, importações incompletas, recorrências sugeridas e possíveis duplicações.
- Na conciliação aberta com diferença de saldo, oferecer “Adicionar movimentação” no próprio contexto, usando o formulário completo com a conta conferida fixa. Manter outras contas como destino de transferências, conservar o período e atualizar movimentos/diferença ao salvar. Não assumir que a diferença é o valor de um movimento faltante. “Registrar ajuste” permanece como alternativa.
- Apresentar o impacto antes de criar ajuste de saldo; registrar origem e justificativa quando informada. Não usar ajuste automático para esconder dados faltantes.
- Justificativa de ajuste é opcional, com limite de 300 caracteres validado na interface e no servidor e contador atual/máximo. Se estiver vazia (inclusive só espaços), pedir confirmação explícita antes de enviar; cancelar mantém o formulário. Todos os campos de texto livre seguem os [limites de texto e redimensionamento](interface-i18n.md#entrada-e-formatação).
- Proteger registros conciliados contra alterações acidentais; uma revisão deve ficar no histórico.
- Uma conta com dados incompletos ou falha de sincronização não pode aparecer como integralmente conferida por inferência.

## RF-05 — Cartões, faturas e parcelamento

- Cadastrar vários cartões, inclusive da mesma instituição, com apelido, final mascarado e produto quando disponíveis.
- Registrar fechamento, vencimento, limite informado, saldo usado e disponibilidade. Distinguir dados bancários de estimativas locais.
- Mostrar faturas abertas, fechadas, vencidas, pagas e parcialmente pagas, conforme dados e conciliação disponíveis.
- Organizar compras, parcelas, tarifas, anuidade, juros, IOF, estornos e pagamentos de cada ciclo.
- Representar uma compra parcelada como compromisso com valor total, quantidade de parcelas, parcela atual e compromissos restantes.
- Quando a origem informar apenas parcelas isoladas, associar sozinho só as que não deixam dúvida, indicar o que foi inferido e permitir desfazer; o que a pessoa desfez não volta a se associar sozinho (D-79). Não inventar parcelas futuras como confirmadas.
- Preservar o valor total após distribuir os centavos. Exemplo sintético: R$ 100 em três parcelas deve somar exatamente R$ 100.
- Distinguir parcelamento de compra, parcelamento de fatura e crédito rotativo. Os dois últimos geram obrigação financeira e possíveis encargos próprios.
- Relacionar estorno total ou parcial à compra, a partir do detalhe dela ou por busca (D-77); admitir diferença entre a data da despesa e a do crédito.
- Mudança de fechamento ou vencimento não pode reorganizar faturas históricas confirmadas sem revisão.

### Política das visões de gastos

O produto deve oferecer e rotular separadamente:

| Visão                | Pergunta respondida            | Regra funcional                                                                     |
| -------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| Compra/consumo total | Quanto comprei no período?     | Exibe a compra total uma vez na data de aquisição, quando esse vínculo é conhecido. |
| Compromissos mensais | Quanto comprometi em cada mês? | Exibe parcelas atribuídas ao ciclo/mês e destaca compromissos futuros.              |
| Caixa                | Quanto dinheiro entrou e saiu? | Mostra o fluxo das contas e pagamentos nas datas efetivas.                          |

Relatórios não devem misturar essas bases em um mesmo total sem explicação. A escolha padrão da visão do dashboard será validada na discussão de produto/implementação; todas as visões são escopo desejado.

## RF-06 — Dashboard

- Visão geral compacta, com resumos e acesso às páginas de cada área; detalhes completos e insights contextualizados ficam nos respectivos módulos (D-27). Não concentrar todas as listas na home.

- Saldo por conta e consolidado, receitas, despesas, resultado e tendência do período.
- Categorias e estabelecimentos com maior participação; comparação com período equivalente.
- Faturas, compromissos futuros, orçamento restante, agenda e itens para revisão.
- Evolução do patrimônio e das metas quando esses módulos estiverem disponíveis.
- Última atualização por instituição e aviso sobre lacunas, filtros ou contas excluídas.
- Cada indicador permite abrir os lançamentos que o compõem; filtros de período e contas permanecem claros.
- Comparar mês em andamento com os mesmos dias do período de referência, ou indicar explicitamente uma comparação diferente.
- Modo de privacidade oculta valores, inclusive nos gráficos e detalhes visuais que os revelem.

## RF-07 — Orçamentos e provisões

- Planejar limites por categoria e período, além de um total geral sem duplicar categorias subordinadas.
- Acompanhar realizado, comprometido, disponível e projeção; distinguir esses conceitos.
- Configurar alertas e tratamento do saldo não utilizado: carregar ou reiniciar no período seguinte.
- Oferecer orçamento por limites de gastos e, em evolução, alocação de recursos por envelopes, sem obrigar um único método.
- "Sem destino", nos envelopes, é dinheiro que existe: saldo das contas correntes, de pagamento e em dinheiro, menos reservas em metas, faturas a pagar e o que ainda resta nos envelopes. Receita acumulada não entra na conta. Envelope que passou do que tinha conta como zero, porque o gasto já saiu do saldo ou está na fatura.
- Compra no cartão sai do envelope no dia dela e entra na fatura a pagar ao mesmo tempo; pagar a fatura não muda "Sem destino". Compra parcelada sai uma parcela por mês, e a parcela só conta como fatura a pagar quando também já saiu do envelope. Gasto anterior ao primeiro mês com valor distribuído não sai do envelope.
- Provisionar despesas anuais como IPVA, IPTU, seguro e matrícula com meta, vencimento e contribuição periódica.
- Reservar dinheiro para uma provisão ou meta não constitui nova despesa de consumo. Evitar contar a reserva e a despesa final duas vezes.
- Indicar a base escolhida para gastos de cartão e parcelas, alinhada às visões do RF-05.

- "Livre para gastar" responde quanto resta até o próximo recebimento: saldo das contas correntes, de pagamento e em dinheiro, menos reservas em metas, contas previstas e faturas a pagar, inclusive vencidas. O próximo recebimento não entra. Sem recebimento previsto em 45 dias, o cálculo cobre os próximos 30 dias. Sem saldo conhecido, o valor é ausente e a tela mostra o próximo passo (D-37).

## RF-08 — Recorrências, assinaturas e agenda

- Cadastrar receitas e despesas recorrentes com valor fixo ou estimado, periodicidade, conta/cartão e próxima ocorrência.
- Cobrir salário, aluguel, serviços, assinaturas e despesas com frequência irregular configurável.
- Sugerir recorrências a partir do histórico, com confirmação, edição e descarte pelo usuário.
- Associar previsão à transação importada e impedir que a mesma obrigação apareça como prevista e paga simultaneamente.
- Permitir pular ocorrência, alterar apenas uma ocorrência ou a série futura, encerrar e reativar.
- Detectar mudanças de preço/frequência e assinaturas semelhantes. Dados bancários não permitem concluir se um serviço é utilizado; pedir informação do usuário para esse julgamento.
- Agenda consolidada em lista e calendário com recebimentos, vencimentos, fechamento de cartões e parcelas futuras.
- Distinguir vencimento agendado de débito efetivamente realizado, inclusive em fins de semana e feriados.

## RF-09 — Metas e reserva

- Criar metas com valor, prazo, prioridade, contribuição sugerida e contas/fontes associadas.
- Mostrar progresso, aporte necessário e impacto de adiar ou antecipar o prazo.
- Reserva de emergência por valor ou meses de despesas, com definição editável da base de despesas essenciais.
- Saldo reservado continua no patrimônio e deve ser descontado do disponível para gastar conforme a preferência do usuário.
- A reserva de emergência mostra quantos meses cobre, a base mensal e sua origem (média ou informada) e quanto da conta ainda não está reservado. O saldo da conta não vira reserva sem um aporte.
- Evitar atribuir o mesmo saldo a várias metas sem evidenciar a sobrealocação.

## RF-10 — Projeções e disponível para gastar

- Projetar caixa por conta e consolidado usando saldo de referência, receitas previstas, contas, faturas, parcelas e reservas.
- Calcular disponível até o próximo recebimento ou data escolhida, mostrando os componentes e eventual déficit.
- Excluir cheque especial e limite do cartão do conceito de dinheiro disponível por padrão.
- Diferenciar saldo bancário, saldo reservado, saldo projetado e limite de crédito.
- Considerar fatura ou compras conforme a visão adotada, sem somar ambas no mesmo fluxo.
- Simular compra parcelada, nova despesa recorrente, mudança de renda e redução de categoria.
- Salvar e comparar cenários sem criar movimentos reais. Identificar estimativas e permitir ajustar premissas.
- Se faltar saldo inicial, histórico ou dado de conta relevante, indicar que a projeção está limitada.

## RF-11 — Patrimônio, investimentos e dívidas

Detalhamento em [investimentos](investimentos.md). brapi é o provedor inicial de mercado, por conector substituível. Cotações públicas usam cache compartilhado em desenvolvimento ([dados de mercado](dados-de-mercado.md)). Plano contratado e cobertura ainda serão validados.

- Consolidar ativos e passivos: caixa, investimentos, imóveis, veículos, empréstimos, financiamentos e dívidas de cartão.
- Permitir posição manual ou sincronizada conforme cobertura; mostrar data e fonte da avaliação.
- Oferecer aba Investimentos com cadastro de ativo, conta/corretora, quantidade e data de referência, com custo ou preço médio opcional. Distinguir a classe do ativo (ações, units, FIIs, ETFs, BDRs, fundos, criptoativos e outros) da condição de negociação em bolsa por um checkbox único; mantê-lo desabilitado para criptoativos. Ações ON e PN formam uma só classe e mantêm seus tickers distintos. A busca por ticker ou nome sugere ticker, nome, classe e condição de bolsa a partir da classificação da fonte de mercado; ambas as escolhas podem ser ajustadas quando aplicável. O cadastro manual continua disponível.
- Ao registrar uma operação, sugerir o preço de mercado mais recente como referência atrasada e editável. Se a consulta terminar depois de uma edição, preservar o que a pessoa digitou. Na compra, aceitar preço por unidade ou total negociado sem custos. Dividir o total pela quantidade e arredondar o preço unitário para 6 casas pelo critério meia-par, preservando o total digitado como referência da operação. Preço negociado digitado por unidade ou derivado do total gera cotação manual na data da operação. Aceitar a sugestão intacta salva só a operação. Se houver cotação na data, mantê-la e informar a pessoa antes e depois de salvar. Custos vêm da nota da corretora e abrangem corretagem, taxas e impostos. Zero indica ausência de custos.
- Cotação digitada pela pessoa tem natureza manual, de fechamento ou valor patrimonial da cota. A natureza "atrasada" é atribuída só ao registrar o preço de mercado e se mantém enquanto a data e o preço registrados não mudarem.
- Guardar cada declaração de quantidade com data efetiva e histórico de revisões; nova posição não apaga a anterior. Permitir começar o acompanhamento pela cotação de referência, sem exigir custo de aquisição antigo.
- Diferenciar evolução do valor da carteira, variação de preço desde uma referência e ganho/rentabilidade. Mudança de quantidade sem operação/valor informado permanece não explicada para os cálculos afetados, sem inventar compra, venda, aporte ou lucro.
- Permitir dividendos e outros proventos manuais por valor unitário ou total, com ativo de origem, moeda, data de recebimento e escopo de conta(s). Converter pela quantidade elegível na data de direito confirmada, preservando dado digitado, base, bruto/líquido e arredondamentos; base desconhecida não impede guardar o valor conhecido.
- Mostrar o preço de mercado com destaque principal, junto à identidade do ativo, com instante do preço, hora da consulta e aviso de atraso. Manter a proveniência nos dados internos e usar rótulos genéricos na interface. O gráfico oferece só os períodos sustentados pelos dados reais, sem interpolar pontos. Os fechamentos diários podem compor recortes de 5 dias, 1 mês e 3 meses. Um recorte de 1 dia exige dados intradiários. Preço de mercado entra na carteira quando a pessoa o registra como cotação e a data está livre.
- Separar atualização de cotações de atualização das quantidades. Sem preço ou custo, indicar cobertura parcial e manter a ausência nos cálculos. Aplicar o zero neutro com o próximo passo aos indicadores de carteira (D-37, [redesign](redesign-interface.md)). Para preço de mercado ausente, mostrar a orientação do próximo passo, sem valor.
- Registrar operações, proventos e eventos com proveniência; reconciliar histórico com posição inicial, ajustes manuais e registros externos antes de atualizar a carteira.
- Separar aportes/resgates de valorização e rendimentos; transferência para investimento não é automaticamente despesa de consumo.
- Mostrar evolução do patrimônio, alocação e obrigações futuras, sem duplicar ativos registrados também em contas. Preservar os dados dos gráficos e sua leitura por tecnologia assistiva, sem a ação “Ver valores e registros”.
- A dívida de cartão no patrimônio tem uma única regra (`cardDebtAt`), usada no total de hoje e em cada ponto do histórico: faturas cujo ciclo já começou, com as compras e os pagamentos conhecidos até a data.
- Registrar principal, saldo devedor, parcelas e encargos de dívidas, distinguindo estimativa de valor informado.
- Dados para declaração fiscal podem ser organizados/exportados, sem prometer apuração tributária completa nesta definição.
- O módulo acompanha posições e planejamento; não executa ordens de investimento.

## RF-12 — Importação, exportação e portabilidade

- Importar CSV e OFX com prévia, mapeamento de colunas, conta de destino, moeda, formato de data e separador decimal.
- No CSV, achar a tabela mesmo com linhas acima dela (titular, período) e dizer quantas ficaram de fora; a pessoa pode escolher outra linha de títulos.
- O próximo CSV da mesma conta, cartão ou corretora, com as mesmas colunas, começa das escolhas da última importação, e a tela avisa.
- Repetir importação sem duplicar automaticamente registros já reconhecidos; resolver sobreposição com sincronização bancária.
- Mostrar registros aceitos, rejeitados e causas; permitir corrigir e reprocessar sem perder o progresso válido.
- Preservar origem e vínculo com o lote importado. Associar histórico anterior à data do saldo inicial de forma revisável.
- Exportar CSV dos recortes de lançamentos e permitir exportação integral dos dados em formato documentado.
- O CSV do recorte usa a mesma consulta autorizada da interface, com granularidade declarada de operação ou ponta, sinais exatos, status e contexto de filtros. Escapar delimitadores/aspas e neutralizar fórmulas textuais sem alterar valores numéricos. Confirmar o conteúdo sensível mesmo com privacidade visual; CSV parcial não é backup integral.
- Exportação completa inclui categorias, regras, relações entre transferências, parcelas, metas e referências a anexos; segredos não integram exportações comuns.
- Relatórios devem ser exportáveis em PDF e em dados tabulares; um documento exportado preserva período, filtros, moeda, base de cálculo e data de geração.
- O resumo do período traz totais com o período anterior equivalente, categorias, maiores estabelecimentos, orçamentos e cartões. Na tela, orçamentos e cartões são links para as próprias áreas (D-89); a versão salva, o PDF e o CSV trazem as tabelas. Com seleção de contas, orçamentos e cartões ficam fora, porque não são separados por conta.
- PDF de extrato e outros formatos de entrada são extensões a avaliar; CSV/OFX são os compromissos iniciais de importação.

## RF-13 — Espaço pessoal exclusivo, isolamento e acertos

D-29 define um tenant pessoal exclusivo por usuário, sem colaboração ou participação em outros espaços.

- Cada usuário possui exatamente um espaço pessoal exclusivo. Um usuário não participa nem obtém permissão sobre o espaço de outro. Sem convites ou papéis de leitor/editor entre usuários.
- Tenant continua fronteira de isolamento desde a base, incluindo consultas, relações, agregações, objetos, jobs e exportações.
- Admin gerencia contas de acesso, estados e conexões operacionais sanitizadas; não lê nem edita contas bancárias, movimentos ou conteúdo privado alheio, nem assume outra identidade.
- Em `/app/sharing`, **Novo acerto** oferece dois tipos separados no domínio e na interface: **Dividir uma despesa** e **Registrar um valor entre pessoas** (D-45). A escolha inicial leva somente ao formulário selecionado; trocar tipo preserva o rascunho enquanto aberto. O avulso usa Vou receber/Vou pagar e um campo para a outra pessoa, mantendo devedor/recebedor explícitos no domínio. Ver [design da interface](redesign-interface.md) e [estado dos módulos](modulos-pendencias.md#acertos).
- Divisões mantêm partes iguais, proporção ou valores, sempre incluindo o usuário. Quem pagou é quem desembolsou o total; as partes definem responsabilidades. Desembolso e Minha parte continuam exclusivos de despesas divididas, com os mesmos significados.
- Valores avulsos registram diretamente quem deve, quem recebe, valor positivo em reais, data e descrição. Exatamente uma das partes é o usuário; a outra é um nome local do espaço pessoal. Não exigem despesa dividida, participantes artificiais ou lançamento ligado e não criam caixa, receita ou despesa ao serem cadastrados.
- Os dois tipos atualizam os saldos por pessoa de Quem me deve e A quem devo, com a direção explícita. Coleção e detalhes distinguem o tipo; o filtro por pessoa considera ambos.
- Pagamentos parciais ou integrais ficam vinculados ao registro correto, reduzem somente o saldo correspondente e não podem ultrapassar o aberto, inclusive sob concorrência. Repetir o mesmo pedido não duplica o pagamento; reutilizar a chave para outro registro é conflito.
- Cada pagamento grava caixa na conta em reais escolhida como reembolso/acerto (`reimbursement`), de entrada quando o usuário recebe ou de saída quando paga. Não entra em receita, despesa ou resultado e não muda o custo econômico da divisão. O movimento e a liquidação são atômicos.
- Nomes são registros locais, sem convites, compartilhamento, contas de acesso ou leitura por terceiros. Valores persistidos seguem cifra por tenant; metadados legíveis seguem D-36. A implementação continua limitada a desenvolvimento com dados sintéticos.
- Conexões bancárias são do próprio usuário e não autorizam coleta ou leitura de dados de outro espaço.

## RF-14 — Multimoeda

- Preservar moeda e valor originais por conta e movimento; BRL é a referência inicial.
- Consolidar em moeda de apresentação com taxa, fonte e data explícitas.
- Não alterar valores históricos ao trocar idioma ou formato regional.
- Explicitar variação cambial e não somar valores de moedas diferentes como se fossem equivalentes.
- Criptoativos podem ser representados no módulo patrimonial, com quantidade e avaliação próprias; fontes e cotações ficam para discussão posterior.

## RF-15 — Notificações

- Central no aplicativo para vencimentos, saldo projetado insuficiente, orçamento, anomalias, falhas e renovação de autorização.
- Preferências por tipo, frequência, horário, resumo e silenciamento.
- Agrupar eventos repetidos; um problema inalterado não deve gerar novos alertas a cada sincronização.
- Ao abrir um alerta ou marcá-lo como lido, atualizar dinamicamente no menu superior o total de não lidas, sem exigir recarga manual da página.
- Identificar possível cobrança suspeita como hipótese de revisão, sem concluir fraude apenas com um padrão estatístico.
- Não expor valores ou dados sensíveis em prévias quando o modo de privacidade estiver ativo.
- Canais externos e serviço de envio serão discutidos; a central interna é requisito. Configurar um canal futuro exige escolha explícita do usuário.

## RF-21 — Relatórios e fechamento

### Relatórios desejados

- Receitas, despesas e resultado por período, conta, categoria, estabelecimento e tag.
- Orçado versus realizado, parcelas e compromissos futuros.
- Cartões e faturas, distinguindo consumo, compromisso mensal e pagamento.
- Assinaturas, recorrências e provisões anuais.
- Fluxo de caixa e disponível até a próxima receita.
- Patrimônio líquido, composição, aportes, rendimentos e dívidas.
- Metas, reserva de emergência e evolução.
- Resumo semanal e fechamento mensal, com comparação temporal e principais mudanças.

### Estrutura do fechamento mensal

1. Período, moeda, filtros, base de cálculo e situação dos dados.
2. Números calculados: receitas, despesas, resultado, orçamento e compromissos.
3. Variações relevantes e transações que as explicam.
4. Faturas, parcelas, recorrências e riscos para o próximo período.
5. Metas e patrimônio, quando disponíveis.
6. Ações sugeridas com possibilidade de abrir o contexto correspondente.

- Permitir execução sob demanda e agenda periódica configurável; gerar no servidor com a interface fechada.
- A central interna recebe a disponibilidade do relatório. Envio por e-mail ou mensageria depende de canal que ainda será escolhido.
- Permitir filtros salvos, detalhamento e exportação em PDF e dados tabulares.
- Cada versão gerada preserva data, dados/filtros considerados e ressalvas. Regenerar após correções cria uma versão identificada e não altera silenciosamente o documento anterior.
- A preparação do PDF de uma versão salva continua no worker após sair da página. O aviso na central abre a versão com a opção de baixar o PDF no idioma solicitado. Ao retornar à versão, a interface recupera o estado e oferece o download por sete dias após a geração. Depois desse prazo, o worker remove o PDF e a mesma versão pode ser exportada de novo. Veja o [fluxo de PDF](worker.md#pdf-e-arquivos).
- PDFs e arquivos de relatório privados persistidos ficam no object storage, com acesso autorizado e criptografia conforme [segurança multi-tenant](seguranca-multitenant.md). Banco, evidências arquivadas e tarefas também precisam respeitar proteção e isolamento.
- Conteúdo arquivado e links para registros atuais devem indicar quando os dados foram corrigidos depois do fechamento.
- Gráficos e textos não podem esconder que o mês está em andamento ou que uma instituição está sem atualização.

## RF-30 — Integrações externas

- Disponibilizar API documentada para acesso autorizado aos próprios dados e automações.
- Prever integração MCP para ferramentas de IA como evolução, respeitando as mesmas permissões, evidências e privacidade da interface.
- Começar com leitura; operações de escrita futuras precisam de autorização delimitada e trilha de auditoria.
- Permitir revogar acesso e restringir escopo; não expor segredos dos provedores nas respostas.
- Contratos, protocolos específicos, autenticação e implementação serão definidos na discussão técnica.

## Infraestrutura de e-mail transacional (D-50)

Disponível como infraestrutura de desenvolvimento, sem fluxo do produto autorizado a enviar e-mail. Critérios de aceite: o pedido persiste antes de qualquer envio; destinatário e conteúdo ficam só cifrados e são apagados ao concluir; falhas transitórias têm limite e backoff; reinício do worker não perde mensagens; o painel não mostra destinatário nem conteúdo; nenhum fluxo existente envia e-mail. Ver [e-mail transacional](email-transacional.md).

## Cadastro (D-59)

- `/register` pede nome, e-mail e senha de pelo menos 12 caracteres. Cria somente um participante com espaço próprio e vazio e entra em seguida, sem exigir troca de senha. Papel, política ou qualquer campo extra são recusados.
- Senha igual ao e-mail, montada sobre ele ou com poucos caracteres distintos é recusada. E-mail já usado leva à entrada; cadastros simultâneos com o mesmo e-mail criam uma conta só.
- Tem limite próprio por hora ([limites](limites-de-requisicao.md)) e fecha por `REGISTRATION`.
- Pendente antes de publicar: confirmar o e-mail, recuperar a senha, termos de uso e política de privacidade. Sem a confirmação, alguém pode ocupar o e-mail de outra pessoa, e a resposta de e-mail já usado revela que ele tem conta.

## RF-28 — Administração das contas de acesso (D-39)

Administrador único, com e-mail e conta separados, navegação exclusiva em `/admin` e nenhum acesso a finanças. Cria, consulta, edita, bloqueia, reativa e exclui participantes, define senha temporária, encerra sessões, verifica integrações e consulta a auditoria. Senha inicial ou temporária exige troca, verificada no servidor antes de qualquer página ou API. MFA é opcional. Regras, procedimentos e pendências: [administração](administracao-e-manutencao.md).

### Aceite RF-16/RF-17 — sandbox Polp v2

A implementação sandbox oferece consentimento explícito, consulta de instituições/produtos, acompanhamento, prévia, associação/criação de destinos, confirmação, resultado, sync e revogação. Nenhuma entidade financeira é criada antes da confirmação. Idempotência, isolamento, proteção da persistência e preservação de correções se aplicam à primeira importação e ao worker. A janela e a cobertura efetiva aparecem na prévia; campos e produtos ausentes não equivalem a zero.

Cobertura parcial permanece explícita: BRL/pessoa física, termos de cartão informados, posições datadas e operações de investimentos com campos completos; eventos incompatíveis e reconciliação ambígua exigem revisão. A jornada de autorização real, webhooks públicos e produção não são declarados concluídos. Ver [cobertura e gates](open-finance.md#cobertura-conservadora-e-pendências-de-produção).
