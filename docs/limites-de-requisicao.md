# Limites de requisição (D-57)

Impedem tentativa e erro de senha, laços e scripts que consomem o servidor, sem atrapalhar o uso normal. A regra fica em `src/modules/limits/limits.ts`; os contadores, em `src/adapters/limits`.

| Regra                  | Limite       | Conta por                        | Onde                                                                 |
| ---------------------- | ------------ | -------------------------------- | -------------------------------------------------------------------- |
| `attempt`              | 10 em 15 min | conta (e endereço, se conhecido) | entrada, segundo fator, troca de senha e ações que confirmam a senha |
| `attemptAccount`       | 50 em 15 min | conta, somando endereços         | entrada e segundo fator, com endereço conhecido                      |
| `attemptAddress`       | 100 em 5 min | endereço                         | entrada e segundo fator, com endereço conhecido                      |
| `attemptEveryone`      | 300 por min  | todos juntos                     | entrada e segundo fator, sem endereço conhecido                      |
| `registration`         | 10 por hora  | endereço                         | cadastro, com endereço conhecido                                     |
| `registrationEveryone` | 60 por hora  | todos juntos                     | cadastro, sem endereço conhecido                                     |
| `read`                 | 600 por min  | pessoa                           | leituras                                                             |
| `write`                | 180 por min  | pessoa                           | escritas                                                             |
| `heavy`                | 40 por min   | pessoa                           | arquivos, exportações, relatórios, importações e provedores externos |
| `token`                | 120 por min  | token                            | API pública e MCP                                                    |

- Acima do limite, a resposta é `429` com `{"error":"rateLimited"}` e `Retry-After` em segundos. A entrada mostra quantos minutos esperar.
- A tentativa é contada antes de verificar a senha. Uma entrada concluída zera a contagem; senha certa que ainda pede o segundo fator não zera.
- O limitador do Better Auth fica desligado: sem endereço confiável, ele usa um contador único para todas as pessoas.
- A chave é um HMAC. O Redis não recebe e-mail, endereço, sessão nem identificador. Se o Redis cair, cada processo conta em memória.
- `CLIENT_ADDRESS_HEADER` só deve ser preenchido quando um proxy próprio grava esse cabeçalho. Vale o último valor da lista, que é o acrescentado pelo proxy.
- Em desenvolvimento os limites ficam desligados; `REQUEST_LIMITS=on` liga. Em produção real não há como desligar.
- Páginas e requisições sem sessão válida não passam por esses contadores. Proteção contra volume bruto cabe ao proxy da frente.

Critérios: [OWASP API4:2023](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/) e [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), que recomenda contar falhas por conta, e [limites do Better Auth](https://better-auth.com/docs/concepts/rate-limit), consultados em 22/12/2026. Os números são ponto de partida, a rever com uso real.
