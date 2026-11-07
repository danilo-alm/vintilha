# Visão do produto — Vintilha

## Nome e identidade

**Vintilha** é o nome aprovado do produto, criado a partir de **vintém + trilha**: o dinheiro do cotidiano construindo um caminho. Usar a grafia Vintilha, sem acento, preservando o nome próprio em todos os idiomas. A escolha está registrada em D-25 no [contrato funcional](../agent.md) e no [registro de decisões](decisoes-e-fontes.md).

## Resultado esperado

Uma visão única, confiável e fácil de consultar da vida financeira, com dados bancários conectados e espaço para registrar o que os bancos não cobrem. O produto deve ajudar a entender o presente, antecipar compromissos e revisar decisões com base em evidências.

O primeiro uso é uma instalação pessoal no Brasil, com suporte a múltiplas instituições em igualdade de condições. Cada usuário tem um espaço pessoal exclusivo, sem participar do espaço de outros usuários (D-29). O módulo Acertos registra despesas divididas e reembolsos no espaço do próprio usuário, sem conceder acesso entre espaços.

A arquitetura é multi-tenant desde a base, com isolamento e criptografia obrigatória dos dados persistidos, ainda que o primeiro uso seja pessoal. A stack aprovada está na [arquitetura técnica](arquitetura-tecnica.md); o esquema criptográfico será detalhado separadamente.

## Perguntas centrais

- Quanto tenho em cada conta e no total, e quando esses saldos foram atualizados?
- Quanto gastei, em quê, em qual conta ou cartão e em qual período?
- Qual parte do saldo já está comprometida com faturas, parcelas e contas futuras?
- Quanto posso gastar até o próximo recebimento preservando minha reserva mínima?
- Por que uma categoria ficou mais cara e quais transações explicam a mudança?
- Quais cobranças recorrentes, duplicações ou mudanças merecem revisão?
- Estou avançando nas metas e no patrimônio líquido?

## Jornadas prioritárias

### Começar com contas conectadas

Definir idioma, moeda de referência e fuso; conectar instituições via Open Finance com consentimento; selecionar contas e cartões; conferir saldo inicial e período importado; revisar sugestões de categorias. Configurar OpenAI é uma etapa opcional e independente.

### Reconhecer a instituição e o produto

Ao criar ou importar uma conta ou cartão, aplicar o nome, logo e cores da instituição selecionada. O cartão também apresenta um tema visual coerente com o emissor e o produto, mantendo bandeira, apelido e tipo distinguíveis. Por exemplo, um cartão do Banco do Brasil usa sua identidade amarela e azul; um cartão Nubank usa sua identidade roxa. Favoritos e ordenação são preferências do usuário, não prioridades globais de uma instituição.

### Acompanhar o dia a dia

Abrir o dashboard no celular ou desktop; verificar saldos e atualização; revisar pendências; consultar próximos vencimentos; acompanhar orçamento e compromissos futuros.

### Resolver uma inconsistência

Receber indicação de diferença de saldo, transferência não vinculada ou possível duplicação; abrir os registros de origem; aceitar uma associação ou corrigir; registrar a resolução com possibilidade de desfazer.

### Fechar o mês

Conferir conciliação e cobertura; comparar períodos equivalentes; consultar relatório de receitas, despesas, cartões e patrimônio; pedir explicação à IA; abrir os lançamentos citados; exportar o fechamento com data e ressalvas.

### Planejar uma decisão

Simular uma compra parcelada, uma despesa adicional ou redução de gastos; visualizar impacto no caixa e nas metas; ajustar premissas; salvar o cenário sem criar lançamentos reais.

## Vocabulário do domínio

| Termo | Significado no produto |
| --- | --- |
| Instituição | Banco, cooperativa, corretora ou instituição de pagamento reconhecível pelo usuário. |
| Conexão | Autorização/vínculo externo que permite obter dados; não equivale necessariamente a uma única conta. |
| Conta | Registro financeiro local de conta bancária, carteira, dinheiro, investimento ou passivo. |
| Cartão | Produto de crédito com compras, limites e ciclo de fatura; pode coexistir com conta bancária da mesma instituição. |
| Lançamento | Registro de um movimento financeiro, manual, importado ou sincronizado. |
| Previsto | Expectativa ou estimativa de movimento futuro, ainda não confirmada. |
| Pendente | Movimento informado como ainda não efetivado pela origem. |
| Efetivado | Movimento confirmado pela origem ou pelo usuário, conforme proveniência. |
| Conciliado | Registro conferido em relação ao extrato/saldo de referência. |
| Competência/consumo | Visão da despesa associada à compra ou ao período de consumo, com política de parcelas explicitada. |
| Caixa | Visão das entradas e saídas efetivas de dinheiro em suas respectivas datas. |
| Patrimônio líquido | Ativos menos passivos, sem contar o mesmo ativo ou dívida duas vezes. |
| Espaço | Conjunto de dados privado de um único usuário; não concede participação a outros usuários. |
| Tenant | Fronteira de isolamento dos dados privados; espaço pessoal exclusivo de um único usuário, conforme D-29. |
| Insight | Observação derivada dos dados com período, evidências e relevância prática. |

## Fronteiras do produto

Pierre é referência de conveniência e proatividade. Actual e Firefly III inspiram automação e consistência. Sure inspira configurabilidade da IA. O produto mantém identidade e fluxos próprios.

Aplicativo nativo, instalação como PWA, voz, leitura de notificações, ingestão de e-mail e canais externos de mensagens são possibilidades a discutir. Não são pré-requisitos assumidos para a interface web responsiva.

O catálogo integral de funcionalidades está no [contrato funcional](../agent.md), e a sequência sugerida está em [entrega e aceite](entrega-e-aceite.md).
