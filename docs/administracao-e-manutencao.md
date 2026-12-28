# Administração e manutenção

O painel `/admin`, a conta administrativa e as credenciais operacionais (D-23, D-26, D-31, D-39, D-49). Funciona em todos os ambientes.

**A conta admin do aplicativo não é credencial do banco nem do KMS, e não abre dado financeiro.** O admin cuida de contas de acesso e da operação. Não lê, exporta, edita nem assume o espaço de alguém; não há personificação, console SQL, agregado financeiro entre tenants ou edição de segredo pela tela. Um campo ser legível no banco (D-36) não o torna visível ao admin.

## Painel

| Rota | Função |
| --- | --- |
| `/admin` | Resumo do que pede atenção |
| `/admin/users`, `/admin/users/[id]` | Criar, editar, bloquear, reativar, definir senha temporária, encerrar sessões e excluir |
| `/admin/security` | MFA, bloqueios e trocas de senha pendentes, em agregado |
| `/admin/integrations` | Verificações de banco, storage, chaves e conectores |
| `/admin/operations` | Fatos do processo e checklist de prontidão |
| `/admin/audit` | Trilha consultável e CSV sanitizado |
| `/admin/email` | Estado do worker de [e-mail](email-transacional.md), sem destinatário, assunto ou conteúdo |

As verificações consultam o estado real, com timeout e falha sanitizada, e distinguem operacional, indisponível, não configurado e não implementado. Serviço ausente nunca aparece como saudável. Chaves, tokens, endereços, caminhos e mensagens de fornecedor não são exibidos.

Falta no painel, embora desejado: recuperação do próprio administrador, pausar e repetir jobs além do e-mail, consumo por serviço, último backup e teste de restauração.

## Contas e senhas

- O cadastro público (D-59) e o painel criam só participantes, com espaço exclusivo e vazio. Quem se cadastra escolhe a senha e entra direto; quem é criado no painel recebe a senha pessoalmente e troca no primeiro acesso.
- `must_change_password` é verificado no servidor antes de páginas, APIs e operações financeiras. A troca pede a senha atual e uma diferente, revoga as sessões e exige novo login.
- Bloquear encerra sessões e impede novas. Reativar preserva a exigência de troca. Senha temporária não desbloqueia conta nem desliga o MFA.
- O painel não bloqueia, redefine nem exclui o administrador.
- O início de cada autenticação é comparado à época de revogação (`auth_valid_after`), então um login em andamento não sobrevive a bloqueio ou troca. Os relógios dos processos precisam estar sincronizados.
- O SDK de autenticação expõe só login, logout, sessão e MFA. Troca de senha usa `/api/access/change-password`.

## Exclusão de conta de acesso

Pede a senha do administrador e o e-mail da conta, e conclui na hora, sem carência (D-49). Uma transação remove identidade, sessões e tenant; as tabelas com `tenant_id` saem por `ON DELETE CASCADE`, com as chaves de dados. Nada financeiro é lido. Depois do commit, os objetos do tenant são apagados do bucket; se falhar, o painel avisa que a limpeza está pendente. Sem as chaves, o que restar não pode ser aberto.

A role web tem `DELETE` só em `tenants`, sob RLS, e não o tem nas tabelas financeiras.

## Criar o administrador

Existe um único administrador, garantido por índice no banco. Não há senha padrão, promoção do primeiro cadastro nem criação por HTTP.

Rode, conforme o ambiente, e responda às perguntas no terminal:

```sh
pnpm dev:provision-admin
node scripts/homolog.mjs provision-admin
docker compose -f compose.production.yaml --env-file ~/.config/vintilha/vintilha.env run --rm provision-admin
```

O comando pede e-mail, nome (1 a 80 caracteres) e senha (12 a 128), que não aparece e é digitada duas vezes. O e-mail precisa ser diferente do da conta pessoal do dono. Depois, entre em `/login`, que leva a `/admin`.

`dev:provision`, `homolog:provision` e, em produção, o serviço `provision-user` criam um participante com as mesmas perguntas e troca de senha obrigatória no primeiro acesso. Fora do Compose, `access:provision-admin` e `access:provision` exigem chaves de identidade e `DATABASE_MIGRATIONS_URL` explícita.

Para um script com dados sintéticos, as respostas podem vir por pipe, uma por linha e sem a repetição da senha: `printf '%s\n' "$EMAIL" "$NOME" "$SENHA" | pnpm dev:provision`. Não use com senha real: ela ficaria no histórico do shell ou em arquivo.

### Diagnóstico do provisionamento

Uma resposta inválida é perguntada de novo; por pipe, a primeira encerra o comando. Nada é gravado antes da última resposta, e Ctrl+C cancela. As falhas operacionais distinguem administrador já existente, e-mail em uso, role incorreta, configuração inválida, conexão ou permissão do PostgreSQL, schema desatualizado e chaves. Nenhuma mensagem imprime senha, token, SQL, DSN ou caminho. O código de saída é 1. `VINTILHA_CLI_LOCALE=en` muda o idioma do terminal.

## Credenciais por processo

| Identidade | Uso | Limites |
| --- | --- | --- |
| `vintilha_web` | Consultas e escritas autorizadas da web | Grants mínimos, RLS; sem ownership, DDL, `BYPASSRLS` ou assumir outra role |
| `vintilha_worker` | Jobs por tenant e a fila | O mesmo isolamento; permissões próprias no schema da fila |
| `vintilha_migrator` | Schema, índices, políticas e grants versionados | Só no processo de migração |
| Manutenção | Diagnóstico, backup, restauração e reparo | Processo próprio, com o privilégio da tarefa |

- `DATABASE_MIGRATIONS_URL` e `DATABASE_ADMIN_URL` não chegam a web ou worker, que recusam iniciar com elas. **Não há alternativa administrativa para `DATABASE_URL`**, e quem migra é um processo próprio, que termina antes de web e worker iniciarem.
- Uma pessoa pode operar todas, sem compartilhar uma credencial irrestrita entre processos.
- Privilégio administrativo no banco mostra metadados e texto cifrado de vários tenants, mas não as chaves, que ficam em arquivo no servidor.
- `service_role` do Supabase não é uma URL PostgreSQL. Não dependa do superusuário do fornecedor ([roles do Supabase](https://supabase.com/docs/guides/database/postgres/roles)).

Migração de produção: [operação](operacao.md#migrações). Variáveis: [configuração](configuracao.md#banco-e-fila).

## Regras para rotinas de manutenção

O backup diário e a restauração manual estão em [operação](operacao.md#backup-e-recuperação). Ainda não há ferramenta de reparo. Regras:

- Backup cobre todos os tenants, objetos, chaves protegidas e referências. `pg_dump` sob RLS pode falhar ou omitir linhas: não chame um dump parcial de backup ([pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html)).
- Restauração é testada em ambiente isolado, com relações, objetos, RLS e chaves, antes de substituir uma instalação.
- Reparo tem prévia de impacto, é idempotente e abre dados só pelo serviço de criptografia, com identidade autorizada.
- Limpeza de objetos confirma ausência de referência e dá margem para uploads e jobs em andamento.
- Diagnóstico não inclui conteúdo privado nem parâmetro sensível.

## Identidade e auditoria no banco

Schema `vintilha_identity`, com grants próprios, sem acesso do worker:

- `access_accounts`: papel, `blocked`, `must_change_password`, `auth_valid_after`. A web não altera papel, e um gatilho recusa apagar o administrador.
- `records`: identidade, credenciais e sessões cifradas; desafios de MFA e dispositivos confiáveis ligados ao titular. Hash e sessão nunca saem para o painel.
- `audit_events`: ator, alvo, ação de lista fechada e data, gravados na transação da ação. Sem texto livre, e-mail, senha ou conteúdo financeiro. A web só tem `SELECT` e `INSERT`. Sobrevive à exclusão da conta.

## Provisório ou em aberto

- Alterar o e-mail mantém as sessões abertas.
- As tentativas de confirmação da exclusão são contadas na memória do processo e zeram ao reiniciar.
- Negativas de autorização e logins recusados não entram na trilha.
- Faltam: retenção e cópia independente da auditoria, retenção de logins, expurgo de backups após exclusão e recuperação do administrador.
