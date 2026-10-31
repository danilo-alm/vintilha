# Requisitos funcionais

Este documento detalha os grupos RF-01 a RF-15 e RF-30 do [contrato funcional](../agent.md). Todos são escopo desejado; a sequência de implementação está em [entrega e aceite](entrega-e-aceite.md).

## RF-01 — Contas e consolidação

- Criar, editar, favoritar, ordenar e arquivar contas correntes, poupanças, carteiras digitais, dinheiro, investimentos e passivos.
- Manter instituição, apelido, tipo, moeda, titular/espaço, saldo inicial com data e inclusão nas visões de orçamento e patrimônio.
- Diferenciar contas da mesma instituição por apelido, tipo e identificador mascarado, quando disponível. Não exigir número completo de conta.
- Mostrar saldo informado pela origem com data e saldo calculado pelo tracker; explicar divergências sem substituí-los silenciosamente.
- Permitir incluir/excluir contas de uma análise e apresentar visão individual ou consolidada.
- Arquivar preserva histórico e referências. Remover vínculo externo, arquivar e apagar dados são operações distintas.
- Conta manual pode ser associada a conta importada com prévia revisão do histórico; não criar automaticamente uma segunda conta para o mesmo produto.
- Definir se o saldo inicial é anterior ou posterior aos movimentos de sua data. Importar histórico mais antigo exige revisão dessa referência; saldo inicial e movimentos já incluídos nele não podem ser somados novamente.

## RF-02 — Lançamentos e organização

- Registrar receitas, despesas, transferências, ajustes e reembolsos, preservando sua natureza.
- Guardar valor, moeda, descrição original, nome legível do favorecido, datas relevantes, conta/cartão, categoria, tags, notas, status e origem.
- Categorias e subcategorias editáveis, com possibilidade de reorganizar sem apagar o histórico. Tags atendem recortes como viagem, casa e trabalho.
- Dividir um lançamento entre categorias, pessoas ou projetos sem alterar o total original. Evitar erro de arredondamento no rateio.
- Buscar por texto e combinar filtros de data, conta, instituição, cartão, categoria, valor, status, tag e origem; salvar visões úteis.
- Oferecer edição em lote com prévia dos itens afetados e opção de desfazer quando aplicável.
- Anexar comprovantes e documentos, com acesso restrito ao mesmo escopo do lançamento.
- Persistir anexos e arquivos privados em object storage S3 via interface interna; PostgreSQL guarda referências e metadados protegidos. Aplicar isolamento de tenant e criptografia conforme [segurança](seguranca-multitenant.md).
- Renomear estabelecimentos e categorizar por regras editáveis; permitir exceções específicas.
- Correções manuais têm precedência sobre sugestões automáticas. Uma sincronização não deve sobrescrever apelido, categoria ou notas corrigidos sem tratamento explícito do conflito.
- Manter rastreabilidade entre registro original e apresentação normalizada.

## RF-03 — Transferências e pagamentos de cartão

- Reconhecer as duas pontas de Pix ou outras transferências entre contas próprias e permitir associação manual.
- Ao consolidar o mesmo conjunto de contas, transferência interna não aumenta receita ou despesa. Ao analisar uma conta isolada, pode aparecer como entrada/saída identificada como transferência.
- Não assumir que qualquer Pix é transferência própria; usar conta de destino, titularidade e demais evidências disponíveis, com revisão em caso de dúvida.
- Aceitar datas diferentes nas duas instituições; manter tarifa cambial ou bancária como despesa separada quando aplicável.
- Vincular pagamento da fatura à saída da conta e à liquidação da obrigação do cartão. Pagamento parcial precisa reduzir apenas o valor liquidado.
- Gastos e pagamento da fatura não podem ser somados como duas despesas de consumo. A visão de caixa deve explicar a saída para pagar a fatura.
- Se uma conta estiver fora do conjunto analisado, explicitar o tratamento da transferência no relatório.

## RF-04 — Conciliação e fila de revisão

- Comparar movimentos e saldo de referência com o registro local para um período e uma conta específicos.
- Diferenciar pendente, efetivado e conciliado; manter informação da origem e da revisão do usuário.
- Atualizar o registro correspondente quando um movimento pendente se tornar efetivado, evitando duplicá-lo.
- Distinguir possível duplicação de ingestão de possível cobrança duplicada pelo estabelecimento. A segunda hipótese não autoriza apagar registros bancários.
- Mostrar candidatos à duplicação com valor, datas, descrição, origem e conta. Permitir manter ambos, associar ou corrigir.
- Fila única com filtros para categorias incertas, transferências sem par, diferenças de saldo, importações incompletas, recorrências sugeridas e possíveis duplicações.
- Apresentar o impacto antes de criar ajuste de saldo; registrar justificativa e origem. Não usar ajuste automático para esconder dados faltantes.
- Proteger registros conciliados contra alterações acidentais; uma revisão deve ficar no histórico.
- Uma conta com dados incompletos ou falha de sincronização não pode aparecer como integralmente conferida por inferência.

## RF-05 — Cartões, faturas e parcelamento

- Cadastrar vários cartões, inclusive da mesma instituição, com apelido, final mascarado e produto quando disponíveis.
- Registrar fechamento, vencimento, limite informado, saldo usado e disponibilidade. Distinguir dados bancários de estimativas locais.
- Mostrar faturas abertas, fechadas, vencidas, pagas e parcialmente pagas, conforme dados e conciliação disponíveis.
- Organizar compras, parcelas, tarifas, anuidade, juros, IOF, estornos e pagamentos de cada ciclo.
- Representar uma compra parcelada como compromisso com valor total, quantidade de parcelas, parcela atual e compromissos restantes.
- Quando a origem informar apenas parcelas isoladas, permitir associação revisável e indicar o que foi inferido. Não inventar parcelas futuras como confirmadas.
- Preservar o valor total após rateio de centavos. Exemplo sintético: R$ 100 em três parcelas deve somar exatamente R$ 100.
- Distinguir parcelamento de compra, parcelamento de fatura e crédito rotativo. Os dois últimos geram obrigação financeira e possíveis encargos próprios.
- Relacionar estorno total ou parcial à compra; admitir diferença entre a data da despesa e a do crédito.
- Mudança de fechamento ou vencimento não pode reorganizar faturas históricas confirmadas sem revisão.

### Política das visões de gastos

O produto deve oferecer e rotular separadamente:

| Visão | Pergunta respondida | Regra funcional |
| --- | --- | --- |
| Compra/consumo total | Quanto comprei no período? | Exibe a compra total uma vez na data de aquisição, quando esse vínculo é conhecido. |
| Compromissos mensais | Quanto comprometi em cada mês? | Exibe parcelas atribuídas ao ciclo/mês e destaca compromissos futuros. |
| Caixa | Quanto dinheiro entrou e saiu? | Mostra o fluxo das contas e pagamentos nas datas efetivas. |

Relatórios não devem misturar essas bases em um mesmo total sem explicação. A escolha padrão da visão do dashboard será validada na discussão de produto/implementação; todas as visões são escopo desejado.

## RF-06 — Dashboard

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
- Provisionar despesas anuais como IPVA, IPTU, seguro e matrícula com meta, vencimento e contribuição periódica.
- Reservar dinheiro para uma provisão ou meta não constitui nova despesa de consumo. Evitar contar a reserva e a despesa final duas vezes.
- Indicar a base escolhida para gastos de cartão e parcelas, alinhada às visões do RF-05.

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

Detalhamento em [investimentos](investimentos.md). brapi é o provedor inicial de mercado, por conector substituível; plano/cobertura serão validados.

- Consolidar ativos e passivos: caixa, investimentos, imóveis, veículos, empréstimos, financiamentos e dívidas de cartão.
- Permitir posição manual ou sincronizada conforme cobertura; mostrar data e fonte da avaliação.
- Oferecer aba Investimentos com cadastro de ativo, conta/corretora, quantidade e data de referência; custo/preço médio opcional. Distinguir ações, FIIs e demais cotas/ativos por identidade e classe, sem inferir pelo sufixo do ticker.
- Guardar cada declaração de quantidade com data efetiva e histórico de revisões; nova posição não apaga a anterior. Permitir começar o acompanhamento pela cotação de referência, sem exigir custo de aquisição antigo.
- Diferenciar evolução do valor da carteira, variação de preço desde uma referência e ganho/rentabilidade. Mudança de quantidade sem operação/valor informado permanece não explicada para os cálculos afetados, sem inventar compra, venda, aporte ou lucro.
- Permitir dividendos e outros proventos manuais por valor unitário ou total, com ativo de origem, moeda, data de recebimento e escopo de conta(s). Converter pela quantidade elegível na data de direito confirmada, preservando dado digitado, base, bruto/líquido e arredondamentos; base desconhecida não impede guardar o valor conhecido.
- Separar atualização de cotações de atualização das quantidades. Sem preço ou custo, indicar cobertura parcial e métricas indisponíveis; não substituir ausências por zero.
- Registrar operações, proventos e eventos com proveniência; reconciliar histórico com posição inicial, ajustes manuais e registros externos antes de atualizar a carteira.
- Separar aportes/resgates de valorização e rendimentos; transferência para investimento não é automaticamente despesa de consumo.
- Mostrar evolução do patrimônio, alocação e obrigações futuras, sem duplicar ativos registrados também em contas.
- Registrar principal, saldo devedor, parcelas e encargos de dívidas, distinguindo estimativa de valor informado.
- Dados para declaração fiscal podem ser organizados/exportados, sem prometer apuração tributária completa nesta definição.
- O módulo acompanha posições e planejamento; não executa ordens de investimento.

## RF-12 — Importação, exportação e portabilidade

- Importar CSV e OFX com prévia, mapeamento de colunas, conta de destino, moeda, formato de data e separador decimal.
- Repetir importação sem duplicar automaticamente registros já reconhecidos; resolver sobreposição com sincronização bancária.
- Mostrar registros aceitos, rejeitados e causas; permitir corrigir e reprocessar sem perder o progresso válido.
- Preservar origem e vínculo com o lote importado. Associar histórico anterior à data do saldo inicial de forma revisável.
- Exportar CSV dos recortes de lançamentos e permitir exportação integral dos dados em formato documentado.
- Exportação completa inclui categorias, regras, relações entre transferências, parcelas, metas e referências a anexos; segredos não integram exportações comuns.
- Relatórios devem ser exportáveis em PDF e em dados tabulares; um documento exportado preserva período, filtros, moeda, base de cálculo e data de geração.
- PDF de extrato e outros formatos de entrada são extensões a avaliar; CSV/OFX são os compromissos iniciais de importação.

## RF-13 — Espaços, compartilhamento e rateios

- Arquitetura multi-tenant, autorização e criptografia da persistência são requisitos da base, mesmo no primeiro uso pessoal; a evolução abaixo se refere à experiência de colaboração.
- Evoluir para espaços pessoal e familiar, mantendo os dados pessoais privados por padrão.
- Permissões de proprietário, edição e leitura, com seleção do escopo compartilhado e revogação de acesso.
- Compartilhar uma conta/visão não compartilha automaticamente segredos, conversas privadas ou outras contas.
- Dividir despesas por proporção, valores ou partes iguais; registrar quem pagou e quanto cada pessoa deve.
- Reembolso liquida o valor a receber/pagar; não deve inflar receitas ou reduzir despesas sem a política do relatório estar explícita.
- Distinguir valor total desembolsado de parcela econômica do próprio usuário.
- A aquisição de dados bancários de outras pessoas é condicionada a um caminho permitido pelo provedor; não está coberta pela autorização pessoal atual.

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
- Identificar possível cobrança suspeita como hipótese de revisão, sem concluir fraude apenas com um padrão estatístico.
- Não expor valores ou dados sensíveis em prévias quando o modo de privacidade estiver ativo.
- Canais externos e serviço de envio serão discutidos; a central interna é requisito. Configurar um canal futuro exige escolha explícita do usuário.

## RF-30 — Integrações externas

- Disponibilizar API documentada para acesso autorizado aos próprios dados e automações.
- Prever integração MCP para ferramentas de IA como evolução, respeitando as mesmas permissões, evidências e privacidade da interface.
- Começar com leitura; operações de escrita futuras precisam de autorização delimitada e trilha de auditoria.
- Permitir revogar acesso e restringir escopo; não expor segredos dos provedores nas respostas.
- Contratos, protocolos específicos, autenticação e implementação serão definidos na discussão técnica.
