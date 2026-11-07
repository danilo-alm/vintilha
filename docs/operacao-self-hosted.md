# Operação self hosted

Este guia resume o modelo operacional do Vintilha. Os procedimentos locais e de homologação estão em [ambiente de desenvolvimento](ambiente-desenvolvimento.md) e [ambiente de homologação](ambiente-homologacao.md). Não habilitar dados financeiros pessoais reais em produção até cumprir o [gate operacional](entrega-e-aceite.md).

## Serviços e distribuição

- **Desenvolvimento:** Compose com web, worker, PostgreSQL, RustFS e Redis locais. Volumes são persistentes; bootstrap, migrations e provisionamento rodam em processos separados.
- **Homologação:** Compose independente, builds otimizados e serviços/credenciais/chaves separados. Aceita somente dados financeiros pessoais sintéticos; suas flags não classificam os dados inseridos.
- **Produção:** PostgreSQL e object storage externos por configuração. Não exigir containers locais nem fallback automático a valores de desenvolvimento.
- CI constrói e publica imagens da web e do worker; publicação de imagem não implanta nem atualiza instalações.
- O worker processa agendas, notificações, PDFs e tarefas de mercado autorizadas. Web e worker não dependem de navegador aberto para esses jobs.

URLs e credenciais vêm do ambiente e ficam fora de imagens, código e logs. Consulte [configuração](configuracao.md) antes de alterar variáveis.

## Acesso e credenciais

O beta é fechado, com um administrador da plataforma e contas de participantes provisionadas explicitamente. O admin gerencia acesso e operação, sem tenant financeiro, impersonação ou leitura de dados alheios. Ver [administração](administracao-e-manutencao.md) e [painel administrativo](painel-administrativo.md).

Web e worker usam roles restritas. Migrations, bootstrap e manutenção usam processos e credenciais separados; credenciais administrativas do banco e chaves KMS não chegam ao runtime normal. RLS complementa autorização por tenant; detalhes em [segurança](seguranca-multitenant.md) e [RLS](rls.md).

## Dados, arquivos e recuperação

PostgreSQL armazena dados estruturados. Anexos e PDFs privados ficam em object storage S3 compatível e são cifrados antes do upload. Valores financeiros são cifrados conforme D-36; metadados ficam legíveis. O backend autorizado pode decifrar.

Backup/restauração de produção, retenção e recuperação conjunta de banco, objetos e chaves **não estão aceitos como operação pronta**. Um dump do banco não basta. Validar em ambiente limpo a restauração de associações, permissões, objetos e DEKs protegidas antes de habilitar dados reais.

## Conectores e indisponibilidade

- brapi fornece dados públicos de mercado; indisponibilidade não altera cotações registradas pela pessoa.
- Polp/Celcoin tem integração exclusivamente sandbox, selecionada no servidor com prévia/confirmação inicial e sync idempotente. OpenAI não faz chamadas de produto; dados reais continuam bloqueados até o aceite operacional. A indisponibilidade desses serviços não deve bloquear contas, cálculos ou relatórios numéricos locais.
- Adaptador Brevo está disponível no worker, mas nenhum fluxo envia e-mail.
- A interface distingue estado não configurado, falha operacional e funcionalidade ainda não habilitada; não apresentar serviço ausente como saudável.

Integrações permanecem atrás de conectores internos. Consulte os guias de [mercado](dados-de-mercado.md), [Open Finance](open-finance.md), [IA](ia-insights-relatorios.md) e [e-mail](email-transacional.md) antes de configurar um provedor.

## Prontidão de produção

Antes de abrir o produto para dados financeiros pessoais reais, validar KMS/IAM, backup/restauração, monitoração e resposta a falhas, permissões mínimas, isolamento por tenant em web/API/worker/arquivos, política de retenção, atualização/rollback e condições atuais dos provedores. O painel de Operação pode mostrar fatos verificados e pendências; não substitui os testes nem o aceite do operador.
