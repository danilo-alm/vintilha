# Critérios de aceite

O catálogo completo está em [requisitos funcionais](requisitos-funcionais.md). O estado por módulo e seus limites estão em [módulos persistentes](modulos-persistentes.md) e [módulos complementares](modulos-pendencias.md). Uma rota ou formulário implementado não significa, por si só, que o requisito do módulo está concluído.

## Aceite de uma funcionalidade

- O fluxo atende o requisito e cobre estados válidos, vazios, pendentes, erro, conflito, repetição e recuperação aplicáveis.
- Cálculos são determinísticos, usam precisão decimal e mostram as fontes/cobertura dos números. Ausência permanece `null` no domínio; transferências, faturas, parcelas, pendências e estornos não geram dupla contagem.
- Reimportação e sincronização preservam correções e histórico locais, inclusive quando a resposta externa vem vazia, parcial ou repetida.
- Operações privadas autorizam tenant e ator no servidor. Testes verificam tenant alheio, ID válido alheio, isolamento de relacionamentos, cache, arquivo e job.
- Persistência financeira cifra valores conforme D-36. Migrations aplicam FK, RLS, grants e remoção por cascata; testes usam PostgreSQL real quando a mudança tocar persistência.
- Interface funciona com teclado e toque, leitores de tela, celular/tablet/desktop, temas claro/escuro e pt-BR/en. Textos e mensagens mantêm paridade entre idiomas.
- Integrações dependem de adaptadores internos. Respostas, falhas e conteúdo externo não podem inventar dados, apagar histórico ou vazar segredos em logs.

As camadas e comandos de validação obrigatórios estão na [estratégia de testes](estrategia-de-testes.md). Correções e features devem seguir as instruções de `AGENTS.md`; evidências de uma camada não substituem as demais afetadas.

## Gate para dados financeiros pessoais reais em produção

**Ainda não aceito.** Desenvolvimento e homologação usam dados pessoais sintéticos, inclusive nos builds otimizados. A habilitação exige concluir e revisar todos os itens:

- KMS/IAM de produção com KEK fora do banco, `.env`, web e worker; rotação, revogação e recuperação definidas e testadas.
- Backup/restauração ponta a ponta, incluindo dados, objetos, políticas, chaves e recuperação para o tenant correto.
- PostgreSQL e object storage externos validados, roles mínimas, sem credenciais privilegiadas nos processos normais.
- Testes com múltiplos tenants cobrindo web, API/MCP, worker, arquivos, exportações, IA habilitada e exclusão por cascata.
- Operação, retenção, logs sanitizados, alertas, restauração e resposta a falhas aceitos pelo operador.
- Condições atuais dos provedores e eventual uso comercial confirmados para cada integração que será habilitada.

A homologação não substitui esse gate: as flags dela não verificam os dados inseridos.

## Antes de publicar e vender

Além do gate acima, ainda faltam:

- Confirmação de e-mail e recuperação de senha, que dependem de o dono autorizar o envio (D-50, D-59).
- Termos de uso e política de privacidade. A política traz os limites da proteção, que não estão na landing, no cadastro nem no login (D-68): nomes, datas, categorias e descrições ficam legíveis no banco de dados; o servidor lê os valores para calcular, e quem o controla poderia ter acesso a eles; quem administra os acessos não tem tela com finanças de ninguém.
- Preço, planos, forma de pagamento e eventual período de teste, ainda não decididos (D-58). Nenhum texto promete algo sobre isso.
- Termos da brapi validados para um serviço pago (D-53), e condições da Polp antes de oferecer Open Finance.
