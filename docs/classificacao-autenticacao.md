# Classificação da autenticação

O e-mail de cadastro permanece legível para localizar a conta, por aprovação expressa do usuário. Essa exceção não autoriza expor informações financeiras, tokens ou outros dados privados.

| Dado | Tratamento atual |
| --- | --- |
| E-mail de cadastro | Legível no índice de lookup; normalização e unicidade são mantidas no banco. |
| IDs, tenant, papel e estados técnicos de acesso | Legíveis e limitados ao mínimo necessário para autenticar e autorizar. |
| Senha | Armazenada por hash apropriado, nunca como texto claro; o registro de autenticação também segue a proteção definida para identidade. |
| Nome, sessões, tokens, TOTP e códigos de recuperação | Protegidos conforme o esquema de identidade; não aparecem em DTOs administrativos ou logs. |
| Dados financeiros | Valores cifrados conforme D-36; esta classificação não altera essa regra. |

O login ocorre antes da obtenção do contexto financeiro. Uma identidade autenticada não concede acesso a um tenant: o servidor revalida titularidade, papel, sessão e capacidades em cada operação. Consulte a [fundação persistente](fundacao-persistente.md), a [segurança multi-tenant](seguranca-multitenant.md) e [RLS](rls.md) para os limites e o esquema atuais.

A liberação de dados financeiros reais continua condicionada ao [aceite operacional e de recuperação](entrega-e-aceite.md).
