# Melhorias locais derivadas da análise comparativa

Referência: **02/11/2026**. Complementa a [análise dos quatro projetos](analise-comparativa-financas-pessoais.md), o [ciclo de lançamentos](ciclo-local-contas-lancamentos.md) e a [interface funcional](interface-funcional.md). O usuário autorizou analisar os projetos por subagentes e melhorar diretamente o Vintilha. O checkout continha alterações locais anteriores; elas foram preservadas. Não houve cópia de implementação ou assets upstream, troca de stack, alteração das decisões D-01 a D-33 ou implantação externa.

Atualização posterior em 02/11/2026: por solicitação do usuário, a categorização em lote e seus checkboxes, componente, caso de uso e endpoint foram removidos. RF-02 continua prevendo edição em lote como requisito futuro; ela não está implementada no fluxo atual. As seções abaixo descrevem apenas as melhorias mantidas; os resultados de execução registram a versão anterior à remoção e não são aceite da versão atual.

## Fluxos entregues e fronteiras

Em `/sandbox/transactions`, as consultas rápidas de pendentes/sem categoria usam filtros GET existentes. Mantêm conta, instituição, período, texto, faixa de valor, origem e tags. A de pendentes substitui o status; a de sem categoria substitui a categoria e remove o filtro de natureza para não ficar presa a transferências. Outros filtros podem restringir o resultado a vazio, com opção de limpeza. “Sem categoria” agora exclui transferências próprias em qualquer consulta, inclusive API e links de gráfico.

A lista apresenta contraparte quando preenchida, categoria para receitas/despesas e nomes das tags. O resultado informa quantas operações corresponderam, independentemente do número de pontas de uma transferência. Contas arquivadas continuam disponíveis no histórico. O modo visual de privacidade mantém o mascaramento dos valores.

## Exportação CSV de movimentos

`GET /api/sandbox/transactions/export` usa os mesmos filtros/consulta autorizada da listagem. Exige sessão e permissões de leitura; IDs alheios são recusados; a resposta é `private, no-store`, `text/csv; charset=utf-8`, `nosniff` e download com nome fixo sem dados privados. A geração ocorre em memória, sem persistir arquivo ou usar storage externo. O domínio serializa os dados recebidos; não acessa banco, sessão ou HTTP.

A interface apresenta uma confirmação própria, conforme RF-24: informa que valores, descrições, notas, categorias e tags estarão no arquivo mesmo com privacidade visual ativa. O link de download aparece depois de abrir essa confirmação. Abrir/cancelar e o foco têm cobertura de teclado e localização.

O arquivo é um recorte de movimentos sintéticos, **não backup completo nem formato de importação**. Contém uma linha por ponta que corresponde aos filtros:

- Receita tem sinal positivo e despesa negativo. Transferência consolidada pode ter duas linhas com o mesmo `entry_id` e sinais opostos; recorte por conta/data pode conter apenas uma. Não somar transferências como consumo.
- Efetivados e pendentes são exportados quando incluídos na consulta, com `status` explícito. Somar todas as linhas sem filtrar status não reproduz os indicadores de efetivados.
- Cabeçalho estável em inglês, datas ISO e decimais com ponto independem do idioma da interface. Valores financeiros nunca são convertidos em float.
- Células são citadas e aspas duplicadas; vírgulas/aspas do texto são preservadas. Campos textuais que podem iniciar fórmula recebem apóstrofo de proteção. A transformação é intencional e documentada; não é round-trip sem perdas para reimportação. Valores numéricos negativos legítimos conservam seu sinal.
- UTF-8 com BOM e CRLF favorece leitura por planilhas. O delimitador fixo é vírgula; abertura automática pode depender da configuração regional do aplicativo consumidor.

| Colunas                                                            | Significado                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `schema_version`                                                   | `vintilha-movements-v1`; identifica o formato tabular.                                                                   |
| `entry_id`, `entry_version`                                        | Operação vinculada e versão corrente.                                                                                    |
| `account_id`, `account_name`, `movement_date`                      | Conta e data da ponta correspondente ao recorte.                                                                         |
| `kind`, `status`, `signed_amount`, `currency`                      | Natureza, estado e valor decimal com sinal; BRL neste ciclo.                                                             |
| `description`, `payee`, `notes`, `category`, `tags_json`, `origin` | Classificação corrente e origem manual; tags são array JSON dentro da célula CSV. Não inclui original completo/revisões. |
| `coverage`, `filters_json`, `generated_at`                         | Cobertura `partial-synthetic`, filtros normalizados e instante de geração.                                               |

Uma consulta vazia exporta apenas cabeçalho, sem fabricar valores ou registros. Não há linha para metadados de um conjunto vazio. Exportação integral, restauração, arquivos persistidos, PDF, ofx/csv de entrada e integrações continuam pendentes.

## Implementação

- `src/modules/transactions/application/ledger.ts`: consulta de sem categoria e exportação autorizada.
- `src/modules/transactions/domain/export.ts`: serialização CSV e proteção de células textuais, sem infraestrutura.
- `src/app/api/sandbox/transactions/export/route.ts`: cabeçalhos privados do download.
- `src/modules/transactions/components/entry-list.tsx`, `export-movements.tsx` e `src/app/sandbox/transactions/page.tsx`: contexto da lista, confirmação de exportação e filtros.
- `tests/unit/ledger.test.ts` e `tests/e2e/research-improvements.spec.ts`: recortes, isolamento, exportação e jornadas mantidas.

## Critérios e evidências de validação

| Área      | Critérios cobertos                                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acesso    | Sessão ausente/forjada e leitura negada; IDs de conta de outro tenant; contexto do servidor; export sem cache público.                                                                                                            |
| Recortes  | Pendentes/efetivados; sem categoria exclui transferência; conta e datas preservadas; uma operação versus duas pontas; gráficos/evidências continuam da mesma consulta.                                                            |
| CSV       | Vírgulas/aspas, prefixos de fórmula, nomes/categorias/notas, sinal e centavos exatos até valor grande; pendentes identificados; recorte de uma ponta; vazio; filtros e data; isolamento entre tenants; download após confirmação. |
| Interface | pt-BR/en × claro/escuro × 360/768/1440; confirmação/cancelamento de CSV com privacidade ativa; download real; reflow; axe nos tamanhos 360/1440 e ausência de erro JavaScript.                                                    |

### Execuções e resultados — 02/11/2026

- `npm run test`: **56/56** passaram, contra 51 existentes no inventário inicial. Cinco cenários novos cobrem lote/atomicidade/histórico, recorte sem categoria e CSV/isolamento/fórmulas; os casos de autorização existentes também foram ampliados para os novos métodos.
- `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e -- tests/e2e/research-improvements.spec.ts`: **14/14** passaram no código final, em 44,6 s. São 12 combinações de idioma/tema/tela, um cenário de API/acesso/conflito/CSRF e um cenário de foco ao esvaziar o recorte. Download real e conteúdo foram conferidos; axe rodou nas oito combinações de 360/1440 sem violações nas regras executadas.
- A execução integral `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` teve **117/118** aprovados: todos os **104 cenários anteriores** e 13 novos. Um dos novos falhou na auditoria axe após o primeiro download. O trace mostrou recompilação Fast Refresh da rota de exportação durante a análise, com destruição do contexto de execução. A preparação do teste passou a consultar a rota antes de montar a página; não foram acrescentados retries, pausas fixas ou supressão de erros. A matriz final de 14/14 acima inclui a correção. Não foi repetida outra suíte integral após essa alteração restrita à preparação do teste.
- `npm run typecheck`, `npm run lint`, `npm run check:messages`, `npm run format:check` e `npm run build`: passaram. **402 chaves** pt-BR/en equivalentes e não vazias. O build de produção compilou/tipou as novas rotas. Após restaurar os caminhos dev do arquivo gerado `next-env.d.ts`, `npx tsc --noEmit` também passou.
- Capturas finais pt-BR clara em 360 px e inglês escuro em 1440 px foram abertas e inspecionadas. Os arquivos de teste ficam em `test-results`; não são assets do produto. Não houve teste manual em dispositivo físico ou leitor de tela.
- Documentação: **234 referências** a arquivos/diretórios nos quatro SHAs foram conferidas contra os clones, sem alvo ausente; links locais/âncoras e `git diff --check` foram validados. Revisão independente adicional encontrou falta de confirmação do CSV e de restauração de foco; ambos foram corrigidos e verificados pelos testes finais.

Nenhum teste upstream é contado como executado; validação em memória e Chrome não comprova Better Auth, RLS, criptografia, persistência, outros navegadores ou dispositivos físicos. Não houve rebuild Docker, deploy, uso de credenciais, conexão bancária ou chamada de IA nesta entrega.

## Limites preservados

Espaço em memória, sintético, temporário e recusado em produção; não usar dados reais. A categorização em lote permanece apenas como requisito RF-02 futuro e não está implementada. Os atalhos não concluem fila RF-04. CSV não conclui RF-12/21/29. Saldos, cartões/faturas, planejamento, investimentos e demais módulos continuam no [plano](plano-implementacao.md), junto da frente de identidade/persistência protegida. Não foram aprovados novos metadados legíveis, fornecedor ou política de chaves.
