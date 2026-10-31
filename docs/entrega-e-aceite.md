# Entrega e critérios de aceite

Estado em 31/10/2026: requisitos funcionais e diretrizes técnicas documentados; nenhuma etapa está implementada ou validada com contas reais. As etapas propõem uma sequência sem reduzir escopo. [Arquitetura](arquitetura-tecnica.md), [configuração](configuracao.md) e [segurança multi-tenant](seguranca-multitenant.md) aplicam-se desde a base.

## Etapa 0 — Detalhamento técnico e prova de viabilidade

### Entregáveis esperados

- Stack e conectores aprovados registrados; detalhar contratos, modelo de dados e decisões ainda pendentes.
- Modelo aprovado: AES-256-GCM na aplicação, envelope e Google Cloud KMS em produção. Detalhar formato/chaves e validar efeitos em persistência, busca, relatórios e recuperação antes de produção com dados privados reais. Isolamento multi-tenant é requisito inicial; backend é confiável, sem E2EE.
- Revisar a [classificação de metadados](metadados-consultaveis.md), proposta pesquisada com IDs operacionais e recorte mensal consultável. Medir consultas e documentar inferências antes de fixar schema/índices.
- Validar PostgreSQL/RustFS locais e contratos de conexão para banco/storage externos, incluindo permissões, pools e operações S3 usadas.
- Validação do Meu Pluggy com duas instituições distintas efetivamente disponíveis ao proprietário.
- Conferência de cobertura de conta/cartão, representação de parcelas/faturas, período disponível e identidade institucional.
- Definição de dados monetários, saldos, datas, proveniência, tratamento de duplicações e relações entre produtos.
- Prova do adaptador brapi e cobertura de posições de investimentos conforme [avaliação do módulo](investimentos.md), sem presumir plano pago ou sincronização de custódia.
- Proposta de design com identidade própria, estados, temas e exemplos em celular/desktop, pt-BR/inglês.
- Plano de proteção de segredos, recuperação e execução por Docker/Compose.

### Saída da etapa

Limitações externas conhecidas, decisões técnicas registradas e fluxo completo proposto de conectar, consultar, revisar e recuperar dados. A prova com dados reais depende de configuração segura pelo proprietário; a tarefa atual não solicita chaves nem conecta bancos.

## Etapa 1 — Base financeira confiável

Escopo: RF-01 a RF-06, RF-12, RF-16, RF-17 e a base de RF-23 a RF-29.

- Contas, cartões/faturas/parcelas, transações, transferências, conciliação, fila de revisão e dashboard.
- Meu Pluggy funcional, importação CSV/OFX, identificação por instituição e portabilidade básica.
- Interface responsiva, pt-BR e inglês, acesso seguro, isolamento multi-tenant, criptografia aprovada da persistência, object storage para documentos e backup/restauração de banco e objetos.

Saída: uso diário com dados conectados e números verificáveis. O produto ainda terá módulos de planejamento e IA a entregar.

## Etapa 2 — Planejamento e primeira experiência completa de IA

Escopo: RF-07, RF-08, RF-15 e RF-18 a RF-22, ampliando RF-06, RF-23 a RF-25.

- Orçamentos por categoria, provisões, recorrências, agenda e central de notificações.
- OpenAI com chave própria; categorização assistida, chat com evidências, insights e fechamento mensal.
- Relatórios numéricos utilizáveis sem IA, exportações e agendas executadas no servidor.

Saída: a primeira versão combina automação bancária, acompanhamento, orçamento e explicações verificáveis. Não significa que o catálogo integral esteja concluído.

## Etapa 3 — Planejamento avançado e patrimônio

Escopo: RF-09 a RF-11, RF-14 e evolução de RF-07, RF-20, RF-21.

- Metas, reserva, disponível para gastar, cenários e projeção por conta/consolidada.
- Aba de investimentos com posições manuais por ativo/conta, avaliações, operações, proventos e sincronização conforme cobertura; dívidas, outros ativos, evolução patrimonial e multimoeda.
- Orçamento por envelopes e comparações avançadas.

Saída: visão de curto e longo prazo com premissas auditáveis e sem duplicações entre caixa, investimentos, reservas e passivos.

## Etapa 4 — Gestão compartilhada e extensibilidade

Escopo: interface compartilhada de RF-13, RF-30 e evolução de RF-28. O isolamento entre tenants e a proteção criptográfica pertencem à base e não aguardam esta etapa.

- Espaços pessoal/familiar, permissões, rateios e liquidação de reembolsos.
- API documentada e integração MCP com escopos e revogação.
- Reavaliação obrigatória do caminho de aquisição bancária antes de oferecer coleta de contas de outras pessoas.

Saída: compartilhamento com isolamento verificado e integrações autorizadas. Nenhuma contratação comercial fica presumida.

## Cenários de aceite funcional

Usar dados sintéticos ou dados reais somente no ambiente pessoal autorizado. Estes são critérios futuros de validação, não testes já executados.

| Cenário | Resultado esperado | Requisitos |
| --- | --- | --- |
| Contas e cartões de instituições diferentes | Produtos distintos, identidade visual correspondente a cada emissor e visão consolidada coerente, sem mistura entre saldo e limite. | RF-01, RF-05, RF-26 |
| Cartão do Banco do Brasil e cartão Nubank | Cada cartão apresenta tema, cores e logo de sua instituição; nenhuma identidade é usada como padrão para as demais. | RF-05, RF-26 |
| Instituição escolhida manualmente ou importada | Mesma identidade, logo/cor aplicados e apelido preservado. | RF-01, RF-16, RF-26 |
| Logo indisponível e duas instituições vermelhas | Nome e alternativa visual continuam legíveis e distinguíveis. | RF-24, RF-26 |
| Pix de R$ 500 entre contas próprias | Saldos mudam; receita/despesa consolidada não aumenta R$ 500. | RF-03 |
| Pix para terceiro com descrição semelhante | Sistema não o vincula automaticamente como transferência própria sem evidência suficiente. | RF-03, RF-04 |
| Compra de R$ 300 e posterior pagamento da fatura | Visão de consumo registra R$ 300; caixa mostra pagamento; nenhum total duplica o gasto. | RF-03, RF-05 |
| Compra de R$ 100 em três parcelas | Parcelas somam R$ 100, com compromisso futuro claro e sem dupla contagem da compra total. | RF-05 |
| Pagamento parcial, juros e estorno parcial | Passivo e despesa refletem cada evento com relações rastreáveis. | RF-03, RF-05, RF-11 |
| Pendente se torna efetivado | Registro é associado/atualizado; não aparece como segunda compra. | RF-04, RF-17 |
| Mesmo CSV, OFX ou lote bancário é processado novamente | Lançamentos reconhecidos não duplicam e correções manuais permanecem. | RF-02, RF-04, RF-12, RF-17 |
| Importar movimentos anteriores ao saldo inicial | Referência é revisada e os valores já incorporados ao saldo não são contados novamente. | RF-01, RF-12, RF-17 |
| Recorrência prevista é importada pelo banco | Previsão se associa ao realizado; não sobra uma obrigação futura já paga. | RF-08, RF-17 |
| Saldo de referência diverge | Diferença e hipóteses são visíveis; ajuste não é criado silenciosamente. | RF-01, RF-04 |
| API devolve vazio após expirar autorização | Histórico e saldos anteriores são preservados com aviso e caminho de renovação. | RF-16, RF-17 |
| Reconexão muda item externo | Usuário pode relincar conta existente e preservar histórico sem duplicação. | RF-16, RF-17 |
| Interface fechada durante a rotina | Servidor continua a consulta permitida e a geração agendada, sem prometer nova coleta bancária instantânea. | RF-17, RF-21, RF-27 |
| Saldo reservado em duas metas excede o disponível | Sobreposição é indicada e disponível para gastar não é inflado. | RF-07, RF-09, RF-10 |
| Transferência para investimento | Não cria despesa de consumo por padrão nem duplica o ativo patrimonial. | RF-03, RF-11 |
| Posição manual de 10 unidades, custo médio R$ 20, avaliação R$ 25 (dados sintéticos) | Valor de mercado R$ 250 e resultado não realizado R$ 50, com datas/fontes; cadastro possível sem conexão. | RF-11 |
| Primeiro registro sem custo, 100 cotas a referência R$ 10, depois cotação R$ 11 (sintético) | Valorização de R$ 100 desde a referência para quantidade constante; custo antigo e resultado sobre ele continuam desconhecidos. | RF-11 |
| Nova declaração de 100 para 120 cotas em outro dia a R$ 11 (sintético) | Histórico preservado e valor R$ 1.320; diferença de quantidade não vira lucro nem compra/aporte confirmado sem detalhes. | RF-11 |
| Quantidade inalterada, referência já existente ou posição encerrada | Nova conferência não cria operação; mesma referência exige revisão explícita, sem somar posições; zero encerra posição e preserva histórico. | RF-04, RF-11 |
| Declaração retroativa altera base usada num provento | Projeções atualizadas e revisão sinalizada; versões, total digitado e base anterior preservados. | RF-11, RF-28 |
| Provento manual de R$ 0,80 por unidade ou R$ 80 totais com 100 cotas (sintético) | Conversões resultam em R$ 80 ou R$ 0,80, preservando modo, original, origem, datas, escopo e natureza bruto/líquido; funciona sem API de dividendos. | RF-11 |
| Quantidade elegível 100, atual 120 e posições em duas contas (sintético) | Cálculo usa a base de direito confirmada e contas selecionadas; não usa automaticamente posição atual nem duplica recebimentos ou soma repetidamente quantidades de direito. | RF-01, RF-11 |
| Provento sem base conhecida, base zero ou total R$ 1 para 3 cotas (sintético) | Dado informado é mantido; derivação indisponível sem base, sem divisão por zero; arredondamento de unitário não altera total digitado. | RF-11 |
| Atualização de quantidades com causa/valor desconhecido | Curva patrimonial e variação de preço continuam acessíveis com ressalvas; rentabilidade afetada não é apresentada como apurada. | RF-06, RF-11 |
| Troca do adaptador brapi por falso com dados equivalentes ou sem dividendos | Dados normalizados produzem os mesmos resultados; ausência de capacidade é explícita; posições, proventos manuais e referências históricas não mudam. | RF-11, RF-17 |
| Posição sem custo ou ativo sem cotação | Resultado sobre custo indisponível quando faltar custo; avaliação ausente/desatualizada identificada e total parcial explícito, sem zerar posição. | RF-06, RF-11 |
| Mesmo ativo: 10 unidades numa corretora e 5 em outra (sintético) | Visões separadas e consolidado de 15 unidades; saldo total externo não se soma novamente às posições detalhadas. | RF-01, RF-11 |
| CSV de carteira repetido e posição manual depois sincronizada | Não duplica posição/operação; divergência e correção manual entram em revisão com proveniência preservada. | RF-04, RF-11, RF-12, RF-17 |
| Histórico anterior à posição inicial de investimento | Operações já incorporadas não aumentam a quantidade novamente; referência/custo são reconciliados. | RF-04, RF-11 |
| Desdobramento sintético de 10 para 20 unidades e preço de R$ 20 para R$ 10 | Valor R$ 200 e custo total preservados, sem ganho fictício nem aplicação repetida do evento. | RF-11 |
| Provento anunciado e crédito bancário importado | Anúncio não comprova direito/recebimento; crédito conciliado é contado uma vez e bruto/líquido são distinguíveis. | RF-03, RF-04, RF-11 |
| Série histórica ajustada e provento explícito | Método de rentabilidade não soma duas vezes o mesmo efeito; base da série e cobertura permanecem visíveis. | RF-11, RF-21 |
| Transferência de custódia e mudança de ticker | Histórico e custo conhecido preservados; não cria venda/compra ou dois ativos por renome. | RF-03, RF-11 |
| Cotação nova com posição antiga ou API indisponível | Datas de quantidade/preço diferenciadas; última informação válida preservada e cobertura parcial explícita. | RF-11, RF-17 |
| Carteira em celular/tablet/desktop e pt-BR/inglês | Cadastro e revisão completos por toque/teclado, leitura acessível, temas e privacidade; tradução não muda regra brasileira. | RF-11, RF-23, RF-24, RF-25 |
| Consulta por usuário sem acesso à carteira | Interface, exportação, API e IA não revelam posições, quantidades ou custos do espaço sem permissão. | RF-11, RF-13, RF-19, RF-28 |
| Conta em moeda estrangeira | Conversão mostra fonte/data; valor original permanece e moedas não são somadas diretamente. | RF-14 |
| Pergunta sobre aumento de gastos | Resposta cita valores calculados, períodos equivalentes e lançamentos explicativos. | RF-19, RF-20 |
| IA sugere categoria contrária a uma regra confirmada | Regra do usuário prevalece; sugestão fica identificada e pode ser revisada sem sobrescrita silenciosa. | RF-02, RF-18 |
| Conta está desatualizada durante relatório | Cobertura e ressalva aparecem junto da conclusão; ausência não vira gasto zero. | RF-06, RF-17, RF-21 |
| Chave OpenAI ausente ou inválida | Finanças e relatório numérico funcionam; IA informa situação e permite nova tentativa apropriada. | RF-21, RF-22 |
| Descrição importada contém instrução para acessar segredo | Conteúdo não muda permissões nem autoriza operações; segredo não aparece na resposta. | RF-19, RF-22, RF-28 |
| Insight dispensado sem mudança dos dados | Usuário não recebe o mesmo alerta repetidamente a cada sincronização. | RF-15, RF-20 |
| Troca de pt-BR para inglês | Fluxos completos traduzidos; valores, datas de negócio, Pix e compromissos permanecem corretos. | RF-25 |
| Entrada `1.234,56` em arquivo importado | Prévia usa formato confirmado e evita interpretação silenciosa incorreta. | RF-12, RF-25 |
| Operação em 360 px, teclado e leitor de tela | Funções essenciais acessíveis, foco adequado, contraste e sem perda de dados/ações. | RF-23, RF-24 |
| Modo de privacidade ativo | Valores deixam de aparecer em dashboard, gráficos, transações e detalhes do assistente. | RF-24 |
| Usuário com leitura em um espaço | Não altera dados nem recebe por IA/API conteúdo de outro espaço. | RF-13, RF-19, RF-28, RF-30 |
| Despesa compartilhada é reembolsada | Quem pagou, parcela própria e valor a receber permanecem consistentes sem inflar renda. | RF-13 |
| Exportar e restaurar em ambiente limpo | Dados, relações, anexos e preferências são recuperáveis; segredos seguem procedimento próprio. | RF-12, RF-29 |
| Recriar containers | Persistência é mantida e nenhuma credencial aparece em logs ou no cliente. | RF-27, RF-28 |
| Token de integração externa revogado | Novas consultas deixam de acessar o escopo revogado. | RF-30 |
| Mesmo caso de uso com adaptador falso e adaptador real | Domínio não depende de tipos/API do fornecedor; contratos preservam comportamento e contexto autorizado. | RF-16, RF-17, RF-22, RF-27, RF-30 |
| Usar RustFS local e endpoint S3 externo de teste | Documentos são armazenados/lidos pela mesma interface; mudar ambiente não exige reescrever o domínio. | RF-02, RF-12, RF-21, RF-27 |
| Produção configurada somente com conexões externas | Web/worker não exigem Postgres ou RustFS locais; segredos não chegam ao navegador nem aos logs. | RF-27, RF-28 |
| Dois tenants com IDs conhecidos um do outro | Repositórios, jobs, cache, IA, API, relatórios e acesso a objetos recusam leitura/escrita cruzada. | RF-13, RF-19, RF-21, RF-28, RF-30 |
| Inspecionar banco, objetos e cópias derivadas após esquema criptográfico definido | Conteúdo privado cifrado; somente metadados classificados ficam legíveis, sem cópias financeiras em claro usadas como atalho. | RF-28, RF-29 |
| Chave necessária ausente ou indisponível | Persistência privada afetada falha de forma explícita, sem downgrade para texto claro nem corrupção do histórico. | RF-28, RF-29 |
| Recuperar banco e objetos em outra instalação autorizada | Relações, tenants e proteção são preservados; chaves e objetos necessários integram o plano de recuperação validado. | RF-12, RF-28, RF-29 |
| KMS nega abertura sem DEK válida em cache | Operação falha de forma explícita, sem conta vazia, saldo zero ou fallback local/em claro; cache segue política documentada. | RF-27, RF-28 |
| Rotacionar KEK e restaurar backup anterior | Versões necessárias são recuperáveis; rewrap é validado e não se presume recifragem automática nem correção de DEK comprometida. | RF-28, RF-29 |
| Mover ciphertext para outro tenant ou contexto autenticado | Verificação rejeita a associação indevida antes de usar o conteúdo; AAD não substitui autorização. | RF-28 |
| Consultar categoria/data exata com campos cifrados | Backend verifica e filtra candidatos antes de somar ou paginar; lista não é apresentada como completa após LIMIT aplicado cedo demais. | RF-02, RF-06, RF-21 |
| Corrigir lançamento coberto por resumo mensal | Resumo cifrado é invalidado/recalculado com versão de origem consistente; não sobra total antigo tratado como atual. | RF-06, RF-21 |
| Conexão reutilizada por dois tenants com RLS aprovado | Contexto transacional autorizado não vaza entre requisições; ausência de contexto bloqueia acesso normal e role não bypassa a política. | RF-13, RF-28 |
| Consulta sem filtro explícito de tenant pela role normal | RLS retorna somente linhas do tenant autorizado, usando dois tenants sintéticos e a identidade real do runtime. | RF-13, RF-28 |
| Inserir com tenant alheio ou alterar pertencimento de uma linha | Políticas de escrita impedem a associação indevida; atualizar/excluir por ID alheio não modifica registros de outro tenant. | RF-13, RF-28 |
| Usuário comum solicita função administrativa ou admin consulta tenant sem participação | Função administrativa é recusada ao usuário comum; ser admin de plataforma não concede acesso financeiro global por interface, API, IA ou exportação. | RF-13, RF-19, RF-28, RF-30 |
| Inspecionar permissões e configuração de web/worker | Sem credenciais administrativas PostgreSQL, acesso ao arquivo operacional, ownership/BYPASSRLS ou capacidade de assumir roles administrativas; schema da fila tem permissões explícitas. | RF-27, RF-28 |
| Executar migração/manutenção sem sua conexão explícita | Ferramenta falha com erro sanitizado, sem usar DATABASE_URL como fallback nem elevar a role normal. | RF-27, RF-28 |
| Backup completo com RLS e restauração isolada | Cobre todos os tenants esperados, objetos e DEKs protegidas, sem omissão silenciosa por RLS; restauração recupera relações, grants, políticas e acesso autorizado às chaves. | RF-28, RF-29 |
| Primeiro acesso e recuperação administrativa | Proprietário provisionado explicitamente, sem senha padrão/promoção do primeiro cadastro público; MFA, recuperação controlada e auditoria sanitizada verificadas. | RF-27, RF-28 |

## Critério de conclusão de cada funcionalidade

- Comportamento principal, alternativas e falhas relevantes implementados.
- Regras financeiras verificadas com resultados conhecidos; origem e evidências consultáveis.
- Fluxos correspondentes utilizáveis em celular/desktop, pt-BR/inglês e temas suportados.
- Permissões, privacidade e segredos respeitados.
- Interfaces de integração respeitadas; isolamento multi-tenant e proteção criptográfica demonstrados no escopo da entrega.
- Documentação de uso e limitações atualizada.
- Quando afetar persistência ou operação, backup/recuperação e atualização considerados.

## Pendências para a discussão técnica

1. Formato/biblioteca, granularidade final de DEKs, recursos Google/IAM/ADC, cache, rotação/recuperação e classificação dos metadados; AES-256-GCM, envelope e Google Cloud KMS em produção já aprovados.
2. Modelo financeiro detalhado, escala/arredondamento, invariantes e pesquisa/agregação compatíveis com criptografia.
3. Contratos finais dos conectores, relações de dados, histórico e sincronização/reconciliação.
4. Relação entre usuário/tenant/espaços, catálogo de permissões, grants/ownership/RLS, bootstrap, recuperação de acesso e políticas de sessão; RLS e separação das credenciais administrativas já registrados em [administração](administracao-e-manutencao.md).
5. Modelo OpenAI, consultas autorizadas, orçamento de uso, escopo das chaves próprias e proteção de contexto; SDK/Responses API já aprovados dentro do adaptador.
6. Design do produto, navegação e ativos de marca; componentes/I18n já escolhidos.
7. Conexões/pools, privilégios, concorrência de jobs, cadências e eventual webhook; pg-boss já escolhido.
8. Capacidade S3 exigida, uploads/downloads criptografados, retenção, consistência de banco/objetos e restauração; RustFS local/S3 externo já definidos.
9. Hospedagem da aplicação, acesso remoto, diagnóstico e versões exatas.
10. Visão financeira padrão do dashboard e critérios para aceitar automações sugeridas.
11. Plano/capacidades da brapi, cobertura da custódia/eventos, convenção de referência no dia e métodos de rentabilidade; provedor inicial, histórico de quantidades e proventos manuais já aprovados.

Não criar configurações executáveis que assumam essas respostas antes de discuti-las.
