# Contrato funcional do Vintilha

Versão inicial: 31/10/2026. Estado: **escopo funcional e diretrizes técnicas aprovados; implementação não iniciada**. A [arquitetura técnica](docs/arquitetura-tecnica.md) e o [modelo de chaves](docs/criptografia-e-chaves.md) registram as escolhas. Formato criptográfico final, política de metadados e implementação ainda precisam de validação.

## Objetivo

Criar o Vintilha, um tracker financeiro pessoal self hosted que consolide contas, cartões, patrimônio e planejamento, reduza o trabalho manual por sincronização bancária e use IA para produzir explicações, insights e relatórios verificáveis.

O usuário deve conseguir responder: onde está meu dinheiro, quanto já comprometi, quanto posso gastar, o que mudou e quais ações merecem atenção.

## Decisões do usuário

| ID | Decisão confirmada |
| --- | --- |
| D-01 | Mercado e regras principais: Brasil; primeiro uso pessoal. |
| D-02 | Múltiplas contas bancárias e cartões com visão individual e consolidada. |
| D-03 | Integração inicial: Meu Pluggy + API; aceitar cinco conexões gratuitas próprias e as demais limitações atuais. |
| D-04 | Provedor inicial de IA: OpenAI, com chave própria do proprietário da instalação. |
| D-05 | Operação self hosted por Docker e Docker Compose. |
| D-06 | Interface bela, funcional e responsiva para celular, tablet e desktop. |
| D-07 | I18n desde o início: pt-BR padrão, inglês disponível e extensão para outros idiomas. |
| D-08 | Logos, cores e identidade visual de cada instituição brasileira nos contextos relevantes; nenhuma instituição é prioritária. Cartões devem refletir a instituição e o produto selecionados. |
| D-09 | Funcionalidades do brainstorming integram o escopo desejado, inclusive módulos de evolução. |
| D-10 | Decisões técnicas exigem discussão/registro; detalhes não cobertos pelas escolhas aprovadas continuam abertos. |
| D-11 | Acompanhamento de investimentos em bolsa com aba própria e declaração manual das quantidades de ações e cotas. |
| D-12 | Stack e monólito modular com worker aprovados conforme arquitetura técnica. |
| D-13 | Conectores/interfaces internas para provedores e infraestrutura, com SDKs/APIs encapsulados em adaptadores. |
| D-14 | Anexos, PDFs e arquivos privados persistidos em object storage S3; RustFS local. |
| D-15 | PostgreSQL local; produção com banco e storage externos, como Supabase, via conexões e credenciais em `.env`/ambiente. |
| D-16 | Arquitetura multi-tenant desde a base, com isolamento obrigatório de dados e operações. |
| D-17 | Conteúdo privado persistido protegido por criptografia; metadados legíveis exigem classificação explícita, com lista física ainda em revisão. |
| D-18 | brapi como provedor inicial de dados de mercado, encapsulado em conector substituível; plano comercial ainda não definido. |
| D-19 | Histórico de quantidades por data e proventos manuais por valor unitário ou total, com origem e base de quantidade rastreáveis. |
| D-20 | Paleta visual B, violeta, para ações da interface, com variantes clara/escura e tokens definidos em [interface](docs/interface-i18n.md). |
| D-21 | Criptografia simétrica na aplicação com AES-256-GCM e envelope; backend autorizado a decifrar para processamento, sem E2EE. |
| D-22 | Google Cloud KMS em produção por KeyProvider; KEK separada do Supabase e DEKs persistidas somente protegidas. |
| D-23 | Um único administrador de plataforma, o proprietário; isolamento entre tenants e usuários permanece obrigatório. |
| D-24 | Manter RLS no PostgreSQL como defesa complementar do isolamento entre tenants; políticas, roles e contexto transacional serão implementados e testados. |
| D-25 | Nome do produto: Vintilha, criado a partir de vintém + trilha; preservar a grafia em todos os idiomas. |
| D-26 | Documentar conta administrativa do proprietário e credenciais separadas para migrações/manutenção, com funções, limites, auditoria e recuperação; credenciais privilegiadas fora de web/worker. |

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

| ID | Requisito | Detalhamento |
| --- | --- | --- |
| RF-01 | Contas de diferentes tipos, múltiplas contas, saldos e consolidação | [Funcionais](docs/requisitos-funcionais.md) |
| RF-02 | Lançamentos, categorias, tags, divisão, anexos e edição em lote | [Funcionais](docs/requisitos-funcionais.md) |
| RF-03 | Transferências próprias e pagamentos de cartão sem dupla contagem | [Funcionais](docs/requisitos-funcionais.md) |
| RF-04 | Conciliação, duplicações e fila de revisão | [Funcionais](docs/requisitos-funcionais.md) |
| RF-05 | Cartões, faturas, parcelas, juros e estornos | [Funcionais](docs/requisitos-funcionais.md) |
| RF-06 | Dashboard com detalhamento e qualidade dos dados | [Funcionais](docs/requisitos-funcionais.md) |
| RF-07 | Orçamentos, alertas e provisionamento anual | [Funcionais](docs/requisitos-funcionais.md) |
| RF-08 | Recorrências, assinaturas e agenda financeira | [Funcionais](docs/requisitos-funcionais.md) |
| RF-09 | Metas, reserva de emergência e progresso | [Funcionais](docs/requisitos-funcionais.md) |
| RF-10 | Fluxo futuro, valor disponível para gastar e simulações | [Funcionais](docs/requisitos-funcionais.md) |
| RF-11 | Investimentos com posições por ativo, dívidas, ativos e patrimônio líquido | [Funcionais](docs/requisitos-funcionais.md) e [Investimentos](docs/investimentos.md) |
| RF-12 | CSV/OFX, exportação e portabilidade | [Funcionais](docs/requisitos-funcionais.md) |
| RF-13 | Espaços, compartilhamento familiar, permissões e rateios | [Funcionais](docs/requisitos-funcionais.md) |
| RF-14 | Multimoeda e conversão para consolidação | [Funcionais](docs/requisitos-funcionais.md) |
| RF-15 | Alertas, central de notificações e preferências | [Funcionais](docs/requisitos-funcionais.md) |
| RF-16 | Meu Pluggy, autorizações e contas conectadas | [Open Finance](docs/open-finance.md) |
| RF-17 | Sincronização autônoma, reprocessamento e proveniência | [Open Finance](docs/open-finance.md) |
| RF-18 | IA para organização e categorização assistida | [IA](docs/ia-insights-relatorios.md) |
| RF-19 | Perguntas em linguagem natural com evidências | [IA](docs/ia-insights-relatorios.md) |
| RF-20 | Insights proativos e simulações explicáveis | [IA](docs/ia-insights-relatorios.md) |
| RF-21 | Relatórios interativos, exportáveis e fechamento periódico | [IA](docs/ia-insights-relatorios.md) |
| RF-22 | Configuração da OpenAI, chave própria, privacidade e custos | [IA](docs/ia-insights-relatorios.md) |
| RF-23 | Navegação, responsividade e estados completos de interface | [Interface](docs/interface-i18n.md) |
| RF-24 | Acessibilidade, temas e modo de privacidade visual | [Interface](docs/interface-i18n.md) |
| RF-25 | I18n, localização e preferências regionais | [Interface](docs/interface-i18n.md) |
| RF-26 | Catálogo de instituições, logos, cores e identificação | [Instituições](docs/identidade-instituicoes.md) |
| RF-27 | Docker/Compose, instalação, persistência e atualização | [Operação](docs/operacao-self-hosted.md) |
| RF-28 | Autenticação, isolamento multi-tenant, criptografia, segredos e auditoria | [Operação](docs/operacao-self-hosted.md), [Segurança](docs/seguranca-multitenant.md), [RLS](docs/rls.md) e [Administração](docs/administracao-e-manutencao.md) |
| RF-29 | Backup, restauração e diagnóstico operacional | [Operação](docs/operacao-self-hosted.md) |
| RF-30 | API e integração controlada com ferramentas externas | [Funcionais](docs/requisitos-funcionais.md) |

## Limites e expectativas

- O tracker acessa dados bancários em modo de leitura. Iniciação de Pix, pagamentos, contratação financeira e execução de investimentos estão fora desta etapa de produto.
- O caminho gratuito escolhido é para dados próprios. Compartilhamento familiar não deve ser implementado como coleta de dados de terceiros usando essa autorização pessoal.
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

As etapas propostas e os cenários de validação estão em [entrega e aceite](docs/entrega-e-aceite.md). Nenhum requisito está implementado nesta versão da documentação. O [registro de decisões e fontes](docs/decisoes-e-fontes.md) distingue decisão confirmada, proposta funcional e escolha técnica pendente.
