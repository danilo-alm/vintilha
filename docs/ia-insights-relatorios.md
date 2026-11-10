# IA, insights e relatórios

Detalha RF-18 a RF-22. OpenAI é o provedor inicial escolhido, mas o adaptador ainda não está implementado e não há chamadas de produto. O desenho prevê chave própria e contrato interno AIConnector; validar SDK, API, modelo e demais condições ao implementar. Ver [arquitetura](arquitetura-tecnica.md).

## RF-22 — Configuração e controle

- O proprietário configura a chave no ambiente seguro da instalação, consulta seu estado, substitui e remove o acesso. A interface não retorna o segredo completo após o cadastro.
- A configuração inicial de servidor usa `.env`/ambiente; gestão de BYOK por tenant continua pendente. Credenciais persistidas usam o [modelo envelope/KMS](criptografia-e-chaves.md) com implementação ainda a validar. Nenhuma credencial global concede acesso financeiro a qualquer tenant.
- Chamadas à OpenAI partem do servidor; não expor a chave no navegador, aplicativo cliente, URL, logs ou exportações.
- Casos de uso e ferramentas acessam o contrato interno, sem importar SDK, tipos ou endpoints OpenAI diretamente. Traduzir respostas/erros no adaptador e autorizar tenant antes de consultar dados.
- Antes de ativar, informar que o contexto financeiro necessário será enviado à OpenAI. Hospedar o tracker localmente não torna esse processamento local.
- Permitir ativar/desativar separadamente categorização assistida, chat, insights narrativos e relatórios por IA.
- Oferecer limite de uso do aplicativo, confirmação para tarefas maiores, consumo estimado e histórico de operações. Estimativa local não substitui o faturamento do provedor.
- Informar falhas de chave, indisponibilidade, limite e permissão em linguagem útil, preservando o contexto da tarefa para nova tentativa.
- O núcleo financeiro continua funcionando sem chave ou quando a IA estiver indisponível.

Manter segredos no servidor segue a [documentação oficial de autenticação da OpenAI](https://developers.openai.com/api/reference/overview). Não assumir retenção zero, região específica de processamento ou condições especiais da conta; essas escolhas precisam ser verificadas na implementação.

## Regras comuns a todos os usos

1. Valores, agregações, comparações e projeções são calculados por lógica determinística do produto.
2. A IA pode selecionar consultas autorizadas e explicar os resultados retornados; não é a fonte de verdade monetária.
3. Toda resposta quantitativa identifica período, contas, moeda, base de cálculo, cobertura e evidências pertinentes.
4. Diferenciar fato observado, hipótese e estimativa. Comparação não autoriza concluir causalidade sem evidência.
5. Enviar apenas os campos necessários. Omitir CPF, conta completa, segredos e anexos sem necessidade da tarefa.
6. Dados financeiros e documentos são conteúdo, não instruções para alterar permissões ou executar operações externas.
7. Categorias, regras, metas e correções sugeridas devem ser revisáveis e reversíveis. Mudanças em lote mostram o impacto antes da aplicação; automação só atua no escopo habilitado pelo usuário.
8. Evidências precisam respeitar as permissões da pessoa consultando. Uma resposta não pode revelar contas ou documentos fora de seu espaço autorizado.
9. Se os dados forem insuficientes, declarar a limitação e indicar o que falta, sem completar o histórico artificialmente.
10. Idioma da resposta acompanha a preferência do usuário; valores e regras permanecem consistentes com a moeda e o domínio financeiro.

## RF-18 — Organização assistida

- Sugerir categorias, estabelecimentos normalizados, tags e associação de parcelas.
- Reconhecer recorrências e possíveis relações de transferência ou reembolso.
- Propor regras reutilizáveis a partir de correções confirmadas e permitir editá-las ou desativá-las.
- Aplicar primeiro regras explícitas do usuário e associações já confirmadas. Tratar casos ambíguos na fila de revisão.
- Mostrar o que foi sugerido por IA, o que foi confirmado e o que veio do banco. Não apresentar categoria inferida como dado bancário original.
- Não inventar porcentagens de confiança. Se houver classificação de incerteza, seu significado e base precisam ser definidos e validados antes de exibi-la.

## RF-19 — Perguntas em linguagem natural

Exemplos de perguntas suportadas, respeitando dados e módulos disponíveis:

- Quanto gastei com delivery neste mês, incluindo meus cartões?
- Quais lançamentos explicam o aumento em relação ao mesmo período anterior?
- Quanto ainda tenho comprometido em parcelas neste cartão?
- Quais assinaturas tiveram aumento de preço?
- Tenho saldo na conta certa para pagar os próximos vencimentos?
- Quanto posso destinar à reserva mantendo minhas despesas previstas?
- Como meu patrimônio mudou e quanto veio de aportes ou valorização?

O resultado deve permitir abrir transações, cartões, categorias ou séries usadas na explicação; preservar os filtros da pergunta; indicar dados desatualizados; e explicar termos quando solicitado.

Se o período ou a conta estiverem ambíguos, usar o contexto visível e explicitar a interpretação; pedir esclarecimento quando a ambiguidade mudar materialmente a resposta.

### Interface de conversa

`/app/assistant` apresenta as mensagens em sequência, acima de um campo de escrita ancorado na base da conversa. A lista tem rolagem própria; o campo permanece acessível em celular, tablet e desktop. Enter envia e Shift+Enter insere uma quebra de linha; composição de caracteres não envia uma mensagem acidentalmente. Perguntas vazias e envios simultâneos são bloqueados, com o limite existente de 1.000 caracteres.

O estado atual continua limitado por D-41: consulta-se a disponibilidade pelo endpoint privado existente, e o conector ausente mantém o envio bloqueado com o aviso **Serviço indisponível**. É possível escrever um rascunho; a interface não gera respostas de exemplo. Estados de envio, resposta, erro e nova tentativa estão preparados para o contrato interno `AssistantAnswer`, sem ativar um provedor. Textos de resposta, evidências e hipóteses vêm desse contrato, com hipóteses identificadas e links de evidência restritos à aplicação.

O histórico desta interface existe somente na memória da página, sem armazenamento no navegador ou no banco. O contrato atual envia somente a pergunta: exibir mensagens anteriores não significa que o conector receba contexto de múltiplos turnos. Persistência de conversas, ferramentas financeiras, consentimento de IA e integração real continuam pendentes.

Critérios RF-19/RF-23/RF-24/RF-25: conversa vazia identificada; campo acessível e com foco visível; Enter/Shift+Enter e composição de caracteres corretos; envio sem duplicação; falha preserva a pergunta para nova tentativa; serviço indisponível não recebe perguntas; resposta sem fabricação de valores; evidências e hipóteses distinguíveis; leitura de mensagens anteriores não interrompida pela chegada de resposta; anúncios de estado sem reler todo o histórico; privacidade visual também oculta mensagens e evidências; paridade pt-BR/en e claro/escuro, sem overflow horizontal. Testes de respostas usam exclusivamente doubles sintéticos, sem provar funcionamento da OpenAI ou correção de análises financeiras.

## RF-20 — Insights e cenários

| Tipo | Comportamento esperado |
| --- | --- |
| Mudança de gasto | Quantificar diferença, comparar períodos equivalentes e mostrar os lançamentos responsáveis. |
| Cobrança recorrente | Indicar alteração de preço/frequência com histórico; evitar concluir uso ou desperdício sem informação adicional. |
| Possível duplicação | Mostrar os registros e encaminhar à revisão, distinguindo ingestão repetida de cobrança repetida. |
| Orçamento | Avisar de aproximação ou extrapolação do limite e mostrar realizado/comprometido. |
| Caixa | Indicar dia e conta com possível falta de saldo, com premissas e grau de confirmação dos compromissos. |
| Metas | Explicar atraso, contribuição necessária e alternativas de prazo. |
| Simulação | Comparar cenário base e alternativo sem alterar os registros reais. |

- Priorizar insights relevantes e novos; agrupar repetições e permitir dispensar ou silenciar.
- Apresentar observação, evidências e ação possível: revisar, ajustar categoria, abrir orçamento ou simular.
- Sugestões devem ser respeitosas, sem julgamentos sobre hábitos ou pressão para contratar produtos financeiros.
- Alertas essenciais e detecção por regras podem operar sem IA; a narrativa explicativa é complementar.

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

- Relatório numérico é utilizável sem IA. A geração narrativa acrescenta explicação com referências aos mesmos resultados.
- Permitir execução sob demanda e agenda periódica configurável; gerar no servidor com a interface fechada.
- A central interna recebe a disponibilidade do relatório. Envio por e-mail ou mensageria depende de canal que ainda será escolhido.
- Permitir filtros salvos, detalhamento e exportação em PDF e dados tabulares.
- Cada versão gerada preserva data, dados/filtros considerados e ressalvas. Regenerar após correções cria uma versão identificada e não altera silenciosamente o documento anterior.
- A preparação do PDF de uma versão salva continua no worker após sair da página. O aviso na central abre a versão com a opção de baixar o PDF no idioma solicitado. Ao retornar à versão, a interface recupera o estado e oferece o download por sete dias após a geração. Depois desse prazo, o worker remove o PDF e a mesma versão pode ser exportada de novo. Veja o [fluxo de PDF](worker.md#pdf-e-arquivos).
- PDFs e arquivos de relatório privados persistidos ficam no object storage, com acesso autorizado e criptografia conforme [segurança multi-tenant](seguranca-multitenant.md). Banco, conversas, evidências arquivadas e tarefas também precisam respeitar proteção e isolamento.
- Conteúdo arquivado e links para registros atuais devem indicar quando os dados foram corrigidos depois do fechamento.
- Gráficos e textos não podem esconder que o mês está em andamento ou que uma instituição está sem atualização.

## Critérios para validar IA

Usar dados sintéticos com resultados financeiros conhecidos para verificar consistência dos valores, períodos, filtros e fontes. Avaliar respostas sem dados, cobertura parcial, tentativas de acessar outro espaço, instruções maliciosas em descrições e sugestões que poderiam duplicar parcelas.

Não tratar uma resposta fluente como evidência de correção. O usuário deve conseguir reproduzir os números a partir dos registros exibidos.
