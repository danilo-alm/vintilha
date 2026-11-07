# Contrato funcional do Vintilha

**Estado do produto:** a aplicação privada persiste identidade, contas e módulos financeiros em PostgreSQL, com RLS e criptografia de valores. Desenvolvimento e homologação usam dados financeiros pessoais sintéticos. A homologação executa builds otimizados com uma KEK local; as flags desse ambiente não detectam dados reais. Não habilitar dados financeiros pessoais reais em produção até o aceite operacional e de recuperação. Veja [ambientes](docs/ambiente-desenvolvimento.md), [homologação](docs/ambiente-homologacao.md) e [critérios de aceite](docs/entrega-e-aceite.md).

**Integrações:** a brapi fornece dados públicos de mercado. Polp tem integração de Open Finance via API v2/Celcoin, com consentimento, prévia/associação, confirmação e sincronização exclusivamente em sandbox selecionado no servidor; produção real não está habilitada. OpenAI ainda não faz chamadas de produto. O adaptador Brevo está preparado, mas nenhum fluxo está autorizado a enviar e-mail. Os conectores e seus limites estão em [conectores externos](docs/conectores-externos.md).

## Objetivo

Criar o Vintilha, um tracker financeiro pessoal self hosted que consolide contas, cartões, patrimônio e planejamento, reduza o trabalho manual por sincronização bancária e use IA para produzir explicações, insights e relatórios verificáveis.

O usuário deve conseguir responder: onde está meu dinheiro, quanto já comprometi, quanto posso gastar, o que mudou e quais ações merecem atenção.

## Decisões do usuário

| ID   | Decisão confirmada                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Mercado e regras principais: Brasil; primeiro uso pessoal.                                                                                                                                                      |
| D-02 | Múltiplas contas bancárias e cartões com visão individual e consolidada.                                                                                                                                        |
| D-03 | Provedor inicial de Open Finance: Polp pela API v2/Celcoin; sandbox obrigatório em desenvolvimento/homologação. Uso real depende de contrato, validação de cobertura e aceite operacional. |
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
| D-17 | Conteúdo privado persistido protegido por criptografia; a regra vigente é D-36, que cifra valores financeiros e mantém metadados legíveis.                                                                           |
| D-18 | brapi como provedor inicial de dados de mercado, encapsulado em conector substituível; plano comercial ainda não definido.                                                                                      |
| D-19 | Histórico de quantidades por data e proventos manuais por valor unitário ou total, com origem e base de quantidade rastreáveis.                                                                                 |
| D-20 | Paleta visual B, violeta, para ações da interface, com variantes clara/escura e tokens definidos em [interface](docs/interface-i18n.md).                                                                        |
| D-21 | Criptografia simétrica na aplicação com AES-256-GCM e envelope; backend autorizado a decifrar para processamento, sem E2EE.                                                                                     |
| D-22 | Google Cloud KMS em produção por KeyProvider; KEK separada do Supabase e DEKs persistidas somente protegidas.                                                                                                   |
| D-23 | Um único administrador de plataforma, o proprietário; isolamento entre tenants e usuários permanece obrigatório.                                                                                                |
| D-24 | Manter RLS no PostgreSQL como defesa complementar do isolamento entre tenants; a primeira fatia tem políticas, roles separadas e contexto transacional testados. Novas tabelas precisam seguir o mesmo padrão.        |
| D-25 | Nome do produto: Vintilha, criado a partir de vintém + trilha; preservar a grafia em todos os idiomas.                                                                                                          |
| D-26 | Documentar conta administrativa do proprietário e credenciais separadas para migrações/manutenção, com funções, limites, auditoria e recuperação; credenciais privilegiadas fora de web/worker.                 |
| D-27 | Páginas separadas por área, com visão geral compacta, detalhes e insights contextualizados em cada seção; Investimentos com página própria.                                                                     |
| D-28 | Saldo inicial representa o saldo imediatamente anterior aos movimentos da data informada; histórico anterior exige revisão da referência.                                                                       |
| D-29 | Cada usuário tem um único espaço pessoal exclusivo e não participa de espaços de outros usuários. Sem convites, colaboração ou compartilhamento de acesso financeiro.                                           |
| D-30 | DEKs independentes por tenant, finalidade e versão; separação aprovada, mantendo formato/biblioteca, arquivos, rotação e recuperação a detalhar.                                                                |
| D-31 | Admin do aplicativo gerencia somente a plataforma e informações operacionais sanitizadas; não pode ler, editar ou assumir o espaço financeiro de outros usuários.                                               |
| D-32 | A interface visual aprovada deve ser a interface dos fluxos funcionais, com gráficos calculados e jornadas completas; o catálogo restante continua no escopo, ressalvada a revisão explícita de RF-13 por D-29. |
| D-33 | A exposição de metadados necessários é reconhecida; o esquema físico deve seguir a regra vigente D-36 e não ganhar campos financeiros em claro por inferência.                                                     |
| D-34 | A classificação A/B/C foi aprovada como decisão histórica; D-36 substituiu essa política pela regra de cifrar somente valores financeiros. O registro está em [decisões e fontes](docs/decisoes-e-fontes.md).       |
| D-35 | Escolhas de cálculo de cartões e agenda confirmadas: [módulos persistentes](docs/modulos-persistentes.md#escolhas-de-implementação-confirmadas). |
| D-36 | Cifrar somente valores financeiros; datas, categorias, nomes, descrições e demais metadados ficam legíveis e consultáveis ([módulos persistentes](docs/modulos-persistentes.md#política-de-cifra-d-36)). |
| D-37 | Telas nunca mostram "Indisponível" ou "Sem dados": valor não calculado aparece como `R$ 0,00` neutro com o próximo passo, e listas e gráficos vazios têm placeholders estilizados. Somente apresentação: cálculos seguem sem tratar ausência como zero ([redesign da interface](docs/redesign-interface.md)). |
| D-38 | Logos das instituições ficam na aplicação (`public/institutions/`), inalterados e com o nome visível; a cor é só acento e o cartão usa o layout do Vintilha, sem imitar o cartão físico. Limita o tema de cartão de D-08. Sem fonte oficial validada, usa-se o fallback neutro ([instituições](docs/identidade-instituicoes.md)). |
| D-39 | Beta fechado: administrador único com conta/e-mail separados, área própria sem finanças e login por e-mail/senha, sem MFA obrigatório. Cadastro público fechado; painel cria participantes com senha inicial entregue pessoalmente. Admin define senha temporária em caso de esquecimento; flag persistente exige troca antes do aplicativo. Bootstrap explícito e controlado, sem senha padrão ou promoção automática. Ver [administração](docs/administracao-e-manutencao.md). |
| D-42 | Textos auxiliares que explicam conceitos, campos e componentes ficam ocultos até a interação com um ícone de ajuda. A explicação abre em pop-up sobreposto, sem alterar o espaçamento ao abrir. Ver [ajuda contextual](docs/redesign-interface.md). |
| D-43 | Em telas estreitas, usar menu lateral fechado por padrão, aberto no canto superior esquerdo. Reaproveitar os módulos e títulos da navegação desktop; em tablets com espaço suficiente, pode permanecer a sidebar. Ver [design da interface](docs/redesign-interface.md). |
| D-44 | Usar a logo fornecida em `artifacts/branding/vintilha-logo.svg` no lugar da marca genérica e como favicon. Preservar o desenho vetorial; derivados rasterizados podem ser usados quando adequados. Ver [identidade visual](docs/interface-i18n.md#responsividade-e-identidade). |
| D-45 | Na interface em português, chamar de **Acertos** o módulo de despesas divididas, valores avulsos entre pessoas e reembolsos. |
| D-46 | Skeleton por módulo, animação breve ao abrir e fechar pop-ups, blur na página atrás deles e animações discretas na interface, respeitando movimento reduzido. Ver [design da interface](docs/redesign-interface.md). |
| D-47 | Toda feature ou correção vem acompanhada de teste na mesma alteração, conforme a [estratégia de testes](docs/estrategia-de-testes.md). Os limites de cobertura só sobem. |
| D-48 | O seletor de tema volta ao menu superior da aplicação, do login e da página pública; a seção Exibição das configurações o mantém. |
| D-49 | O admin pode excluir contas de acesso após reautenticação; a operação apaga o espaço financeiro por cascata, sem leitura administrativa. O fluxo atual é imediato após a confirmação. Retenção e expurgo de backups ainda precisam de política. D-29/D-31 e o administrador único seguem valendo. Ver [painel administrativo](docs/painel-administrativo.md). |
| D-50 | Brevo é o provedor de e-mail transacional, atrás de um conector. Nenhum fluxo do produto envia e-mail até nova autorização. Ver [e-mail transacional](docs/email-transacional.md). |
| D-51 | brapi ativa no conector de mercado, com cache compartilhado sem tenant em Redis e PostgreSQL. Cotações e histórico não têm acompanhamento ao vivo; preço de mercado vira cotação da pessoa só quando ela registra, sem sobrescrever a existente. Ver [dados de mercado](docs/dados-de-mercado.md). |
| D-52 | Investimentos destaca o preço de mercado atrasado e o sugere em operações. Preço negociado digitado ou derivado do total sem custos pode gerar cotação manual no dia, preservando a já existente. O cadastro usa busca de tickers e um tipo por ativo, com ações ON e PN na mesma classe. A interface de Investimentos omite o nome do provedor. Ver [ajustes de mercado](docs/dados-de-mercado.md). |
| D-53 | O worker atualiza diariamente no PostgreSQL o catálogo completo de tickers públicos da brapi, depois de validar todas as páginas. A busca do cadastro consulta o banco, sem uma chamada externa por texto digitado. Essa rotina atualiza metadados, não preços. A lista não exige token; redistribuição depende de validação dos termos do provedor. Ver [dados de mercado](docs/dados-de-mercado.md). |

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
| RF-16 | Polp/Open Finance, autorizações e contas conectadas                             | [Open Finance](docs/open-finance.md)                                                                                                                           |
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
- Ao implementar/testar Open Finance, usar somente dados fictícios do sandbox Polp em desenvolvimento. Em eventual produção, cada conexão real pertence ao espaço exclusivo do respectivo usuário e depende de contratação/aceite.
- Reconhecimento visual de uma instituição não implica suporte de conexão pelo provedor.
- A interface pode consultar dados já disponíveis na API; atualizar a tela não significa forçar atualização bancária. Não prometer tempo real.
- Importação e cadastro manual continuam disponíveis para dinheiro, instituições sem cobertura e lacunas de histórico.
- A OpenAI pode ficar desabilitada. Contas, cálculos, orçamento, sincronização e relatórios numéricos continuam utilizáveis.
- Recursos locais de IA e outros provedores ficam como possíveis extensões; o compromisso inicial é OpenAI com chave própria.
- A precisão de uma projeção depende das premissas e dados disponíveis; estimativas nunca aparecem como valores bancários confirmados.
- A conexão bancária de usuários depende dos termos e limites da Polp/Celcoin; sandbox não representa dados reais nem comprova cobertura de produção.
- Conexões externas não autorizam acoplamento ao SDK de um fornecedor no domínio. Banco e object storage devem operar pelos mesmos contratos nos ambientes local e de produção.
- Dados financeiros pessoais reais permanecem bloqueados em produção até o aceite operacional e de recuperação, incluindo KMS/IAM, backup/restauração e validação da topologia. Valores e agregados financeiros persistidos continuam cifrados.
- A proteção visa exposição isolada de banco/storage e falhas de acesso; não promete impedir leitura por quem controla o backend autorizado ou as permissões de uso das chaves.

## Status e acompanhamento

O status por módulo está em [módulos persistentes](docs/modulos-persistentes.md) e [módulos complementares](docs/modulos-pendencias.md). Os [critérios de aceite](docs/entrega-e-aceite.md) definem o que falta para habilitar produção privada; decisões e fontes estão no [registro](docs/decisoes-e-fontes.md).
