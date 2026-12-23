# Landing, cadastro e login

As três telas públicas: `/` apresenta o produto, `/register` cria a conta e `/login` abre o espaço. Nenhuma consulta nem revela dados financeiros de quem visita. O serviço será pago, por assinatura, e o preço ainda não foi definido (D-58); a página continua fora de indexação.

## A ideia

A página é uma conta: abre com a soma, mostra de onde vem cada parcela e fecha com o traço duplo. Ela usa o mesmo desenho do aplicativo ([design da interface](redesign-interface.md)): papel, tinta e violeta só para ação.

O azul-noite da marca (superfície `night`) marca onde a conta é feita: barra e abertura, regras brasileiras, fechamento e rodapé. O papel fica para as telas reais e para a leitura, com um fio de tinta entre seções vizinhas. A faixa traz os próprios tokens; no tema escuro ela é mais clara que a página, para continuar visível.

Cada seção se entende pela conta ou pela imagem: um título e no máximo uma frase curta. O que uma soma consegue mostrar não é explicado em texto.

| Seção | O que mostra |
| --- | --- |
| Abertura | Título, uma frase, chamada e a soma do patrimônio em HTML, com o componente `Sum` do aplicativo |
| Livre para gastar (`#como-funciona`) | A tela real: o saldo, o que sai dele e o que sobra |
| Do total aos registros | Um total ligado pela trilha a um dos seus lançamentos |
| Perguntas | Cinco perguntas; a resposta é a tela, sem texto |
| Fatura não é despesa duas vezes | Três somas (`RuleSums`): fatura, transferência e parcelas, cada uma fechando no centavo |
| Proteção (`#seguranca`) | O que é feito e o que a pessoa precisa saber, lado a lado e no mesmo corpo |
| Dúvidas (`#duvidas`) | Blocos que abrem; incluem a importação e “É pago?” |
| Fechamento | A chamada de novo |

## Regras do texto

- Toda afirmação precisa se sustentar no código ou nos documentos. Quando o produto mudar, mude o texto na mesma alteração.
- Frase de divulgação passa por alguém que não a escreveu, com atenção à naturalidade em cada idioma, antes de ser publicada. Vale também para a frase que muda só para caber.
- Escreva como a pessoa fala: “registros que formam o total” e “é livre” são língua de sistema. Em inglês, não use “free” sozinho no sentido de disponível.
- Nada na página é marcado como inventado ou de exemplo.
- Não há oferta: nada de “grátis”, preço, período de teste, garantia, desconto, número de usuários, depoimento ou logo de instituição. `tests/unit/landing-copy.test.ts` recusa essas palavras nos dois idiomas.
- A seção de preço não existe na página enquanto não houver preço, nem como “em breve”. Quando houver, entra entre Proteção e Dúvidas, com a âncora `#preco`.
- Termos de uso, política de privacidade, contato e recuperação de senha só ganham link quando existirem.
- Os limites da proteção não vão para rodapé nem para letra menor.
- Os exemplos são dados fixos que fecham no centavo, conferidos por teste. A página não calcula valores.

## O que é oferecido a cada visitante

O servidor resolve a sessão e envia só o destino; `entryActions` decide a chamada.

| Visitante | Chamada | Também |
| --- | --- | --- |
| Sem sessão, cadastro aberto | Criar conta (`/register`) | Entrar (`/login`) |
| Sem sessão, cadastro fechado (`REGISTRATION`) | Entrar | Aviso de que o cadastro está fechado; nenhum “Criar conta” |
| Com sessão | Abrir meu espaço, no destino do seu papel (`/app`, `/admin` ou `/change-password`) | — |

Sessão inválida ou ambiente privado indisponível conta como visitante sem sessão, e a página continua no ar. A chamada não concede acesso: páginas e APIs privadas conferem a autorização. `/login` e `/register` redirecionam quem já tem sessão, e `/register` redireciona para `/login` quando o cadastro está fechado.

## Cadastro e login

`AccessScreen` une as duas. O formulário manda e o contexto só aparece a partir de 1024 px: a soma no login, os três próximos passos no cadastro. A logo fica no mesmo lugar nas três telas, e o formulário no mesmo lugar nas duas. A barra e o contexto são em azul-noite; abaixo de 1024 px a barra cresce e recebe o título (`night-narrow`), sem empurrar o formulário. Sob o botão do cadastro, a pessoa lê que o serviço será pago antes de criar a conta.

## Telas do produto

As imagens de `public/product/` são recortes de componentes reais, em dois tamanhos (820 e 390 px de tela), dois temas e dois idiomas, com dados inteiramente inventados. O celular recebe o desenho do celular, não uma tela de computador reduzida. O texto alternativo descreve os valores mostrados. Nem a tela nem ele dizem que são de exemplo; ao refazer as capturas (`npm run capture:landing`), o utilitário lista os valores de `Landing.screens` que deixaram de aparecer na tela, para corrigir nos dois catálogos. Procedência e reprodução em [artifacts/landing](../artifacts/landing/README.md).

`ProductCrop` reserva o espaço de cada imagem a partir de `src/components/landing/captures.json`, gerado pela captura, e carrega todas sob demanda: nenhuma está na primeira tela. Os cartões se separam do fundo só pela própria cor (D-61), e os cantos e intervalos da imagem já têm a cor da página. O contorno do recorte usa o token `outline`: só aparece com contraste maior, quando o fundo da página muda e a imagem não.

## Movimento

Uma vez, ao abrir: as parcelas entram e o traço duplo fecha a soma. Os valores não mudam durante a animação. Com movimento reduzido ou sem JavaScript, tudo já está no lugar.
