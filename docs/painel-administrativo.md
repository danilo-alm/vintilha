# Painel administrativo

O console `/admin` está disponível em desenvolvimento e homologação sintética. Ele administra contas de acesso e a própria instalação; não tem tenant financeiro e não lê, altera, exporta ou assume dados financeiros de participantes (D-29/D-31). Produção privada continua bloqueada.

## Áreas

| Rota | Função |
| --- | --- |
| `/admin` | Resumo de atenção operacional e de acesso. |
| `/admin/users`, `/admin/users/[id]` | Criar/editar/bloquear participantes, definir senha temporária, encerrar sessões e excluir conta de acesso. |
| `/admin/security` | Estado agregado de MFA, bloqueios e trocas de senha pendentes. |
| `/admin/integrations` | Verificações atuais de banco, storage, chaves e conectores. |
| `/admin/operations` | Fatos do processo e checklist de prontidão, sem marcar serviço não implementado como saudável. |
| `/admin/audit` | Trilha consultável e CSV sanitizado. |
| `/admin/email` | Estado do worker/e-mail transacional, sem exibir destinatário, assunto ou conteúdo. |

O acesso é provisionado pelo operador, sem cadastro público nem senha padrão. O admin usa identidade separada e login por e-mail/senha; participantes podem usar MFA. Bootstrap, credenciais e limites estão em [administração e manutenção](administracao-e-manutencao.md).

## Integrações e operação

Verificações consultam o estado real da requisição, com timeout e falha sanitizada. O painel diferencia operacional, indisponível, não configurado e não implementado. Banco, storage e chaves têm verificações próprias; o worker expõe heartbeat e estado de despacho. Polp/Celcoin informa configuração do sandbox do servidor (produção real bloqueada); OpenAI continua sem adaptador. brapi fornece dados públicos de mercado. O adaptador Brevo está no worker, mas nenhum fluxo envia e-mail.

Chaves, tokens, endereços, caminhos, payloads e mensagens de fornecedor não são exibidos. A tela não calcula uso financeiro nem revela conteúdo privado. A trilha registra ações administrativas permitidas; falhas de autorização e de login ainda não são persistidas, e a retenção/cópia independente da auditoria segue pendente.

## Exclusão de conta de acesso

O fluxo pede senha do administrador e e-mail da conta. A operação remove, na transação, a identidade de acesso, sessões e tenant; tabelas com `tenant_id` usam `ON DELETE CASCADE`, incluindo as DEKs. A aplicação não lê os dados financeiros antes de excluí-los. Após o commit, objetos do prefixo do tenant são removidos do bucket; se essa etapa falhar, o painel informa a limpeza pendente. Objetos restantes não podem ser decifrados sem as DEKs, mas podem ocupar espaço até limpeza.

O fluxo atual conclui a exclusão após reautenticação, sem período de carência, conforme D-49. A política de retenção e expurgo de backups após exclusões ainda precisa ser definida.

Toda tabela nova com `tenant_id` deve referenciar `vintilha.tenants(id) ON DELETE CASCADE`. A role web mantém `DELETE` restrito ao tenant sob RLS e não recebe `DELETE` nas tabelas financeiras nem `TRUNCATE`. Veja [RLS](rls.md).

## Decisões ainda provisórias

- Alterar o e-mail mantém as sessões abertas.
- Limite de tentativas de confirmação fica em memória do processo e zera ao reiniciar.
- Retenção de registros de login, auditoria e backups após exclusão ainda precisa ser definida.

Outras funções, como pedidos de acesso, comunicados e relatórios de uso por participante, não fazem parte do console atual. Impersonação, agregados financeiros entre tenants e edição de segredos pela tela são proibidos.
