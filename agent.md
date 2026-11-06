# Contrato funcional do Vintilha

Implementação em **05/11/2026**, autorizada pelo usuário: [worker independente](docs/worker.md) com pg-boss, relatórios agendados, atualização de notificações e PDFs Chromium cifrados no storage. Web/worker reutilizam os casos de uso com autorização por tenant/finalidade, sem sessão persistida. As páginas deixam de disparar essas rotinas. Continua somente desenvolvimento sintético; conectores externos e produção privada não são liberados.

Complemento operacional de 02/11/2026: corrigida a lacuna do Compose somente web. O [ambiente de desenvolvimento](docs/ambiente-desenvolvimento.md) inclui PostgreSQL e RustFS locais persistentes, com roles/migrations/bucket preparados em processos separados da web. Produção continua com banco/storage externos, como Supabase, sem implantação ou recursos externos criados neste ciclo. Fluxos financeiros restantes e proteção/recuperação de produção continuam pendentes.

**Estado atual — 02/11/2026:** a [fundação persistente](docs/fundacao-persistente.md) implementa login/sessão/MFA, titularidade exclusiva e contas PostgreSQL cifradas com RLS. O e-mail de cadastro é legível por autorização expressa. O produto e o aceite de produção continuam incompletos. A pedido do usuário, as rotas `/demo`, `/sandbox` e `/api/sandbox`, os fixtures e a interface sintética foram removidos; os documentos e testes dos protótipos são apenas históricos.

**Registro histórico de 31/10/2026 a 02/11/2026:** a fundação visual e o ciclo local sintético de contas/lançamentos foram implementados como protótipos. Suas rotas, fixtures e interface foram removidas a pedido do usuário em 02/11/2026; os documentos citados registram o escopo e evidências anteriores, não a aplicação atual. A fatia persistente e seu estado estão descritos na [fundação persistente](docs/fundacao-persistente.md).

Atualização em 02/11/2026: a [análise comparativa](docs/analise-comparativa-financas-pessoais.md) de Maybe, Actual, Firefly III e ezBookkeeping resultou em [melhorias locais](docs/melhorias-comparativo.md): consultas rápidas, classificação na lista e CSV do recorte. A categorização em lote foi removida a pedido do usuário; continua como requisito RF-02 futuro, sem implementação atual. Tudo o que permanece entregue é sintético/em memória. Importação, portabilidade integral, saldo, módulos dependentes e proteção de produção continuam pendentes; D-01 a D-34 são preservadas.

Atualização em 02/11/2026: a [landing pública](docs/landing-publica.md) em `/` apresenta o produto, com capturas reais de um tenant inteiramente fictício. CTAs são decididos no servidor: visitante entra em `/login`; sessão autorizada abre `/app`, a visão geral. Cadastro permanece fechado e o hero não expõe saldos ou métricas financeiras. Não altera o aceite de produção nem os controles privados.

Redesign da landing em 04/11/2026, solicitado pelo usuário: mensagem organizada pelas perguntas do produto, provas pela interface real, proteção e limites lado a lado e FAQ. Novas capturas sintéticas em alta densidade (2×/3×), para corrigir imagens borradas, cobrem celular/tablet/desktop, pt-BR/en e claro/escuro; o hero mostra a visão geral com valores ocultos, sem métricas financeiras. Animações de rolagem atingem só elementos secundários, uma vez, e respeitam movimento reduzido. Preservam-se o beta fechado, os destinos autorizados no servidor e D-41, sem ativar serviços externos ou liberar dados reais. Pesquisa, critérios e verificações em [landing pública](docs/landing-publica.md).

Em 04/11/2026, o [painel administrativo](docs/painel-administrativo.md) acrescentou edição e exclusão definitiva de contas, encerramento de sessões, verificação das integrações, auditoria consultável e checklist de prontidão, sem acesso financeiro.

Implementação administrativa em 02/11/2026: `/admin` e `/admin/users`, provisionamento operacional do proprietário, gestão de contas de acesso, auditoria sanitizada e troca obrigatória em `/change-password`. Somente desenvolvimento sintético; limites e operação em [administração](docs/administracao-e-manutencao.md).

Redesign do login em 04/11/2026, solicitado pelo usuário: formulário primeiro, sem card; a partir de 1024 px, painel ao lado com a mensagem da landing e a visão geral real com valores ocultos, identificada como dados sintéticos. Em telas menores, só o formulário, sem baixar a imagem. Autenticação, segundo fator, destinos e beta fechado (D-39) não mudam, e a marca leva de volta a `/`. O aviso de falha volta a receber o foco de forma confiável. Ver [tela de login](docs/redesign-interface.md#tela-de-login--04112026).

Refinamento de entrada monetária em 04/11/2026: campos de valores com escala de centavos usam placeholder `0,00` em pt-BR (`0.00` em inglês) e centavos implícitos: digitar `300` resulta em `3,00`, e `399` em `3,99`, sem exigir separador. Edição mantém o valor existente; taxas, pesos e quantidades preservam suas escalas próprias. Ver [entrada monetária](docs/interface-i18n.md#entrada-monetária--04112026).

## Objetivo

Refinamento de Acertos em 04/11/2026: **Novo acerto** distingue despesas divididas de valores avulsos entre o usuário e uma pessoa local. O avulso registra devedor, recebedor, valor, data e descrição sem despesa/lançamento fictício; somente o pagamento movimenta a conta como reembolso, sem receita ou despesa. Preservam-se Desembolso e Minha parte nas divisões, D-29/D-36 e o limite de desenvolvimento sintético. Ver [RF-13](docs/requisitos-funcionais.md#rf-13--espaço-pessoal-exclusivo-isolamento-e-acertos) e [implementação](docs/modulos-pendencias.md#acertos-com-dois-tipos-de-registro--04112026).

Refinamento de interface em 04/11/2026: o usuário pediu o módulo de Assistente em formato de conversa, com mensagens acima de um campo de escrita ancorado na base, Enter para enviar e Shift+Enter para quebra de linha. Preservar os estados vazio/envio/resposta/erro/serviço indisponível, acessibilidade, responsividade e equivalência pt-BR/en. A [interface de conversa](docs/ia-insights-relatorios.md#interface-de-conversa--04112026) mantém D-41: não ativa IA nem inventa respostas financeiras.

Refinamento em 02/11/2026: o usuário definiu proteção prioritária do conteúdo financeiro e autorizou **e-mail de cadastro legível**, conforme [classificação de autenticação](docs/classificacao-autenticacao.md). Essa exceção não libera dados financeiros, tokens ou segredos. Registrou intenção futura de monetizar por planos pagos, sem escolher cobrança nem autorizar uso comercial do caminho gratuito Meu Pluggy. Autorizou o agente a selecionar a implementação criptográfica e a prova de RLS; formato de arquivos, IAM e recuperação ainda exigem validação. Pediu retirar infraestrutura de demonstração e concentrar trabalho na aplicação persistente.

Criar o Vintilha, um tracker financeiro pessoal self hosted que consolide contas, cartões, patrimônio e planejamento, reduza o trabalho manual por sincronização bancária e use IA para produzir explicações, insights e relatórios verificáveis.

O usuário deve conseguir responder: onde está meu dinheiro, quanto já comprometi, quanto posso gastar, o que mudou e quais ações merecem atenção.

## Decisões do usuário

| ID   | Decisão confirmada                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Mercado e regras principais: Brasil; primeiro uso pessoal.                                                                                                                                                      |
| D-02 | Múltiplas contas bancárias e cartões com visão individual e consolidada.                                                                                                                                        |
| D-03 | Integração inicial: Meu Pluggy + API; aceitar cinco conexões gratuitas próprias e as demais limitações atuais.                                                                                                  |
| D-04 | Provedor inicial de IA: OpenAI, com chave própria do proprietário da instalação.                                                                                                                                |
| D-05 | Operação self hosted por Docker e Docker Compose.                                                                                                                                                               |
| D-06 | Interface bela, funcional e responsiva para celular, tablet e desktop.                                                                                                                                          |
| D-07 | I18n desde o início: pt-BR padrão, inglês disponível e extensão para outros idiomas.                                                                                                                            |
| D-08 | Logos, cores e identidade visual de cada instituição brasileira nos contextos relevantes; nenhuma instituição é prioritária. Cartões devem refletir a instituição e o produto selecionados.                     |
| D-09 | Funcionalidades do brainstorming integram o escopo desejado, inclusive módulos de evolução.                                                                                                                     |
| D-10 | Decisões técnicas exigem discussão/registro; detalhes não cobertos pelas escolhas aprovadas continuam abertos.                                                                                                  |
| D-11 | Acompanhamento de investimentos em bolsa com aba própria e declaração manual das quantidades de ações e cotas.                                                                                                  |
| D-12 | Stack e monólito modular com worker aprovados conforme arquitetura técnica.                                                                                                                                     |
| D-13 | Conectores/interfaces internas para provedores e infraestrutura, com SDKs/APIs encapsulados em adaptadores.                                                                                                     |
| D-14 | Anexos, PDFs e arquivos privados persistidos em object storage S3; RustFS local.                                                                                                                                |
| D-15 | PostgreSQL local; produção com banco e storage externos, como Supabase, via conexões e credenciais em `.env`/ambiente.                                                                                          |
| D-16 | Arquitetura multi-tenant desde a base, com isolamento obrigatório de dados e operações.                                                                                                                         |
| D-17 | Conteúdo privado persistido protegido por criptografia; metadados consultáveis seguem a classificação aprovada em D-34.                                                                                         |
| D-18 | brapi como provedor inicial de dados de mercado, encapsulado em conector substituível; plano comercial ainda não definido.                                                                                      |
| D-19 | Histórico de quantidades por data e proventos manuais por valor unitário ou total, com origem e base de quantidade rastreáveis.                                                                                 |
| D-20 | Paleta visual B, violeta, para ações da interface, com variantes clara/escura e tokens definidos em [interface](docs/interface-i18n.md).                                                                        |
| D-21 | Criptografia simétrica na aplicação com AES-256-GCM e envelope; backend autorizado a decifrar para processamento, sem E2EE.                                                                                     |
| D-22 | Google Cloud KMS em produção por KeyProvider; KEK separada do Supabase e DEKs persistidas somente protegidas.                                                                                                   |
| D-23 | Um único administrador de plataforma, o proprietário; isolamento entre tenants e usuários permanece obrigatório.                                                                                                |
| D-24 | Manter RLS no PostgreSQL como defesa complementar do isolamento entre tenants; políticas, roles e contexto transacional serão implementados e testados.                                                         |
| D-25 | Nome do produto: Vintilha, criado a partir de vintém + trilha; preservar a grafia em todos os idiomas.                                                                                                          |
| D-26 | Documentar conta administrativa do proprietário e credenciais separadas para migrações/manutenção, com funções, limites, auditoria e recuperação; credenciais privilegiadas fora de web/worker.                 |
| D-27 | Páginas separadas por área, com visão geral compacta, detalhes e insights contextualizados em cada seção; Investimentos com página própria.                                                                     |
| D-28 | Saldo inicial representa o saldo imediatamente anterior aos movimentos da data informada; histórico anterior exige revisão da referência.                                                                       |
| D-29 | Cada usuário tem um único espaço pessoal exclusivo e não participa de espaços de outros usuários. Sem convites, colaboração ou compartilhamento de acesso financeiro.                                           |
| D-30 | DEKs independentes por tenant, finalidade e versão; separação aprovada, mantendo formato/biblioteca, arquivos, rotação e recuperação a detalhar.                                                                |
| D-31 | Admin do aplicativo gerencia somente a plataforma e informações operacionais sanitizadas; não pode ler, editar ou assumir o espaço financeiro de outros usuários.                                               |
| D-32 | A interface visual aprovada deve ser a interface dos fluxos funcionais, com gráficos calculados e jornadas completas; o catálogo restante continua no escopo, ressalvada a revisão explícita de RF-13 por D-29. |
| D-33 | A exposição de metadados necessários é reconhecida; o mapeamento físico deve respeitar a classificação aprovada, sem autorização automática de colunas adicionais.                                              |
| D-34 | A classificação dos grupos A, B e C em [metadados consultáveis](docs/metadados-consultaveis.md) está aprovada, incluindo seus limites e campos cifrados.                                                        |
| D-35 | Escolhas de cálculo de cartões e agenda confirmadas: [módulos persistentes](docs/modulos-persistentes.md#escolhas-de-implementação-confirmadas). |
| D-36 | Cifrar somente valores financeiros; datas, categorias, nomes, descrições e demais metadados ficam legíveis e consultáveis ([módulos persistentes](docs/modulos-persistentes.md#política-de-cifra-d-36)). |
| D-37 | Telas nunca mostram "Indisponível" ou "Sem dados": valor não calculado aparece como `R$ 0,00` neutro com o próximo passo, e listas e gráficos vazios têm placeholders estilizados. Somente apresentação: cálculos seguem sem tratar ausência como zero ([redesign da interface](docs/redesign-interface.md)). |
| D-38 | Logos das instituições ficam na aplicação (`public/institutions/`), inalterados e com o nome visível; a cor é só acento e o cartão usa o layout do Vintilha, sem imitar o cartão físico. Limita o tema de cartão de D-08. Sem fonte oficial validada, usa-se o fallback neutro ([instituições](docs/identidade-instituicoes.md)). |
| D-39 | Beta fechado: administrador único com conta/e-mail separados, área própria sem finanças e login por e-mail/senha, sem MFA obrigatório. Cadastro público fechado; painel cria participantes com senha inicial entregue pessoalmente. Admin define senha temporária em caso de esquecimento; flag persistente exige troca antes do aplicativo. Bootstrap explícito e controlado, sem senha padrão ou promoção automática. Ver [administração](docs/administracao-e-manutencao.md). |
| D-42 | Textos auxiliares que explicam conceitos, campos e componentes ficam ocultos até a interação com um ícone de ajuda. A explicação abre em pop-up sobreposto, sem alterar o espaçamento ao abrir. Ver [ajuda contextual](docs/redesign-interface.md#ajuda-contextual--03112026). |
| D-43 | Em telas estreitas, a navegação inferior é substituída por um menu lateral fechado por padrão, aberto pelo ícone no canto superior esquerdo. O drawer abre pela esquerda e usa somente a largura necessária para uma boa leitura, mantendo os módulos agrupados sob os mesmos títulos da navegação desktop. A lista de módulos não mostra scrollbar na sidebar desktop nem no drawer; rolagens nas bordas ficam contidas no menu. Em telas de tablet com espaço suficiente, pode permanecer a sidebar desktop. Ver [redesign](docs/redesign-interface.md#navegação-móvel-em-drawer--03112026). |
| D-44 | Usar a logo fornecida em `artifacts/branding/vintilha-logo.svg` no lugar da marca genérica e como favicon. Preservar o desenho vetorial; derivados rasterizados podem ser usados quando adequados. Ver [marca do produto](docs/interface-i18n.md#marca-do-produto--d-44). |
| D-45 | Na interface em português, chamar de **Acertos** o módulo de despesas divididas, valores avulsos entre pessoas e reembolsos. |
| D-46 | Skeleton por módulo, animação breve ao abrir e fechar pop-ups, blur na página atrás deles e animações discretas na interface, respeitando movimento reduzido. Ver [movimento e skeletons](docs/redesign-interface.md#movimento-e-skeletons--04112026). |
| D-47 | Toda feature ou correção vem acompanhada de teste na mesma alteração, conforme a [estratégia de testes](docs/estrategia-de-testes.md). Os limites de cobertura só sobem. |
| D-48 | O seletor de tema volta ao menu superior da aplicação, do login e da página pública; a seção Exibição das configurações o mantém. |
| D-49 | A pedido do usuário, o admin exclui contas de acesso de forma definitiva, com senha do administrador e e-mail da conta. Provisório, aguardando confirmação: a exclusão é imediata e leva todo o espaço financeiro, sem que o admin o leia. D-29/D-31 e o administrador único seguem valendo. Ver [painel administrativo](docs/painel-administrativo.md). |
| D-50 | Brevo é o provedor de e-mail transacional, atrás de um conector. Nenhum fluxo do produto envia e-mail até nova autorização. Ver [e-mail transacional](docs/email-transacional.md). |
| D-51 | brapi ativa no conector de mercado, com cache compartilhado sem tenant em Redis e PostgreSQL. Sem acompanhamento ao vivo; preço de mercado vira cotação da pessoa só quando ela registra, sem sobrescrever a existente. Ver [dados de mercado](docs/dados-de-mercado.md). |

## Princípios obrigatórios

1. **Confiança nos números:** conciliação, precisão monetária e tratamento consistente de transferências, cartões e parcelas precedem interpretações por IA.
2. **Automação revisável:** permitir ver origem, corrigir, desfazer e compreender alterações.
3. **Evidências acessíveis:** gráficos, relatórios e respostas levam aos registros que sustentam seus resultados.
4. **Brasil como referência funcional:** Pix, faturas, parcelamento, despesas anuais e moeda BRL.
5. **Controle dos dados:** instalação própria, exportação completa, backup restaurável e credenciais protegidas.
6. **Honestidade sobre dados externos:** mostrar atualização, cobertura parcial, estimativas, falhas e autorizações vencidas.
7. **Usabilidade em qualquer tela:** fluxos completos e legíveis em celular e desktop.
8. **Identificação imediata:** banco, tipo de conta, apelido e cartão distinguíveis por texto, logo e cor, sem depender apenas da cor.
9. **Fronteiras de integração:** contratos internos isolam fornecedores e permitem manutenção sem espalhar detalhes de API pelo domínio.
10. **Proteção multi-tenant:** autorização e criptografia do conteúdo privado são obrigatórias desde a base, com backend confiável e metadados legíveis minimizados e documentados.

## Catálogo de requisitos

Cada ID identifica um grupo funcional. O comportamento detalhado está no documento indicado.

| ID    | Requisito                                                                       | Detalhamento                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-01 | Contas de diferentes tipos, múltiplas contas, saldos e consolidação             | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-02 | Lançamentos, categorias, tags, divisão, anexos e edição em lote                 | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-03 | Transferências próprias e pagamentos de cartão sem dupla contagem               | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-04 | Conciliação, duplicações e fila de revisão                                      | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-05 | Cartões, faturas, parcelas, juros e estornos                                    | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-06 | Dashboard com detalhamento e qualidade dos dados                                | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-07 | Orçamentos, alertas e provisionamento anual                                     | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-08 | Recorrências, assinaturas e agenda financeira                                   | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-09 | Metas, reserva de emergência e progresso                                        | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-10 | Fluxo futuro, valor disponível para gastar e simulações                         | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-11 | Investimentos com posições por ativo, dívidas, ativos e patrimônio líquido      | [Funcionais](docs/requisitos-funcionais.md) e [Investimentos](docs/investimentos.md)                                                                           |
| RF-12 | CSV/OFX, exportação e portabilidade                                             | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-13 | Espaço pessoal exclusivo, isolamento e acertos registrados pelo próprio usuário | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-14 | Multimoeda e conversão para consolidação                                        | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-15 | Alertas, central de notificações e preferências                                 | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |
| RF-16 | Meu Pluggy, autorizações e contas conectadas                                    | [Open Finance](docs/open-finance.md)                                                                                                                           |
| RF-17 | Sincronização autônoma, reprocessamento e proveniência                          | [Open Finance](docs/open-finance.md)                                                                                                                           |
| RF-18 | IA para organização e categorização assistida                                   | [IA](docs/ia-insights-relatorios.md)                                                                                                                           |
| RF-19 | Perguntas em linguagem natural com evidências                                   | [IA](docs/ia-insights-relatorios.md)                                                                                                                           |
| RF-20 | Insights proativos e simulações explicáveis                                     | [IA](docs/ia-insights-relatorios.md)                                                                                                                           |
| RF-21 | Relatórios interativos, exportáveis e fechamento periódico                      | [IA](docs/ia-insights-relatorios.md)                                                                                                                           |
| RF-22 | Configuração da OpenAI, chave própria, privacidade e custos                     | [IA](docs/ia-insights-relatorios.md)                                                                                                                           |
| RF-23 | Navegação, responsividade e estados completos de interface                      | [Interface](docs/interface-i18n.md)                                                                                                                            |
| RF-24 | Acessibilidade, temas e modo de privacidade visual                              | [Interface](docs/interface-i18n.md)                                                                                                                            |
| RF-25 | I18n, localização e preferências regionais                                      | [Interface](docs/interface-i18n.md)                                                                                                                            |
| RF-26 | Catálogo de instituições, logos, cores e identificação                          | [Instituições](docs/identidade-instituicoes.md)                                                                                                                |
| RF-27 | Docker/Compose, instalação, persistência e atualização                          | [Operação](docs/operacao-self-hosted.md)                                                                                                                       |
| RF-28 | Autenticação, isolamento multi-tenant, criptografia, segredos e auditoria       | [Operação](docs/operacao-self-hosted.md), [Segurança](docs/seguranca-multitenant.md), [RLS](docs/rls.md) e [Administração](docs/administracao-e-manutencao.md) |
| RF-29 | Backup, restauração e diagnóstico operacional                                   | [Operação](docs/operacao-self-hosted.md)                                                                                                                       |
| RF-30 | API e integração controlada com ferramentas externas                            | [Funcionais](docs/requisitos-funcionais.md)                                                                                                                    |

## Limites e expectativas

- O tracker acessa dados bancários em modo de leitura. Iniciação de Pix, pagamentos, contratação financeira e execução de investimentos estão fora desta etapa de produto.
- O caminho gratuito escolhido é para dados próprios. Não haverá acesso compartilhado entre usuários; cada conexão pertence ao espaço exclusivo do respectivo usuário.
- Reconhecimento visual de uma instituição não implica suporte de conexão pelo provedor.
- A interface pode consultar dados já disponíveis na API; atualizar a tela não significa forçar atualização bancária. Não prometer tempo real.
- Importação e cadastro manual continuam disponíveis para dinheiro, instituições sem cobertura e lacunas de histórico.
- A OpenAI pode ficar desabilitada. Contas, cálculos, orçamento, sincronização e relatórios numéricos continuam utilizáveis.
- Recursos locais de IA e outros provedores ficam como possíveis extensões; o compromisso inicial é OpenAI com chave própria.
- A precisão de uma projeção depende das premissas e dados disponíveis; estimativas nunca aparecem como valores bancários confirmados.
- O uso pessoal inicial e a gratuidade do Meu Pluggy não dispensam a arquitetura multi-tenant; a coleta bancária de terceiros continua condicionada ao caminho permitido pelo provedor.
- Conexões externas não autorizam acoplamento ao SDK de um fornecedor no domínio. Banco e object storage devem operar pelos mesmos contratos nos ambientes local e de produção.
- Nenhum requisito autoriza persistir dados privados reais em produção antes de implementar e validar o esquema criptográfico e a classificação de metadados. Precisão decimal e agregações devem ser compatibilizadas com essa proteção; resumos persistidos também são cifrados.
- A proteção visa exposição isolada de banco/storage e falhas de acesso; não promete impedir leitura por quem controla o backend autorizado ou as permissões de uso das chaves.

## Sequência e acompanhamento

As etapas propostas e os cenários de validação estão em [entrega e aceite](docs/entrega-e-aceite.md). Existe uma primeira base parcial de RF-23 a RF-26 e uma apresentação sintética de RF-06, conforme [fundação visual](docs/fundacao-visual.md); isso não conclui esses requisitos nem a etapa financeira. O [registro de decisões e fontes](docs/decisoes-e-fontes.md) distingue decisão confirmada, proposta funcional e escolha técnica pendente.
