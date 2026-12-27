# Contrato do produto

O que o Vintilha é, o que precisa fazer e o que fica fora. As decisões numeradas (D-xx) estão no [registro](decisoes-e-fontes.md); o comportamento de cada requisito, em [requisitos funcionais](requisitos-funcionais.md); o que já funciona, em [módulos persistentes](modulos-persistentes.md) e [módulos complementares](modulos-pendencias.md).

Vintilha vem de vintém + trilha e não se traduz (D-25).

## Objetivo

Serviço de gestão financeira pessoal, por assinatura, que reúne contas, cartões, patrimônio e planejamento, reduz o trabalho manual e explica cada número pelos registros que o formam.

A pessoa deve conseguir responder:

- Quanto tenho em cada conta e no total, e de quando é esse saldo?
- Quanto gastei, em quê e em qual conta ou cartão?
- Quanto já está comprometido com faturas, parcelas e contas futuras?
- Quanto posso gastar até o próximo recebimento sem mexer nas reservas?
- Por que uma categoria ficou mais cara e quais lançamentos explicam a mudança?
- Que cobranças recorrentes, duplicações ou mudanças merecem revisão?
- Estou avançando nas metas e no patrimônio?

## Negócio

| Situação | O que vale |
| --- | --- |
| Decidido | Serviço pago por assinatura, para gerar lucro, hospedado e operado pelo dono (D-05, D-58). Cadastro aberto (D-59) |
| Em aberto | Preço, planos, período de teste e meio de pagamento. A cobrança não está implementada, e nenhum texto promete preço, gratuidade, teste ou garantia |
| Falta antes de publicar | Confirmação de e-mail e recuperação de senha, que dependem de autorizar o envio (D-50); termos de uso e política de privacidade; validar os termos da brapi para oferta paga (D-53); os [critérios de aceite](entrega-e-aceite.md) para dados reais |

## Princípios

1. **Confiança nos números:** precisão, conciliação e tratamento correto de transferências, cartões e parcelas vêm antes de qualquer interpretação.
2. **Automação revisável:** ver a origem, corrigir, desfazer e entender o que mudou.
3. **Evidência acessível:** gráfico, relatório e resposta levam aos registros que os sustentam.
4. **Regras brasileiras:** Pix, faturas, parcelamento, despesas anuais e BRL.
5. **Controle dos dados:** exportação completa, backup restaurável e credenciais protegidas.
6. **Honestidade sobre dados externos:** mostrar atualização, cobertura parcial, estimativa, falha e autorização vencida.
7. **Fluxo completo em qualquer tela:** celular, tablet e computador.
8. **Identificação imediata:** banco, tipo de conta e cartão reconhecíveis por texto, logo e cor, nunca só pela cor.
9. **Fornecedor isolado:** contratos internos separam o domínio de APIs externas.
10. **Isolamento entre pessoas:** autorização por tenant e cifra dos valores desde a base.

## Jornadas

- **Começar:** definir idioma, moeda e fuso; criar a primeira conta com o saldo de hoje; adicionar as categorias iniciais; importar histórico ou conectar uma instituição, quando houver.
- **Dia a dia:** abrir a visão geral, ver o que está livre para gastar, os próximos vencimentos e o que pede revisão.
- **Resolver uma diferença:** abrir os registros de origem de uma diferença, transferência ou possível duplicata; associar ou corrigir; poder desfazer.
- **Fechar o mês:** conferir conciliação e cobertura, comparar períodos equivalentes, abrir os lançamentos e exportar com data e ressalvas.
- **Planejar:** simular compra parcelada, nova despesa ou corte de gastos e ver o efeito no caixa e nas metas, sem criar lançamento real.

## Catálogo de requisitos

Todos são escopo desejado (D-09). Uma fase de entrega não exclui requisito, e requisito listado não significa pronto.

| ID | Requisito | Detalhe |
| --- | --- | --- |
| RF-01 | Contas de vários tipos, saldos e consolidação | [Funcionais](requisitos-funcionais.md) |
| RF-02 | Lançamentos, categorias, tags, divisão, anexos e edição em lote | [Funcionais](requisitos-funcionais.md) |
| RF-03 | Transferências próprias e pagamentos de cartão sem dupla contagem | [Funcionais](requisitos-funcionais.md) |
| RF-04 | Conciliação, duplicações e fila de revisão | [Funcionais](requisitos-funcionais.md) |
| RF-05 | Cartões, faturas, parcelas, juros e estornos | [Funcionais](requisitos-funcionais.md) |
| RF-06 | Visão geral com detalhamento e qualidade dos dados | [Funcionais](requisitos-funcionais.md) |
| RF-07 | Orçamentos, alertas e provisões anuais | [Funcionais](requisitos-funcionais.md) |
| RF-08 | Recorrências, assinaturas e agenda | [Funcionais](requisitos-funcionais.md) |
| RF-09 | Metas e reserva de emergência | [Funcionais](requisitos-funcionais.md) |
| RF-10 | Projeção, livre para gastar e simulações | [Funcionais](requisitos-funcionais.md) |
| RF-11 | Investimentos, dívidas, bens e patrimônio líquido | [Funcionais](requisitos-funcionais.md) e [Investimentos](investimentos.md) |
| RF-12 | CSV/OFX, exportação e portabilidade | [Funcionais](requisitos-funcionais.md) |
| RF-13 | Espaço pessoal exclusivo e acertos entre pessoas | [Funcionais](requisitos-funcionais.md) |
| RF-14 | Multimoeda e conversão para consolidação | [Funcionais](requisitos-funcionais.md) |
| RF-15 | Alertas, central de notificações e preferências | [Funcionais](requisitos-funcionais.md) |
| RF-16 | Open Finance: autorizações e contas conectadas | [Open Finance](open-finance.md) |
| RF-17 | Sincronização bancária, reprocessamento e proveniência | [Open Finance](open-finance.md) |
| RF-18 | Fora do escopo: IA para organização e categorização assistida | [D-73](decisoes-e-fontes.md) |
| RF-19 | Fora do escopo: Perguntas em linguagem natural com evidências | [D-73](decisoes-e-fontes.md) |
| RF-20 | Fora do escopo: Insights proativos e simulações explicáveis | [D-73](decisoes-e-fontes.md) |
| RF-21 | Relatórios interativos, exportáveis e fechamento periódico | [Funcionais](requisitos-funcionais.md) |
| RF-22 | Fora do escopo: Configuração, privacidade e custos da IA | [D-73](decisoes-e-fontes.md) |
| RF-23 | Navegação, responsividade e estados completos | [Interface](interface-i18n.md) |
| RF-24 | Acessibilidade, temas e modo de privacidade | [Interface](interface-i18n.md) |
| RF-25 | I18n, localização e preferências regionais | [Interface](interface-i18n.md) |
| RF-26 | Catálogo de instituições, logos e cores | [Instituições](identidade-instituicoes.md) |
| RF-27 | Docker/Compose, persistência e atualização | [Operação](operacao.md) |
| RF-28 | Autenticação, isolamento, criptografia, segredos e auditoria | [Segurança](seguranca-multitenant.md), [RLS](rls.md) e [Administração](administracao-e-manutencao.md) |
| RF-29 | Backup, restauração e diagnóstico | [Operação](operacao.md) |
| RF-30 | API e integração com ferramentas externas | [API pública](api-publica.md) |

## Limites

- Só leitura de dados bancários. Pix, pagamentos, contratação e ordens de investimento estão fora.
- Reconhecer visualmente um banco não promete conexão com ele. O sandbox não prova cobertura real.
- Não prometa tempo real: atualizar a tela não força atualização no banco.
- Cadastro manual e importação continuam disponíveis para dinheiro, instituições sem cobertura e falhas de histórico.
- Não há recursos de IA (D-73): contas, orçamento e relatórios são cálculo do próprio aplicativo.
- Projeção depende das premissas e nunca aparece como valor confirmado pelo banco.
- A proteção cobre exposição isolada do banco de dados e do storage. Não impede leitura por quem controla o backend autorizado.
- O aplicativo para iPhone e Android está em construção (D-55, D-87) e ainda não foi publicado em loja. PWA, voz, leitura de notificações, ingestão de e-mail e canais de mensagem são possibilidades sem decisão.

## Vocabulário

| Termo | Significado |
| --- | --- |
| Instituição | Banco, cooperativa, corretora ou instituição de pagamento. |
| Conexão | Autorização externa que permite obter dados; não equivale a uma única conta. |
| Conta | Registro local de conta bancária, carteira, dinheiro, investimento ou passivo. |
| Cartão | Produto de crédito com compras, limite e ciclo de fatura. |
| Lançamento | Movimento financeiro manual, importado ou sincronizado. |
| Previsto, pendente, efetivado, conciliado | Expectativa futura; informado pela origem e ainda não efetivado; confirmado pela origem ou pela pessoa; conferido com o extrato. |
| Consumo (competência) | Despesa na data da compra, com a política de parcelas explícita. |
| Caixa | Entradas e saídas de dinheiro nas datas em que ocorreram. |
| Livre para gastar | O que sobra até o próximo recebimento, sem reservas, contas previstas e faturas a pagar. |
| Patrimônio líquido | Ativos menos passivos, sem contar o mesmo item duas vezes. |
| Espaço, tenant | O conjunto de dados privado de uma única pessoa e a fronteira de isolamento dele (D-29). |
| Acerto | Despesa dividida ou valor entre pessoas, registrado só no espaço de quem usa (D-45). |
