# Painel administrativo

**Estado em 04/11/2026:** console implementado somente para desenvolvimento com dados sintéticos. Substitui a primeira fatia de `/admin` e `/admin/users`. Produção com dados reais continua bloqueada; a própria tela de Operação lista o que falta. Fronteiras e operação do beta seguem em [administração e manutenção](administracao-e-manutencao.md).

## Brainstorm: o que o admin do Vintilha precisa fazer

O ponto de partida é uma restrição do produto, não uma lista de telas: o administrador é uma única pessoa, o proprietário (D-23), e **não enxerga dinheiro de ninguém** (D-29/D-31). Painéis comuns de SaaS giram em torno de receita, uso por cliente e impersonação; aqui todos são proibidos ou não se aplicam. Sobra um trabalho claro, com quatro perguntas:

1. **Quem tem acesso e em que estado está?** O beta é fechado e as credenciais são entregues em mãos, então o admin é o caminho de entrada e de saída de cada pessoa.
2. **O sistema está de pé, e o que depende do quê?** Com conectores ainda sem adaptador (D-41), é preciso distinguir "quebrado" de "ainda não existe".
3. **O que aconteceu, e quem fez?** Um único administrador sem revisor torna a trilha a principal prestação de contas.
4. **O que falta para abrir para dados reais?** A resposta estava espalhada por vários documentos.

| Ideia                                               | Decisão       | Motivo                                                                             |
| --------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------- |
| Contas: criar, consultar, editar, excluir           | **Feito**     | Pedido do usuário                                                                  |
| Integrações: estado real de cada serviço            | **Feito**     | Pedido do usuário                                                                  |
| Auditoria: filtros, linha do tempo, exportação      | **Feito**     | Pedido do usuário                                                                  |
| Visão geral com "precisa de atenção"                | **Feito**     | Quem administra sozinho precisa saber o que olhar primeiro                         |
| Segurança: adoção de MFA, trocas pendentes, sessões | **Feito**     | Responde à pergunta 1 em agregado; só usa dados de identidade                      |
| Encerrar sessões de uma pessoa                      | **Feito**     | Primeira ação em caso de aparelho perdido, sem o peso de bloquear                  |
| Registro de login na trilha                         | **Feito**     | Sem ele não há "último login" nem atividade de acesso                              |
| Operação: versão e checklist de prontidão           | **Feito**     | Responde à pergunta 4 em um só lugar                                               |
| Pedidos de acesso                                   | Adiado        | Exige escolher um canal; continua sendo decisão do usuário                         |
| Comunicados na aplicação, modo manutenção           | Adiado        | Com poucos participantes conhecidos, o contato direto basta                        |
| Jobs e sincronização                                | Adiado        | Não há worker nem fila em execução: seria tela vazia                               |
| Consumo de IA e armazenamento por pessoa            | Adiado        | Sem provedores não há o que medir; por pessoa, exige classificar antes o metadado  |
| Backup e restauração                                | Adiado        | Não há rotina. A Operação mostra como pendência, sem indicador inventado           |
| Histórico de disponibilidade                        | Adiado        | Exige worker para medir sem ninguém olhando                                        |
| Impersonar participante                             | **Rejeitado** | Proibido por D-31                                                                  |
| Saldos, volume ou categorias agregados              | **Rejeitado** | Revelam conteúdo financeiro; RLS impede a leitura entre tenants, e isso é desejado |
| Editar segredos de integração pela tela             | **Rejeitado** | Segredos seguem o contrato de ambiente; a tela só diz se existem                   |
| Vários administradores                              | Não alterado  | D-23 e D-39 continuam valendo; o índice único do banco segue impedindo o segundo   |

## Módulos

| Rota                                | Pergunta que responde                 | Fonte dos dados                                                |
| ----------------------------------- | ------------------------------------- | -------------------------------------------------------------- |
| `/admin`                            | O que precisa da minha atenção?       | Contas, trilha e verificação de serviços da própria requisição |
| `/admin/users`, `/admin/users/[id]` | Quem tem acesso? Agir sobre uma conta | Identidade                                                     |
| `/admin/security`                   | Como está a postura de acesso?        | Identidade                                                     |
| `/admin/integrations`               | Cada serviço responde?                | Verificação na requisição e portas dos conectores              |
| `/admin/operations`                 | O que falta para produção?            | Fatos do processo e pendências documentadas                    |
| `/admin/audit`                      | O que aconteceu?                      | Trilha `audit_events`                                          |

`/admin/email` (05/11/2026) mostra a operação do [e-mail transacional](email-transacional.md#painel), com pausa, retomada e repetição de falhas auditadas, sem acesso a destinatário ou conteúdo.

## Exclusão de conta

Pedido explícito do usuário em 04/11/2026, encerrando o "não há exclusão definitiva" da primeira fatia.

**Escolha provisória, aguardando confirmação do usuário:** a exclusão é imediata e definitiva, sem período de carência, e leva junto todo o espaço financeiro da pessoa. Deixar o espaço órfão seria pior: ninguém mais poderia lê-lo, nem o titular, nem exportá-lo. A alternativa, uma carência de N dias com expurgo posterior, exige worker e continuaria pendente.

Como funciona:

1. **Confirmação:** o administrador digita a própria senha e o e-mail da conta. Cinco senhas erradas bloqueiam novas tentativas por 15 minutos naquele processo, para que uma sessão roubada não use esse endpoint para adivinhar a senha.
2. **Transação única, junto com o evento de auditoria:** remove o tenant, os registros de identidade (credencial, sessões, MFA, desafios) e a conta de acesso. Se a auditoria falhar, nada é apagado.
3. **Espaço financeiro por cascata:** toda tabela com `tenant_id` referencia `vintilha.tenants` com `ON DELETE CASCADE` (migration `0013_admin_console`). O adaptador não lê nem lista dados financeiros. A cascata também remove as DEKs do tenant.
4. **Depois do commit:** remove os objetos do prefixo `tenants/<id>/` no bucket. O armazenamento não participa da transação; se essa etapa falhar, a tela avisa. Sem as DEKs, os objetos restantes não podem mais ser decifrados, mas continuam ocupando espaço até uma limpeza manual, ainda sem rotina própria.
5. **A trilha permanece:** os eventos guardam só UUIDs e enumerações. Depois da exclusão, o nome deixa de ser resolvido e a tela mostra "Conta excluída" com o ID. O e-mail fica livre para uma nova conta.

Limites conhecidos: backups, quando existirem, ainda conterão os dados até sua retenção expirar, e a retenção não foi definida. A exclusão é do banco e do bucket da instalação; nada foi feito para provedores externos porque nenhum conector tem adaptador ainda. Ao escrever o adaptador do Pluggy, a exclusão precisa desconectar os itens da pessoa no provedor.

### O que mudou nas barreiras do banco

Isto amplia, de propósito e de forma limitada, o que a role `vintilha_web` pode fazer:

| Antes                              | Agora        | O que continua contendo                                                                                                                    |
| ---------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Sem `DELETE` em `vintilha.tenants` | Com `DELETE` | FORCE RLS: sem o tenant na transação, nenhuma linha é afetada. A web continua sem `DELETE` nas demais tabelas financeiras e sem `TRUNCATE` |
| Sem `DELETE` em `access_accounts`  | Com `DELETE` | Gatilho `protect_administrator` recusa apagar o administrador, mesmo vindo de uma role privilegiada                                        |
| `audit_events` com FK para contas  | Sem FK       | A web continua só com `SELECT` e `INSERT` na trilha                                                                                        |

As referências internas entre tabelas financeiras passaram a `DEFERRABLE INITIALLY IMMEDIATE`, mantendo a recusa de exclusão parcial. Só a transação de exclusão as adia, porque a cascata alcança tabelas irmãs em ordem não garantida. Um teste de integração falha se uma tabela nova com `tenant_id` for criada sem a cascata.

**Ao criar tabela nova com `tenant_id`:** declare `REFERENCES vintilha.tenants(id) ON DELETE CASCADE`.

## Integrações

| Estado           | Significado                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| Operacional      | Respondeu agora a uma verificação real                                                                  |
| Indisponível     | Falhou; mostra só o tipo (`timeout`, `unreachable`, `denied`, `failed`), nunca a mensagem do fornecedor |
| Não configurado  | Falta configuração para o adaptador                                                                     |
| Não implementado | Ainda não há adaptador, mesmo com credenciais definidas                                                 |

- **Banco:** consulta a versão do servidor.
- **Armazenamento:** `HeadBucket`, sem ler objeto.
- **Chaves:** cifra e decifra uma amostra pelo mesmo serviço usado em produção; prova que o provedor responde, não só que foi configurado.
- **Conectores:** perguntam à mesma porta que o produto usa, para esta tela não divergir do aviso "Serviço indisponível". Hoje os três respondem "não implementado" (D-41), e por isso a razão `not-implemented` foi acrescentada à porta: "não configurado" era impreciso.
- **Fila:** desde 05/11/2026, consulta o heartbeat do [worker](worker.md).
- **E-mail:** a web não tem a chave. Mostra o estado publicado pelo worker e o trata como indisponível depois de 15 minutos sem novidade.

Cada verificação tem limite de 3 segundos e roda em toda abertura da tela; não há histórico. Variáveis aparecem por nome e presença. Valor, tamanho, endereço e caminho de chave nunca saem do servidor.

Limite conhecido: `compose.yaml` não repassa `PLUGGY_*`, `BRAPI_API_TOKEN` e `OPENAI_*` ao processo web, então no ambiente local essas variáveis aparecem como ausentes mesmo que estejam no `.env`. Isso é correto para o processo em execução e precisa mudar junto com cada adaptador.

## Auditoria

Novos eventos: `participant.updated`, `participant.sessions_revoked`, `participant.deleted` e `session.started`. O último é gravado na mesma transação que cria a sessão, ou seja, só depois de eventual MFA; renovações não contam.

Filtros: categoria (contas, segurança, acesso), ação, conta (como ator ou alvo) e período, com datas no fuso da interface. A paginação usa cursor opaco. O CSV respeita os filtros, traz só IDs, datas e enumerações, e recusa com erro acima de 5.000 linhas em vez de cortar a trilha sem avisar.

Seguem pendentes: negativas de autorização e falhas de login não são gravadas, a retenção não foi definida e não há cópia independente.

## Decisões provisórias

Aguardam confirmação do usuário:

- Exclusão imediata, sem carência, levando todo o espaço financeiro.
- Editar o e-mail mantém as sessões abertas: mudar como a pessoa é identificada não encerra o que ela está fazendo. O login passa a aceitar só o e-mail novo.
- O limite de tentativas fica em memória do processo e zera ao reiniciar. Basta para o processo único do beta.
- O registro de logins cresce sem limite até haver política de retenção.

## Validação — 04/11/2026

Executados com dados sintéticos: testes de unidade, API e componentes, integração em PostgreSQL real, `tests/e2e/administration.test.ts` e `tests/e2e/page-audit.test.ts`. As telas foram conferidas em 360, 768 e 1440, claro e escuro, com instalação vazia, nome de 80 caracteres, e-mail de mais de 200, conta bloqueada, troca pendente, 12 sessões e conta excluída. Isso não é aceite operacional de produção.

Não exercitados contra um serviço real: a verificação do bucket e a limpeza de objetos têm só teste de unidade, porque o ambiente e2e não recebe bucket. O aviso de limpeza pendente é coberto no caso de uso e na integração, sem teste na tela renderizada. Nenhum provedor externo foi chamado.
