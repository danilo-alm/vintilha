# Cenários reutilizáveis do espaço de teste

> **Registro histórico:** o seletor de cenários e a rota `/api/sandbox/scenarios` foram removidos em 02/11/2026 a pedido do usuário. Estes exemplos não são carregados pelo aplicativo atual.

Estado em 01/11/2026: há três conjuntos fictícios prontos e uma opção de espaço vazio. Eles ampliam a exploração dos fluxos locais de contas, lançamentos, categorias, tags, transferências, filtros e gráficos calculados. Não representam extratos bancários, saldos, cartões, conciliação ou cobertura completa do histórico.

## Como usar

Inicie o aplicativo local com `VINTILHA_SANDBOX_ENABLED=true` e abra `/`. Em **Cenários prontos para explorar**, escolha um conjunto. No espaço ativo, a mesma seleção fica na visão geral `/sandbox`; selecionar novamente o mesmo conjunto o repõe ao estado original. A opção **Espaço vazio** inicia um espaço sem registros para cadastro manual.

Carregar outro conjunto substitui o espaço temporário inteiro, inclusive alterações feitas depois da carga. A interface pede confirmação quando há um espaço ativo. Se a criação falhar, o espaço anterior permanece. Os exemplos não são persistidos: o espaço expira em até duas horas e reiniciar o processo pode descartá-lo. Recarregar um cenário cria novos IDs, mas repõe a mesma estrutura e os mesmos valores; as datas acompanham o mês da carga.

| Cenário                | O que explorar                                                                                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rotina de dois meses   | Três contas de instituições distintas, receitas e despesas em dois meses anteriores ao atual, categorias, tag, transferência própria e despesa pendente. Abrir os gráficos e as evidências mostra os mesmos movimentos calculados pelos casos de uso. |
| Transferências e datas | Duas contas, transferência cujas pontas têm datas diferentes, lançamento efetivado e transferência pendente. Filtros por data ou conta mostram pontas dentro e fora do recorte sem criar receita ou despesa.                                          |
| Categorias e filtros   | Contas bancária e dinheiro, categorias hierárquicas, tag, movimento sem categoria e pendência para experimentar busca e filtros.                                                                                                                      |
| Espaço vazio           | Nenhum registro pré-carregado.                                                                                                                                                                                                                        |

Os nomes e descrições incluem “Exemplo”, são inventados e permanecem como conteúdo dos registros ao trocar o idioma. Textos da interface têm cobertura pt-BR/en. Nenhuma instituição recebe prioridade de integração ou conexão a partir destes exemplos.

## Fronteiras e critérios de aceite

- O endpoint `/api/sandbox/scenarios` exige origem local aceita pelo sandbox, é recusado em produção e aceita somente os IDs de cenário catalogados. O cookie opaco continua `HttpOnly` e `SameSite=Strict`.
- A carga usa os casos de uso autorizados de contas e lançamentos. A construção ocorre num novo espaço isolado; falhas encerram apenas esse novo espaço e não publicam dados parciais no espaço anterior.
- Cenários carregados aparecem nas páginas funcionais e seus totais/gráficos/evidências são calculados a partir dos lançamentos criados. Transferências próprias ficam fora de receitas e despesas; pendências não entram nos totais efetivados.
- Trocar, repor ou esvaziar o cenário exige ação explícita e confirmação de descarte quando existe um espaço ativo. A navegação completa após a troca limpa filtros e estado de apresentação da sessão anterior.
- Esta entrega não muda o estado das etapas de identidade, persistência cifrada, RLS, saldo inicial, cartão ou integrações. Os critérios acima descrevem o comportamento esperado da implementação; não houve nova execução de testes nesta alteração.
