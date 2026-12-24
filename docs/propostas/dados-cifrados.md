# Proposta: ler, decifrar, sincronizar e gravar dados financeiros

Análise e proposta sobre o commit `3256288`. O Danilo aprovou as cinco etapas, sem mudar D-36, sem paginação e sem resumos mensais. O código delas existe e o resultado está na [seção 10](#10-resultado-das-cinco-etapas). As seções 1 a 8 descrevem o código **antes** das etapas; os números de linha são daquele commit.

## Resumo

**O problema não é a cifra. É ler e repetir trabalho demais.**

- **Gravar.** Criar um lançamento lê e abre tudo o que a pessoa já registrou. Com 20 mil lançamentos leva 1,5 segundo no servidor. Lendo só o necessário, um protótipo levou 0,04 segundo.
- **Conferir a sessão.** O servidor confere quem está logado 10 vezes para criar um lançamento e 19 vezes para abrir o Início. Com o banco em outra máquina, isso vira a maior parte da espera, mesmo para quem tem poucos dados.
- **Calcular na tela.** Um cálculo de "possíveis transferências" cresce rápido demais. Com 20 mil lançamentos, o cálculo do Início leva 12 segundos. O mesmo resultado sai com muito menos trabalho.
- **Avisos.** O worker relê tudo de cada pessoa a cada minuto, mesmo sem mudança.
- **Um defeito encontrado:** importar um arquivo de 3.000 linhas falha, embora o produto aceite até 5.000.

**O que não é problema até 20 mil:** abrir e decifrar o histórico. O servidor leva cerca de meio segundo. Por isso não recomendo agora paginar o histórico, criar resumos mensais ou guardar dados abertos no servidor. Essas opções podem gerar total incompleto ou desatualizado, e o ganho não compensa.

**Recomendação:** cinco etapas pequenas, sem mudar o que é cifrado (D-36). Primeiro os dois defeitos, depois a sessão, depois a gravação parcial, o worker e o tamanho da resposta.

Para dar escala: com 100 a 150 lançamentos por mês, 5 mil levam de 3 a 4 anos.

## 1. Como funciona hoje

Conferido no código. "N" é o total de lançamentos ativos da pessoa.

Exemplo com 5 mil lançamentos. Medido, sem contar o HTTP do Next.js.

| Operação | Consultas (finanças + sessão) | Linhas lidas | Valores decifrados | Lido do banco | Trava |
| --- | --- | --- | --- | --- | --- |
| Abrir Lançamentos | 16 + 119 | 5.056 | 5.000 | 10 MB | só a da sessão |
| Abrir Início | 34 + 323 | 6.123 | 6.067 | 12 MB | só a da sessão |
| Criar | 34 + 170 | 8.212 | 8.151 | 14 MB | pessoa e módulo |
| Editar | 33 + 170 | 8.221 | 8.159 | 14 MB | pessoa e módulo |
| Excluir | 25 + 119 | 8.219 | 8.163 | 14 MB | pessoa e módulo |
| Salvar uma regra | 26 + 119 | 8.224 | 8.164 | 14 MB | pessoa e módulo |
| Importar 1.000 linhas | 1.040 + 221 | 11.612 | 11.542 | 23 MB | pessoa e módulo |

Criar também cifra 2 valores e devolve 2,5 KB. A gravação passa de 5 mil valores porque lê ainda os arquivos já importados e as impressões digitais dos pedidos antigos.

A tela faz assim:

- Ao abrir, pede só as coleções da página. O Início pede 28 ([entity-selectors.ts:325](../../src/lib/entity-selectors.ts)).
- Depois de 1,5 segundo, busca as outras coleções. A cada 30 segundos, pergunta o que mudou ([private-query-client.tsx:84](../../src/lib/private-query-client.tsx)).
- Toda mudança recalcula a visão inteira da página.

O que o mapa mostra, além do que já se sabia:

- **A carga da gravação é maior que a da leitura.** `changeIn` chama `load` com `includeLazy = true` ([state-store.ts:243](../../src/adapters/postgres/state-store.ts)). Isso traz também todos os arquivos já importados, linha a linha, e a impressão digital de todos os pedidos antigos. Salvar uma regra, que não toca em nenhum lançamento, custa o mesmo.
- **Depois de ler, o servidor compara tudo.** Ele copia o estado inteiro (`structuredClone`, linha 244) e, para cada registro, faz mais duas cópias e dois textos com as chaves em ordem (`fingerprint`, linha 317), só para descobrir qual mudou.
- **O teto de lançamentos também conta em memória**: `state.entries.length` contra 20.000 ([ledger.ts:36](../../src/modules/transactions/commands/ledger.ts)).
- **A sessão é conferida muitas vezes por pedido.** `authorize` roda no começo e, para cada permissão, antes e no fim de cada transação ([tenant-database.ts:96 e 136](../../src/adapters/postgres/tenant-database.ts)). Cada conferência faz 17 consultas.
- **Essas conferências entram em uma fila única para o produto inteiro.** Toda transação de identidade pega a mesma trava fixa ([encrypted-store.ts:71](../../src/adapters/identity/encrypted-store.ts)). A sessão de uma pessoa espera a de todas as outras. O comentário do próprio arquivo diz que essa primeira versão preferiu correção a volume.
- **O worker é o maior leitor.** A cada 60 segundos ele pede `notifications.refresh` para até 100 pessoas, mesmo que nada tenha mudado ([worker.ts:155](../../src/bootstrap/worker.ts)). Cada execução lê o histórico inteiro várias vezes, porque agenda, orçamentos, projeção e revisão carregam cada um a sua cópia.
- **O Open Finance grava um lançamento por vez**, cada um com a carga inteira ([application.ts:755](../../src/modules/open-finance/application.ts)). Só o sandbox usa isso hoje.
- **A janela por período já existe, pela metade.** `readLedger` aceita datas, e só as linhas do período são decifradas. Só a consulta de lançamentos (`ledger.query`, também usada pela API pública e por relatórios) usa.

### Trava e concorrência

- Gravações da mesma pessoa no mesmo módulo esperam uma pela outra (trava por pessoa e módulo, [state-store.ts:240](../../src/adapters/postgres/state-store.ts)). Isso está certo e deve continuar: é o que impede pagar a mesma fatura duas vezes.
- Pessoas diferentes não disputam a trava financeira, mas disputam a trava única da sessão, as 5 conexões financeiras e as 3 de identidade ([application.ts:70](../../src/bootstrap/application.ts)), e o mesmo processador: decifrar e comparar param o processo inteiro enquanto rodam.

## 2. Medições

Dados sintéticos, em PostgreSQL 18 descartável. Mediana de 5 repetições (2 no worker e na importação). Máquina: Apple M5, 16 GB, com carga baixa. A faixa de "20 mil" usa 19.900 lançamentos, para sobrar espaço até o teto.

### Tempo no servidor, com o banco na mesma máquina

| Medido, em milissegundos | 1 mil | 5 mil | 20 mil |
| --- | --- | --- | --- |
| Abrir Lançamentos | 39 | 112 | 404 |
| Abrir Início | 88 | 172 | 507 |
| Criar | 138 | 398 | 1.472 |
| Editar | 113 | 442 | 1.463 |
| Excluir | 105 | 404 | 1.442 |
| Salvar regra | 111 | 417 | 1.550 |
| **Protótipo:** criar lendo só o necessário | 41 | 36 | **40** |
| **Protótipo:** editar lendo só o necessário | 47 | 33 | **38** |
| Consulta de um mês pela API | 39 | 41 | 35 |
| Worker: avisos de uma pessoa | 600 | 2.540 | 17.390 |

### Onde vai o tempo, com 20 mil

| Medido, em milissegundos | Abrir Lançamentos | Abrir Início | Criar |
| --- | --- | --- | --- |
| Total | 404 | 507 | 1.472 |
| Consultas de finanças | 92 | 108 | 144 |
| Consultas de sessão | 27 | 57 | 40 |
| Decifrar | 165 | 179 | 243 |
| Copiar o estado | 0 | 0 | 390 |
| Resto: interpretar, validar, comparar e montar | 120 | 163 | 655 |

As partes foram cronometradas em separado, e o resto é a diferença. Na criação, **copiar e comparar custa mais que banco e cifra juntos.** Em um teste isolado, a comparação de hoje levou 575 ms; uma equivalente mais simples levou 51 ms.

### Com o banco em outra máquina

Atraso simulado em cada consulta, com 1 mil lançamentos. Pedi 2 ms; na prática deu perto de 3 ms. A produção prevê banco externo (D-15), mas o atraso real ainda é desconhecido.

| Medido, em milissegundos | Sem atraso | Com atraso | Desse total, sessão |
| --- | --- | --- | --- |
| Uma conferência de sessão | 4 | 49 | 48 |
| Abrir Lançamentos | 39 | 455 | 354 |
| Abrir Início | 88 | 1.137 | 947 |
| Criar | 138 | 706 | 494 |
| Protótipo: criar lendo só o necessário | 41 | 618 | 498 |
| Worker: avisos de uma pessoa | 600 | 5.330 | 4.364 |

Aqui a gravação parcial quase não ajuda sozinha. **Para quem tem poucos dados, a sessão pesa mais.** Todo cliente novo começa assim.

### Tamanho e memória

| Medido | 1 mil | 5 mil | 20 mil |
| --- | --- | --- | --- |
| Resposta de Lançamentos, aberta (compactada) | 1,5 MB (0,1) | 7,5 MB (0,5) | 29,7 MB (1,9) |
| Resposta do Início, aberta (compactada) | 1,7 MB (0,1) | 8,6 MB (0,6) | 34 MB (2,6) |
| Lançamentos sem o histórico de revisões | 0,9 MB | 4,7 MB | 18,7 MB |
| Pico de memória: processo parado | 218 MB | 217 MB | 217 MB |
| Pico: abrir Início | 226 MB | 311 MB | 621 MB |
| Pico: criar | 246 MB | 325 MB | 702 MB |
| Pico: 5 criações juntas | 279 MB | 522 MB | 1.146 MB |

Os dados sintéticos se repetem e compactam bem. Dados reais devem ficar maiores depois de compactados.

### Ao mesmo tempo

"Parada" é o maior tempo em que o servidor não atendeu mais ninguém.

| Medido, em milissegundos | Primeira resposta | Última resposta | Parada |
| --- | --- | --- | --- |
| Mesma pessoa, 5 criações, 1 mil | 226 | 502 | 55 |
| Mesma pessoa, 5 criações, 5 mil | 452 | 1.866 | 236 |
| Mesma pessoa, 5 criações, 20 mil | 1.493 | 6.935 | 899 |
| 5 pessoas criando, 5 mil cada | 1.891 | 1.896 | 363 |
| 5 pessoas abrindo o Início, 5 mil cada | 585 | 642 | 112 |

Nenhum pedido deu erro. O custo é a espera.

### Cálculo da tela

Rodado em Node, sem navegador. Um celular deve ser mais lento.

| Medido, em milissegundos | 1 mil | 5 mil | 20 mil |
| --- | --- | --- | --- |
| Calcular o Início | 98 | 1.017 | **12.082** |
| Calcular Lançamentos de um mês | 8 | 15 | 33 |
| Calcular Lançamentos, todos | 24 | 122 | 524 |
| Possíveis transferências, hoje (teste isolado) | 18 | 504 | **8.963** |
| Possíveis transferências, só datas próximas (teste isolado) | 3 | 13 | **100** |

Em testes com muitos valores repetidos, as duas versões deram a mesma lista, com 3, 31 e 201 pares. **Estimativa:** com a correção, o Início cairia para cerca de 0,5 segundo com 5 mil e 3 segundos com 20 mil. O que sobra precisa ser medido depois.

### Importação

| Arquivo, com 1 mil lançamentos já registrados | Resultado |
| --- | --- |
| 100 linhas | 198 ms |
| 1.000 linhas | 591 ms, 1.040 consultas de finanças |
| 2.000 linhas | 1.196 ms |
| 3.000 linhas | **falha** |
| 5.000 linhas | **falha** |

Gravar 1.000 linhas uma a uma levou 160 ms. Em um comando só, 10 ms. Com atraso de rede: 3.094 e 36 ms.

### Worker

**Estimativa:** 100 pessoas com 5 mil lançamentos pedem perto de 250 segundos de trabalho, e a rotina se repete a cada 60. Uma por vez, ele não daria conta.

### Como repetir

Precisa do Docker ligado. O script cria o próprio banco, só nesta máquina, e o remove no fim.

```sh
node scripts/medicao-dados-cifrados/run.mjs
```

```sh
SIZES=1000 REPEATS=3 LATENCIA_MS=2 node scripts/medicao-dados-cifrados/run.mjs
```

```sh
node --import tsx scripts/medicao-dados-cifrados/tela.mts 20000
```

O segundo argumento do último comando limita os valores possíveis e cria pares: `tela.mts 3000 50`.

## 3. O que obriga a carregar tudo

"Menor conjunto" é o que a regra precisa para dar a mesma resposta de hoje.

| Regra | Hoje | Menor conjunto | Coluna legível já basta? |
| --- | --- | --- | --- |
| Repetição do pedido (idempotência) | todos os pedidos | o pedido com aquele ID e o lançamento dele | sim |
| Conferir versão ao editar ou excluir | todos os lançamentos | o próprio lançamento | sim |
| Excluir | tudo | o lançamento e os anexos dele | sim |
| Desfazer exclusão | tudo e a lápide | a lápide, etiquetas, a conciliação e a edição em lote ligadas a ela; mesma origem importada; pagamentos da mesma fatura | não para "mesma origem importada" |
| Regras automáticas ao criar | todas as regras | todas as regras ativas (até 200, sem valor cifrado) | sim |
| Aplicar uma regra ao histórico | tudo | lançamentos cujo texto casa. O texto é legível, mas maiúscula e acento são tratados em código | sim, lendo os textos e abrindo só os que casam |
| Categorias e etiquetas existem | todas | todas (até 200, sem valor cifrado) | sim |
| Remover uma categoria | tudo | lançamentos que a usam | sim |
| Teto de 20.000 | conta em memória | uma contagem | sim |
| Pagamento não passa da fatura | tudo | pagamentos daquele cartão e ciclo | sim (`cardPayment` é legível) |
| Parcelas e compras no cartão | módulo de cartões inteiro | a compra, os estornos dela e o cartão | sim |
| Ligar duas pontas de transferência | tudo | os dois lançamentos | sim |
| Sugerir transferências e duplicados (revisão) | tudo, comparando valor | todos os abertos; o valor só existe decifrado | não: continua inteira, na tela |
| Linha já importada | todos os lançamentos **e** todos os arquivos | busca pela identificação de origem | **não**: ela está no campo cifrado `origin` |
| Possível duplicado na importação | todos os lançamentos | os manuais da mesma conta, dois dias em volta das datas do arquivo | sim |
| Conciliação: iniciar e reabrir | tudo | conciliações da conta; ao reabrir, os lançamentos presos a ela | sim |
| Conciliação: fechar e ajustar | tudo | lançamentos da conta no período. Para a diferença, o saldo do período | sim para fechar; o saldo exige o histórico da conta desde a referência |
| Saldo da conta | tudo | lançamentos da conta desde a data do saldo inicial, inclusive a ponta de destino das transferências | sim para filtrar; a soma exige decifrar |
| Anexos | tudo | se o lançamento existe e os anexos dele | sim |

Conclusão: **só duas famílias precisam mesmo do histórico: saldo e revisão.** As duas são leitura, e a tela já faz as duas com o que tem na memória. Nenhuma gravação do dia a dia precisa.

## 4. Alternativas

| Alternativa | Ganho | Complexidade | Segurança | Risco de número errado | App Expo |
| --- | --- | --- | --- | --- | --- |
| Não mudar nada | nenhum. Aceitável até 1 mil com banco próximo | nenhuma | igual | igual | celular sofre com o cálculo do Início |
| **Corrigir o cálculo da tela** | muito alto: 9 s para 0,1 s no trecho, com 20 mil | baixa | igual | baixo, com teste de igualdade | ajuda direto |
| **Conferir a sessão menos vezes** | muito alto com banco externo: perto de 70% da espera do Início (estimativa) | média | exige revisão; a revogação continua valendo | nenhum | respostas mais rápidas |
| **Ler só o necessário para gravar** | muito alto com muitos dados: 1.472 para 40 ms | média | melhor: abre menos valores | médio sem proteção; baixo com erro para dado não declarado e teste de paridade | nenhum |
| **Worker só quando algo muda** | alto e constante | baixa | melhor: abre menos valores | baixo; o risco é um aviso atrasado | nenhum |
| **Tirar o histórico da sincronização** | 37% menos dados | baixa | melhor: envia menos | baixo | menos memória e tráfego |
| Janela por período, histórico sob demanda | alto na abertura: ler 90 dias de lançamentos levou 31 ms; abrir a página com tudo, 404 | alta | igual | **alto**: saldo, busca e revisão ficam incompletos sem o resto | web e app teriam de tratar dado parcial |
| Resumos mensais cifrados | alto para saldo, se houver janela | alta: toda escrita atualiza o resumo | igual, se cifrados | **alto**: segunda fonte de número; mudança antiga refaz meses | mais um dado para sincronizar |
| Cifrar por bloco de mês | pequeno: 113 para 54 ms ao decifrar 20 mil | alta | parecida, mas cada edição reabre o mês | médio: duas edições disputam o mesmo bloco | nenhum |
| Cache aberto no servidor | médio: evita até 0,26 s na leitura | média, e alta com vários servidores | **pior**: valores abertos ficam na memória; 36 MB por pessoa | médio: dado velho | nenhum |
| Cache cifrado no servidor | pequeno: evita só o banco | média | igual | médio: dado velho | nenhum |
| Paginar a sincronização | respostas menores; o total é igual | média | igual | médio: exige aviso até a última página | ajuda em rede ruim |

### A política de cifra atual é boa?

**Sim. Recomendo manter D-36.**

- Data, conta e categoria legíveis são o que permite buscar no banco só o necessário.
- Decifrar 20 mil valores custa 0,17 segundo. Não justifica trocar o formato.
- Cifrar no servidor, antes do banco, mantém os valores fora do alcance de quem só tem o banco. Passar a cifra para dentro do PostgreSQL faria a chave e o valor aberto passarem por ele ([PostgreSQL](https://www.postgresql.org/docs/current/encryption-options.html)).
- O modo de cifra tem limite de uso por chave: 2³² operações com número aleatório ([NIST](https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-38d.pdf)). Uma pessoa com 20 mil lançamentos está muito longe disso.

### Por que não usar o cache de sessão pronto

O Better Auth oferece um cache no cookie. Com ele, uma sessão revogada continua valendo em outro aparelho até o cache vencer ([documentação](https://better-auth.com/docs/concepts/session-management)). Prefiro conferir no banco, só que menos vezes.

## 5. Recomendação

**Caminho A: ler só o necessário para gravar, e tirar o trabalho repetido.** Sem mudar o que é cifrado, sem tabela de resumo, sem cache de valores no servidor.

Motivos:

- O maior ganho vem de parar de fazer trabalho que não serve à resposta. A cifra é a menor parte do problema.
- Os totais continuam saindo dos lançamentos, na hora. Não nasce uma segunda fonte de número que possa ficar errada.
- A tela, o servidor e o futuro app seguem com o mesmo código de cálculo.

### Etapas

Cada uma é entregue, testada e revertida sozinha.

**Etapa 1. Corrigir dois defeitos**

- Possíveis transferências: comparar só lançamentos com datas próximas. Hoje cada despesa é comparada com todas as receitas. O resultado foi idêntico nos testes sintéticos, com até 201 pares.
- Importação grande: o produto promete 5.000 linhas, mas o arquivo falha antes disso, porque o lote inteiro é um só valor cifrado, com limite de 1 MiB. Guardar as linhas em partes. Não aumentar o limite de 1 MiB sem olhar os outros usos.
- Arquivos: [domain/ledger.ts](../../src/modules/transactions/domain/ledger.ts), [commands/imports.ts](../../src/modules/imports/commands/imports.ts), [collection-specs.ts](../../src/adapters/postgres/collection-specs.ts).
- Migração: nenhuma para transferências. Para a importação também não: as partes cifradas ficam no mesmo campo do lote.
- Testes: a regra antiga e a nova dão a mesma lista, com empates e disputas; arquivo de 5.000 linhas importa; arquivo grande demais dá mensagem clara.
- Voltar atrás: reverter o commit. Na importação, o código antigo não lê lotes gravados em partes: eles precisam ser recriados.

**Etapa 2. Sessão sem fila única**

- As leituras de sessão deixam de pegar a trava global. Escritas de identidade continuam com ela.
- A sessão é conferida no começo e no fim de cada pedido. Nas escritas, a do fim continua antes de confirmar. As repetições no meio saem.
- Continua valendo: sessão revogada antes da confirmação não grava, e leitura revogada no meio não é entregue.
- **Estimativa** com o atraso simulado: o Início passa de 19 conferências para 2 e economiza cerca de 0,8 segundo. Criar passa de 10 para cerca de 3 e economiza cerca de 0,3.
- Arquivos: [encrypted-store.ts](../../src/adapters/identity/encrypted-store.ts), [access.ts](../../src/adapters/identity/access.ts), [tenant-database.ts](../../src/adapters/postgres/tenant-database.ts).
- Migração: nenhuma.
- Testes: revogar no meio de uma escrita; bloquear a conta; trocar a senha; dois logins ao mesmo tempo; token de API.
- Esta etapa mexe em segurança. Pede revisão própria e não deve ir junto com outra.
- Voltar atrás: reverter o commit.

**Etapa 3. Gravação lê só o que o comando usa**

- Cada comando declara o que precisa: "este lançamento", "as regras", "os pagamentos deste cartão". Sem declaração, vale o comportamento de hoje: carrega tudo.
- **Proteção contra número errado:** acessar algo não declarado dá erro. Nunca devolve lista vazia ou parcial calada.
- A contagem do teto passa a ser feita pelo banco. A trava por pessoa continua.
- Ordem: criar, editar e excluir; depois regras, etiquetas e orçamentos; por último cartões, conciliação e importação. Importação só ganha de verdade com a busca pela origem (ver seção 7).
- No mesmo passo, a comparação de registros deixa de copiar e ordenar tudo. Isso já ajuda os comandos que ainda não migraram.
- Arquivos: [state-store.ts](../../src/adapters/postgres/state-store.ts), [adapters/postgres/ledger.ts](../../src/adapters/postgres/ledger.ts), [application/ledger.ts](../../src/modules/transactions/application/ledger.ts), [commands/ledger.ts](../../src/modules/transactions/commands/ledger.ts), depois os módulos de cartões, planejamento e importação.
- Migração: nenhuma de dados. Talvez um índice, se a busca de pagamentos por cartão pedir.
- Testes: um teste de paridade roda cada comando duas vezes, com o estado inteiro e com o parcial, e exige o mesmo resultado, os mesmos erros e as mesmas linhas gravadas. Mais: dois tenants, versão antiga, pedido repetido, teto exato, duas gravações juntas.
- Voltar atrás: apagar a declaração do comando. Ele volta a carregar tudo.

**Etapa 4. Worker só quando algo mudou**

- Recalcular avisos se o número da última mudança da pessoa andou ou se o dia virou. Ler os dados uma vez por execução, e não uma vez por assunto.
- Arquivos: [worker.ts](../../src/bootstrap/worker.ts), [application/notifications.ts](../../src/modules/notifications/application/notifications.ts).
- Migração: nenhuma. O último número e o último dia ficam só na memória do worker; ao reiniciar, ele recalcula uma vez.
- Testes: sem mudança não lê; mudança recalcula; virada do dia em Brasília recalcula; falha não marca como feito.
- Voltar atrás: reverter o commit.

**Etapa 5. Menos bytes na abertura**

- Não enviar o histórico de revisões na sincronização. Nenhuma tela usa.
- Gravar em lote as linhas de uma importação.
- Aplicar várias mudanças na tela copiando a coleção uma vez só.
- Atenção: um comando que rode no app Expo sem servidor acrescenta itens a esse histórico. O contrato precisa dizer que o histórico pertence ao servidor.
- Arquivos: [sync.ts](../../src/adapters/postgres/sync.ts), [entity-state.ts](../../src/modules/sync/read-models/entity-state.ts), [state-store.ts](../../src/adapters/postgres/state-store.ts).
- Migração: nenhuma.
- Testes: o histórico não sai na sincronização e continua no banco e na exportação; as telas dão os mesmos totais.
- Voltar atrás: reverter o commit.

Depois da etapa 5, medir de novo. Só então vale discutir paginação ou resumo.

## 6. Impacto no app Expo

- O app usa a mesma sincronização e os mesmos cálculos. As etapas 1 e 5 ajudam mais no celular, que é mais lento que esta máquina.
- As etapas 2, 3 e 4 ficam só no servidor. O app não precisa saber delas.
- Paginar o histórico agora obrigaria web e app a tratar "saldo ainda incompleto". É a mudança que mais espalha complexidade.

## 7. Riscos e dúvidas

- **Maior risco da etapa 3:** uma regra precisar de um dado que não foi declarado. Por isso o acesso não declarado dá erro e o teste de paridade é obrigatório.
- **Ordem das etapas 2 e 3:** se o banco ficar ao lado do servidor, a gravação parcial rende mais. Se ficar longe, a sessão rende mais. São independentes e podem trocar de lugar.
- **Regra nova no futuro:** quem criar uma regra precisa declarar o que ela lê. O erro aparece no primeiro teste.
- **Importação:** a identificação da linha do banco está cifrada. Para achá-la sem abrir tudo, seria preciso um índice protegido por chave (HMAC). Ele revela que duas linhas são iguais, mas não o conteúdo. Deixar em claro não serve: no CSV, a identificação contém o valor. **Isso muda D-36 e só o Danilo decide.** Não é necessário agora.
- **Achado à parte:** quando falta o valor de uma parte de um lançamento dividido, o código usa `0.00` ([domain/ledger.ts:654](../../src/modules/transactions/domain/ledger.ts)). A regra do projeto pede `null`. Não vi isso acontecer; merece correção separada.

## 8. O que não foi verificado

- Servidor real, KMS real, banco em outra máquina e disco comum. O banco da medição roda em memória, nesta máquina.
- O tempo do Next.js e da rede até o navegador. Medi os casos de uso e o tamanho da resposta, não o HTTP.
- O desenho da tela e um celular de verdade. Medi só o cálculo, em Node, nesta máquina.
- As etapas propostas. Existe só um protótipo de medição para criar e editar um lançamento. Ele não cobre regras, cartões nem a trava com outras telas.
- A versão rápida de transferências foi comparada com a atual em dados sintéticos. Isso não substitui os testes da etapa 1.
- As suítes de teste do produto não foram rodadas, porque nenhum código do produto mudou.

## 9. Fontes

- NIST, uso seguro do AES-GCM: <https://nvlpubs.nist.gov/nistpubs/legacy/sp/nistspecialpublication800-38d.pdf>
- PostgreSQL, opções de cifra: <https://www.postgresql.org/docs/current/encryption-options.html>
- AWS, busca em dado cifrado e o que ela revela: <https://docs.aws.amazon.com/database-encryption-sdk/latest/devguide/searchable-encryption.html> e <https://docs.aws.amazon.com/database-encryption-sdk/latest/devguide/beacons.html>
- Node.js, não parar o laço de eventos: <https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop>
- Better Auth, cache de sessão e revogação: <https://better-auth.com/docs/concepts/session-management>
- Supabase, tipos de conexão: <https://supabase.com/docs/guides/database/connection-management>

Consultadas em 23/12/2026.

## 10. Resultado das cinco etapas

Código antigo e novo medidos na mesma rodada, alternados, com carga abaixo de 6 na máquina. Medianas de 5 repetições (2 no worker e na importação, 3 com atraso de rede). O caso de 1 mil foi repetido em ordem invertida e deu resultado parecido. Os valores de "antes" diferem da seção 2 porque são outra rodada.

| Medido, em milissegundos | 1 mil | 5 mil | 20 mil |
| --- | --- | --- | --- |
| Criar lançamento | 89 → 15 | 329 → 26 | 1.270 → 27 |
| Editar | 87 → 14 | 327 → 24 | 1.297 → 16 |
| Excluir | 77 → 11 | 317 → 20 | 1.368 → 15 |
| Salvar regra | 77 → 12 | 323 → 21 | 1.327 → 14 |
| Abrir Lançamentos | 27 → 18 | 83 → 77 | 337 → 292 |
| Abrir Início | 49 → 25 | 130 → 117 | 509 → 390 |
| Calcular o Início na tela | 59 → 39 | 647 → 246 | 9.680 → 546 |
| Aplicar 1.000 mudanças na tela | 24 → 0,2 | 152 → 0,5 | 860 → 1 |
| Avisos: recalcular | 443 → 138 | 1.947 → 327 | 14.043 → 1.023 |
| Avisos: nada mudou | 439 → 9 | 1.863 → 10 | 14.212 → 10 |
| Mesma pessoa, 5 criações juntas (última) | 353 → 35 | 1.567 → 50 | 6.052 → 73 |

| Importar arquivo | Com 1 mil lançamentos | Com 5 mil |
| --- | --- | --- |
| 1.000 linhas | 472 → 188 ms | 1.032 → 417 ms |
| 2.000 linhas | 742 → 303 ms | 1.553 → 472 ms |
| 3.000 linhas | falhava → 447 ms | falhava → 576 ms |
| 5.000 linhas | falhava → 665 ms | falhava → 876 ms |

| Com atraso de rede simulado, 1 mil | Antes | Depois |
| --- | --- | --- |
| Abrir Lançamentos | 454 | 152 |
| Abrir Início | 1.135 | 217 |
| Criar | 727 | 222 |
| Avisos: recalcular | 5.470 | 2.084 |
| Avisos: nada mudou | 5.389 | 137 |
| Importar 1.000 linhas | 4.202 | 412 |

| Tamanho e memória, 20 mil | Antes | Depois |
| --- | --- | --- |
| Resposta de Lançamentos, aberta (compactada) | 29,7 MB (1,9) | 19 MB (1,6) |
| Resposta do Início, aberta (compactada) | 34 MB (2,6) | 23,3 MB (2,2) |
| Pico de memória ao criar | 551 MB | 221 MB |
| Pico de memória ao abrir o Início | 594 MB | 542 MB |

### O que mudou pouco

- **Abrir com muitos dados.** O servidor continua lendo e decifrando tudo. Com o banco na mesma máquina, 5 mil lançamentos ganham perto de 10%.
- **Cinco pessoas com 20 mil abrindo o Início juntas.** O servidor ainda fica cerca de 1 segundo sem atender mais ninguém (969 antes, 1.117 depois).
- **Consulta de um mês pela API.** Ficou igual, dentro da variação.

### O que ainda carrega tudo

Restaurar lançamento, aplicar regra ao histórico, importar para conta, reprocessar importação, Open Finance, cartões, planejamento e investimentos. Eles só ganham a comparação mais barata.

### Limites desta medição

- Os avisos foram medidos com o acesso da web. O worker real confere a pessoa por outro caminho, que não foi cronometrado.
- "Cinco pessoas gravando com 20 mil" ficou fora: as pessoas já estavam no teto e os pedidos foram recusados, antes e depois.
- Os cenários "Protótipo" da seção 2 saíram do script, porque o produto faz a carga parcial.
- Vale também o que está na seção 8, menos o último item e o das etapas propostas.
