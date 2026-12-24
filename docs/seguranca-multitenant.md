# Segurança multi-tenant

Quem acessa o quê, o que é protegido e onde. Tabelas e roles: [RLS](rls.md). Formato e chaves: [criptografia](criptografia-e-chaves.md). O que bloqueia dados reais: [critérios de aceite](entrega-e-aceite.md).

## Fronteiras de acesso

- Cada pessoa tem um único tenant exclusivo (D-29). Toda operação privada exige autorização do titular e escopo explícito no caso de uso, no adaptador, na fila, no arquivo e no cache. ID ou tenant enviado pelo cliente não comprova autorização.
- O login acontece antes de existir contexto de tenant. Estar autenticado não basta: o servidor revalida titularidade, papel, bloqueio, troca de senha pendente e capacidade em cada operação.
- Dentro de um pedido HTTP, a sessão é conferida no começo e de novo antes de a resposta sair (`withRequestSession`); as leituras do meio reaproveitam a conferência por até 5 s. Toda escrita confere outra vez logo antes do commit. Sessão revogada ou conta bloqueada no meio do pedido não grava e não recebe a resposta. O reaproveitamento vale por credencial e só naquele pedido: não há cache de sessão no cookie, em Redis nem entre pedidos.
- Leituras de identidade usam transação `REPEATABLE READ READ ONLY`, sem a trava global das escritas de identidade.
- O administrador não tem tenant e não acessa finanças (D-31). Ver [administração](administracao-e-manutencao.md).
- O worker reconstrói um acesso limitado ao proprietário, tenant e finalidade da tarefa, e revalida a elegibilidade antes de gravar.
- Um token de API só lê, dentro dos seus escopos ([API pública](api-publica.md)).

Rotas de entrada: `/` é pública; `/register` cria o participante; `/login` autentica; `/api/access/destination` devolve o destino permitido (`/app`, `/admin` ou `/change-password`).

## O que é protegido

| Dado | Tratamento |
| --- | --- |
| Valores financeiros (valor, saldo, limite, custo, quantidade, meta) | Cifrados com a chave do tenant (D-36). O [mapa por tabela](modulos-persistentes.md#política-de-cifra-d-36) diz o que é legível |
| Datas, categorias, nomes, descrições, vínculos | Legíveis, para consulta |
| Anexos e PDFs | Cifrados por inteiro antes do upload a bucket privado |
| E-mail de cadastro | Legível no índice de localização, por aprovação expressa. A exceção não vale para outros campos |
| Senha | Hash, dentro de registro cifrado |
| Nome, sessões, tokens, TOTP e códigos de recuperação | Registro de identidade cifrado; não aparecem em respostas administrativas nem em logs |
| Papel e estados de acesso, IDs, tenant | Legíveis, no mínimo necessário |
| Cotações e catálogo de tickers | Públicos, sem tenant, em cache compartilhado ([dados de mercado](dados-de-mercado.md)) |
| Contadores de limite | Só um resumo com chave, sem e-mail, endereço ou sessão |

Logs, erros, filas e auditoria carregam referências sanitizadas, nunca conteúdo financeiro, segredo ou payload de fornecedor. Segredos externos ficam só no processo que os usa.

O backend autorizado pode decifrar. Não alegue ponta a ponta, operação integralmente local nem proteção contra quem controla o backend ou as permissões das chaves.

## Dados no navegador

- As entidades sincronizadas ficam **só na memória da aba autenticada**, com escopo no tenant. Nada vai para localStorage, IndexedDB ou service worker.
- Logout, sessão expirada, troca obrigatória de senha, troca de tenant e desmontagem da área privada limpam tudo e avisam as outras abas. `403 forbidden` por falta de permissão não encerra a sessão.
- Toda resposta privada leva `Cache-Control: private, no-store`, e o `fetch` usa `cache: no-store`.
- `GET /api/sync/snapshot` e `/api/sync/changes` aceitam só a sessão por cookie. Cada coleção exige a capacidade de leitura do módulo: o snapshot recusa o pedido inteiro e o feed omite a coleção. O registro de mudanças guarda só metadados.
- Ficam fora da sincronização: Open Finance, conteúdo de relatório, tokens de API e registros de idempotência.

Como funciona: [sincronização por entidades](sincronizacao-por-entidades.md).

## Fornecedores

Cada um recebe o mínimo: brapi, só identificadores públicos de ativos; Polp, só dados fictícios do sandbox, sem CPF persistido; OpenAI, nada hoje e, quando habilitada, apenas o contexto autorizado. Nenhum fluxo envia e-mail. Estado atual em [conectores](conectores-externos.md).
