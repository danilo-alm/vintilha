> **Atualização de 02/11/2026 (D-36):** a política passou a ser mais simples: somente valores financeiros são cifrados; datas, categorias e demais metadados ficam legíveis. As classificações abaixo permanecem como registro histórico.

# Metadados consultáveis e pesquisa sobre dados cifrados

Atualização em 02/11/2026: o [mapa físico efetivamente implementado](fundacao-persistente.md#mapeamento-físico-da-primeira-entrega) cobre contas e identidade. O usuário aprovou [e-mail de cadastro legível](classificacao-autenticacao.md), como exceção específica de autenticação; e-mails que integrem conteúdo financeiro continuam privados. Não há novos índices/meses/valores financeiros legíveis. O restante desta política continua válido e não autoriza colunas adicionais por inferência.

Pesquisa iniciada em **31/10/2026**; classificação aprovada pelo usuário em **02/11/2026** (D-34). Estado: **política de metadados aprovada; schema, índices e migrações ainda não implementados**. A aprovação cobre os grupos e limites descritos abaixo, não autoriza campos adicionais em claro. Google Cloud KMS e criptografia por envelope também são decisões aprovadas.

## Lista aprovada de metadados consultáveis

Em 01/11/2026 o usuário reconheceu que metadados necessários ficarão expostos e pediu para ver a lista. Em 02/11/2026 aprovou expressamente esta classificação e seus grupos. O Grupo A é a base operacional consultável; no Grupo B, o mês/ano do evento financeiro de referência é permitido, enquanto os demais campos seguem as condições registradas na tabela; o Grupo C permanece cifrado. A implementação física deve mapear cada coluna a esta política e sua finalidade antes de persistir dados reais. Esse mapeamento não autoriza acrescentar outros campos legíveis.

| Metadados consultáveis aprovados — base operacional | O que revela | O que permanece protegido |
| --- | --- | --- |
| IDs aleatórios de usuário/tenant/registro e relações mínimas necessárias entre conta, lançamento, lote e objeto | Existência, contagens e relações, inclusive agrupamentos financeiros | Nomes, números de conta, instituição/produto e conteúdo financeiro |
| Versão, formato, estados de processamento e horários **técnicos** necessários | Atividade, alterações e falhas; estado técnico não pode ser nome disfarçado de categoria/gasto | Datas financeiras exatas, natureza e conteúdo do movimento |
| Mês/ano do evento financeiro de referência | Volume por mês; não revela dia/horário exato | Dia/horário, valores e descrições |
| Identificador/versão de chave, nonce, tag, DEK protegida e localizador opaco de objeto | Estrutura criptográfica e existência/tamanho cifrado de arquivos | DEK em claro, KEK, nomes originais e conteúdo dos arquivos |
| Estado operacional de job/importação/conexão, provedor, tentativas e correlação mínima | Saúde, frequência de atividade e uso de um provedor como Pluggy | Tokens, segredos, payloads, bancos vinculados e dados de contas/lançamentos |

A administração verá somente a parte operacional estritamente necessária, conforme D-31; metadado legível no banco não significa automaticamente campo visível ao admin. Cadastro/autenticação exige classificação própria, ainda pendente, inclusive lookup de login, e-mail, nome, sessão e tokens. Valores, saldos, descrições, favorecidos, categorias/tags legíveis, carteira, vínculos com ativos e agregados continuam cifrados.

O restante deste documento detalha os grupos aprovados e a exposição correspondente. Interfaces e gráficos com dados sintéticos podem continuar enquanto o formato criptográfico é fechado.

## Objetivo e critérios

Permitir localizar registros por tenant, operar integrações e limitar o conjunto que o backend precisa abrir, mantendo conteúdo financeiro e pessoal cifrado. Cada metadado precisa de finalidade, exposição conhecida e escopo de acesso.

“Consultável” significa legível pelo PostgreSQL sem chamar o KMS. Não significa público, anônimo ou livre de inferências. Banco/storage vazados ainda revelam seus metadados, relações e tamanhos.

Critérios da política aprovada: isolamento verificável; índices úteis às consultas reais; minimização de conteúdo privado; reprocessamento seguro; recuperação; custo de manter índices e possibilidade de revisar a classificação se medições futuras justificarem uma mudança.

## Grupo A — consultável como base operacional aprovada

| Dados propostos | Finalidade | Informação que permanece exposta |
| --- | --- | --- |
| IDs internos aleatórios: tenant, usuário/ator, espaço e registro | Escopo de acesso, identificação e associações. | Existência, contagem e relações entre identidades opacas. Não usar CPF/e-mail como PK. |
| FKs opacas necessárias: conta, cartão, conexão local, lote, documento e entidade-pai | Filtrar por conta e navegar relações sem abrir todo o histórico. | Agrupamentos e topologia financeira; opacidade não é anonimato. |
| Tipo técnico de entidade e estado operacional estritamente necessário | Roteamento, fila de revisão, importação e ciclo de vida. | Existência de certos recursos e pendências. Não incluir natureza íntima de gasto no estado. |
| Versão do registro, formato/schema, IDs/versões de chave e envelope | Concorrência, migração, seleção de chave e recuperação. | Estrutura e evolução do sistema. Nunca a chave de dados em claro. |
| Nonce, tag e DEK protegida | Verificação e abertura autorizada do envelope. | Material auxiliar do esquema; é próprio ser armazenado junto ao ciphertext, sem a KEK. |
| Horários de criação/atualização técnica, sincronização e exclusão lógica | Reconciliação operacional, incremental e retenção. | Ritmo de uso/importação. Não confundir com data da compra e não copiar datas financeiras para esses campos. |
| Jobs: estado, próxima execução, tentativas, lease e correlação opaca | Agendamento e recuperação de falhas. | Quando o sistema trabalha; uma execução relacionada a vencimento pode revelar periodicidade. Minimizar sua precisão e retenção quando possível. |
| Localizador opaco do objeto, tamanho cifrado e estado de upload | Acesso ao documento, cotas e limpeza de órfãos. | Existência e tamanho aproximado dos arquivos; não incluir título, nome do usuário ou descrição na chave do objeto. |

Usar somente as FKs e estados necessários ao fluxo. Campos técnicos não podem funcionar como cópia disfarçada do payload: tipos como “tratamento médico”, nomes de banco e sinais de dívida pessoal não são metadados operacionais neutros.

## Grupo B — metadados de desempenho e limites aprovados

| Metadado | Recomendação | Motivo e custo de privacidade |
| --- | --- | --- |
| Mês de referência financeira | Coluna mensal permitida para o evento de referência, conforme a visão do domínio. | Restringe consultas mensais; revela distribuição e volume de eventos por mês. |
| Mês de outros eventos, como vencimento/caixa | Adicionar apenas se uma consulta real justificar. | Pode evitar varredura ampla; cada coluna extra revela mais sobre compromissos e ciclos. |
| Categoria/tag por ID | Fora da base inicial; avaliar depois de medir. | Ajuda filtro, mas expõe recorrência e pode revelar semântica por associação com categorias padrão públicas. |
| Moeda/tipo de produto/instituição vinculados ao tenant | Não manter em claro apenas por serem enums ou códigos. | Podem revelar conta estrangeira, dívida ou relacionamento com banco. Propor exceção específica se necessária. |

A política aprovada permite **mês/ano consultável para o evento financeiro de referência e mantém dia/horário financeiros cifrados**, além do grupo A mínimo. A data exata de compra, pagamento, posição e provento permanece no payload. Outros meses só podem ser adicionados quando uma consulta real justificar; categoria/tag por ID fica fora da base inicial; moeda/tipo de produto/instituição não ficam em claro apenas por serem códigos ou enums.

Cada coluna mensal deve dizer de qual evento deriva. Compra, competência de parcela, pagamento, negociação e liquidação não são a mesma data. Não preencher “mês atual” quando uma data for desconhecida nem usar um mês como prova de efetivação.

## Grupo C — conteúdo que deve continuar cifrado

- Valores, saldos, limites, quantidades, preços médios/custos e resultados pessoais; sinal de receita/despesa quando parte do conteúdo financeiro.
- Descrição bancária, estabelecimento, favorecido, histórico livre, nomes/apelidos, categorias e tags legíveis, notas e conteúdo de regras privadas.
- CPF, e-mail pessoal, número de conta, agência, chave Pix, final de cartão e identificadores externos que possam ligar o tenant a terceiros.
- Credenciais/tokens persistidos, documentos de origem e payloads completos recebidos das integrações.
- Datas financeiras exatas; horários de tarefas são exceção operacional explícita, não motivo para expor todas as datas.
- Posições privadas e relação com ticker/ISIN. O catálogo público e suas cotações podem ficar legíveis; a ligação com a carteira revela o que o usuário possui.
- Conteúdo de anexos, PDFs, nome original, MIME real quando sensível, conversas e evidências privadas da IA.
- Totais/resumos mensais e resultados de relatórios. Materializar para performance não autoriza manter agregados financeiros em claro.

Autenticação exige classificação própria: não presumir que o adapter Better Auth cifra e-mails, nomes, tokens ou sessões automaticamente. Definir proteção e lookup de identidade antes de produção. Senhas usam hash de senha apropriado e nunca são armazenadas reversivelmente como atalho.

## Lookup por igualdade sem expor o original

Para deduplicação/associação de identificadores externos, avaliar índices de igualdade com chave, separados por tenant, propósito e versão. Uma candidata é HMAC-SHA-256 com chave de índice independente e protegida pelo esquema de chaves.

Esse token permite procurar candidatos sem salvar o identificador externo original em claro. Não usar SHA-256 simples de CPF, e-mail, descrição ou valor; entradas previsíveis admitem teste por dicionário. Um índice com chave ainda revela igualdade/frequência no seu escopo e exige análise de vazamento, normalização, colisões e rotação.

Não adotar indexação de todos os campos, nomes ou palavras. Não habilitar busca semântica, vetorial ou full-text do conteúdo privado como consequência deste estudo. Conferir candidatos após decifrar e resolver mudança de IDs externos em reconexões, sem assumir identidade só pelo token.

O uso de índices derivados com chave tem precedentes em projetos de busca sobre dados cifrados. A referência não seleciona CipherSweet nem uma biblioteca para a stack TypeScript. [CipherSweet: blind indexes](https://ciphersweet.paragonie.com/internals/blind-index)

## Índices PostgreSQL candidatos

Exemplos conceituais para medir com dados sintéticos e planos de execução; não são migrações aprovadas:

- `(tenant_id, id)` para identidade e base de relacionamentos privados.
- `(tenant_id, account_id, period_month, id)` para consultar uma conta por mês, caso o grupo B seja adotado.
- `(tenant_id, period_month, id)` para consolidado mensal, se o índice anterior não atender ao acesso sem conta.
- Índice de estado/prazo dos jobs conforme a implementação pg-boss, sem duplicar seus índices por inferência.
- Restrição de identidade/lookup e FKs compostas com tenant para impedir vínculos cruzados, conforme contrato de cada entidade.

Tenant como prefixo favorece os acessos escopados com igualdade; os demais campos dependem dos predicados e ordenação reais. Índices compostos precisam ser avaliados, não adicionados em todas as combinações. [PostgreSQL: índices multicoluna](https://www.postgresql.org/docs/current/indexes-multicolumn.html)

## Exemplos de execução

### Gastos em uma categoria durante um mês

Se o mês for adotado como consultável, PostgreSQL seleciona registros do tenant e mês, opcionalmente da conta. Backend abre os candidatos, aplica categoria/data exata e natureza da visão financeira, e soma com decimal.js. Resposta inclui cobertura e registros usados.

### Dashboard recorrente

Worker produz resumos mensais por tenant, protegidos como outros dados privados. IDs/período/versão de origem podem localizar o resumo; totais e detalhes continuam cifrados. Correção de lançamento invalida ou recalcula os resumos dependentes, com consistência/versionamento definidos.

### Ordem e paginação

Ordenar por valor, data exata, estabelecimento ou outro campo cifrado exige processamento do conjunto candidato ou outra estratégia explicitamente avaliada. Não aplicar `LIMIT/OFFSET` antes do filtro privado e apresentar o resultado como completo. Cursor/filtro deve ter contexto e permissão verificados.

### Investimentos

Selecionar posições de uma conta usa IDs internos; ticker, quantidade e custo são abertos no backend. Preços públicos podem ser reutilizados sem associar uma carteira privada em claro ao catálogo público. Proventos e histórico seguem as mesmas regras de referência por data e não são reconstruídos a partir de um mês incompleto.

## RLS, um único administrador e limites

RLS não é desenhado para impedir o proprietário/superusuário de administrar o banco. Sua utilidade é adicionar uma barreira a consultas sem escopo correto entre tenants. Um único administrador de plataforma não elimina o risco de erro de autorização, API ou job.

Decisão aprovada pelo usuário: manter RLS como defesa complementar, usando roles de execução sem BYPASSRLS e contexto de tenant estabelecido pelo servidor após autorização. Testar ausência de contexto, troca de conexão e transações com pool; contexto não pode vazar de uma requisição para outra. Administração e migrações usam caminho separado. A classificação aprovada nesta página é uma política distinta; RLS não altera o que pode ficar legível.

Better Auth não produz automaticamente o contexto `auth.uid()` do Supabase para uma conexão Drizzle. Políticas/contexto precisam de desenho próprio; detalhes ainda pendentes. RLS não contém controle total do backend capaz de escolher seu contexto e suas credenciais. [PostgreSQL: row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)

## Implementação e validação do schema físico

- Revisar o vazamento de cada coluna isolada e por joins, incluindo categorias padrão, catálogo de ativos, jobs, logs e nomes de objetos.
- Testar duas bases/tenants com IDs conhecidos e verificar FKs, filtros, caches, índices de lookup e resumos.
- Medir consultas mensais/anuais, fila de revisão, ordenação e exportação com volumes sintéticos representativos; registrar candidatos lidos, tempo e memória. Nenhuma performance foi medida nesta pesquisa.
- Autenticar contexto relevante e conferir metadados com o payload ao decifrar. Cifra autenticada não garante completude contra exclusão de linhas pelo administrador do banco.
- Mapear a classificação aprovada e sua finalidade nas migrações; qualquer nova coluna consultável fora desta política exige revisão explícita, sem copiar payload para resolver um gargalo silenciosamente.

## Fontes e interpretação

Além das referências acima: [OWASP multi-tenant](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) orienta escopo de dados/objetos e controles por tenant; [Google KMS AAD](https://docs.cloud.google.com/kms/docs/additional-authenticated-data) orienta vinculação autenticada de contexto. A seleção de campos e do mês como recorte é uma política específica do tracker, aprovada pelo usuário, sem alegação de anonimização ou benchmark de terceiros.
