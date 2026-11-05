# Classificação da autenticação

Revisão de 02/11/2026 solicitada pelo usuário antes de Better Auth. O usuário aprovou o relatório com a alteração explícita de **manter e-mail legível**, pois a proteção prioritária é financeira e há intenção futura de planos pagos. Os demais campos mantêm a proteção descrita. A classificação não implica produção pronta, contrato comercial Pluggy ou escolha de cobrança.

O schema lógico foi conferido no [núcleo oficial Better Auth](https://better-auth.com/docs/concepts/database) e no [plugin TOTP](https://better-auth.com/docs/plugins/2fa), em 02/11/2026. O schema físico proposto abaixo é específico do Vintilha; o adapter padrão Drizzle não atende sozinho a esta proteção.

## Campos físicos propostos

| Registro | Colunas legíveis propostas | Dentro do envelope privado |
| --- | --- | --- |
| Usuário | UUID aleatório, tenant exclusivo, **e-mail**, revisão, criação/atualização técnica, estado de acesso, papel operacional mínimo | Nome, verificação de e-mail; imagem não é carregada remotamente |
| Lookup de login | E-mail normalizado com unicidade, conforme exceção expressa do usuário | Não é necessário HMAC para esconder o e-mail |
| Sessão | UUID, UUID usuário, revisão, criação/atualização, expiração/revogação técnica; HMAC do token para lookup | Token, endereço IP e user agent quando necessários; preferir não coletar estes dois últimos |
| Credencial local | UUID, UUID usuário, revisão e horários técnicos | Hash de senha apropriado, identificador do método e dados relacionados; senha original nunca é persistida |
| Verificação/recuperação | UUID, propósito técnico, expiração, revisão, HMAC do identificador de lookup | Identificador original e valor/estado privado necessários; não salvar código utilizável em claro |
| TOTP | UUID, UUID usuário, revisão, estado habilitado/verificado, contador de falhas e bloqueio até horário técnico | Segredo TOTP; códigos de recuperação tratados como verificadores unidirecionais quando suportado, adicionalmente protegidos no envelope |
| Envelope | Formato, versão, ID de chave, DEK protegida, nonce/tag/ciphertext | Todo o conteúdo acima classificado como privado |

`accountId` do provedor local será o UUID estável interno. Login social/OAuth, passkeys, OTP por e-mail/SMS e dispositivos confiáveis não serão habilitados por consequência da adoção de Better Auth. Se introduzidos, exigem mapa de campos/fluxos próprio. Tokens OAuth, refresh tokens, id tokens, escopos e identificadores de terceiros não ganham exceção em claro.

## Vazamento, chaves e limites

A classificação expõe e-mail, quantidade de usuários, relações usuário/sessão, atividade, vencimentos e estado de segurança. O usuário autorizou a exposição do e-mail; isso não autoriza expor dados financeiros por associação. HMAC de tokens permite igualdade sem proteger contra comprometimento da chave. Normalização do e-mail deve ser consistente em criação/login/alteração, sem regras particulares de um provedor por inferência.

Lookup de login ocorre pelo e-mail legível antes de conhecer o tenant. Lookup de sessão/verificação ainda exige proteção específica para o token; sua chave de índice é separada das DEKs financeiras e versionada. Depois do lookup, o adaptador abre somente a identidade necessária à autenticação; isso não concede acesso financeiro. O vínculo exclusivo usuário↔tenant é criado por provisionamento operacional controlado. Não resolver bootstrap com uma DEK global financeira.

O repositório de autenticação terá grants próprios e operações restritas. Não recebe acesso irrestrito às tabelas financeiras nem um contexto de tenant do cliente. Grants finais, proteção do segredo Better Auth, IAM/recuperação e rotação dos índices ainda exigem desenho/testes. O protótipo precisará cobrir lookup, alteração de e-mail, revogação, recuperação, TOTP, concorrência e plugins sem vazamento de plaintext. A aprovação desta tabela autoriza esse protótipo sintético, não produção com dados reais.

## Alternativas e recomendação

Registro histórico da revisão: a recomendação foi aceita com e-mail legível, conforme a instrução explícita no início desta página. A implementação e o mapa físico final deste ciclo estão na [fundação persistente](fundacao-persistente.md). Better Auth 1.7.15 não aceita a opção `hashed` para códigos de recuperação; usa-se a opção `encrypted` dentro do envelope, sem alegar hash unidirecional implementado para esses códigos.

- **Recomendação:** aprovar a classificação acima para a prova sintética; validar um adaptador cifrado e apresentar os grants/índices físicos antes de dados reais. Mantém a proteção exigida, com maior complexidade no adaptador e na recuperação.
- **Alternativa:** continuar a revisão antes de implementar identidade persistente. Evita fixar prematuramente índices/estados; mantém bloqueados Better Auth e jornadas com dados reais. Os ciclos locais independentes continuam.
- **Não recomendada:** manter e-mail, nome e tokens em claro no adapter padrão. Exige flexibilizar proteção e não está autorizada pelas decisões atuais.
