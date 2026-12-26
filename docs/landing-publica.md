# Landing, cadastro e login

As três telas públicas: `/` apresenta o produto, `/register` cria a conta e `/login` abre o espaço. Nenhuma consulta nem revela dados financeiros de quem visita. O serviço será pago, por assinatura, e o preço ainda não foi definido (D-58); a página continua fora de indexação.

## A ideia

A página é a trilha do aplicativo (D-80, D-82): a mesma linha atravessa a abertura e desce até o botão do fim. Cheia é o que aconteceu, o ponto violeta é hoje, pontilhada é o que está previsto, e o anel é o destino. Tudo o que está ao lado dela é tela real (D-68), com um título e, no máximo, duas frases curtas.

| Parada | Marca | O que mostra |
| --- | --- | --- |
| Abertura | A linha vai de uma borda à outra da janela e passa por dentro do gráfico do celular | A pergunta “Quanto dá para gastar até o próximo salário?”, a chamada e o Início no celular |
| O que já aconteceu (`#telas`) | Cheia | Limites do mês anterior, evolução da carteira e a revisão de repetidos |
| Hoje | Ponto violeta, sobre `data-soft` | O Início inteiro no computador; abaixo de 1024 px, “O que vem agora” no celular |
| O que vem | Pontilhada | Calendário, faturas, meta da viagem e projeção |
| Dúvidas (`#duvidas`) | A linha continua, sem marca | Seis blocos que abrem, com uma linha sobre segurança ao lado; incluem a importação e “É pago?” |
| Fechamento | Anel violeta | A chamada de novo |

`HeroTrail` desenha os dois lados da abertura. A altura em que a linha encontra a tela vem da captura (`captures.json`, terceiro e quarto números de `home`), por idioma e tema: não a escreva à mão. Os nomes sobre a linha (Mercado, Salário, Fatura paga, Aluguel) não têm valor nem data, e só aparecem a partir de 1280 px. `Stop` desenha cada parada. No celular, os títulos ficam ao lado da linha e as telas passam por cima dela, na largura toda.

Os recortes de computador entram a partir de 1280 px, para a letra deles continuar legível; antes disso valem os de celular.

A barra e a abertura usam o azul da faixa (token `band`, sobre `night`); fechamento e rodapé, o azul-noite. No tema escuro as duas são quase pretas. O resto fica no papel. A barra não acompanha a rolagem.

O desenho de celular em volta das telas tem cantos próprios (`landing.module.css`), porque representa um aparelho e não um componente.

## Regras do texto

- Toda afirmação precisa se sustentar no código ou nos documentos. Quando o produto mudar, mude o texto na mesma alteração.
- Frase de divulgação passa por alguém que não a escreveu, com atenção à naturalidade em cada idioma, antes de ser publicada. Vale também para a frase que muda só para caber.
- Escreva como a pessoa fala: “registros que formam o total” e “é livre” são língua de sistema. Em inglês, não use “free” sozinho no sentido de disponível.
- Nada na página é marcado como inventado ou de exemplo.
- Não há oferta: nada de “grátis”, preço, período de teste, garantia, desconto, número de usuários, depoimento, certificação ou logo de instituição. `tests/unit/landing-copy.test.ts` recusa essas palavras nos dois idiomas.
- A seção de preço não existe na página enquanto não houver preço, nem como “em breve”. Quando houver, entra antes de Dúvidas, com a âncora `#preco`.
- Termos de uso, política de privacidade, contato e recuperação de senha só ganham link quando existirem.
- Segurança é um detalhe da landing, do cadastro e do login: a landing diz o que é feito, em uma linha e em uma resposta, sem limite técnico nem promessa (D-68). Os limites precisam estar na política de privacidade antes de dados reais ([critérios](entrega-e-aceite.md#antes-de-publicar-e-vender)). O cadastro e o login só levam a essa resposta, em “Como protegemos seus dados”.

## O que é oferecido a cada visitante

O servidor resolve a sessão e envia só o destino; `entryActions` decide a chamada.

| Visitante | Chamada | Também |
| --- | --- | --- |
| Sem sessão, cadastro aberto | Criar conta (`/register`) | Entrar (`/login`) |
| Sem sessão, cadastro fechado (`REGISTRATION`) | Entrar | Aviso de que o cadastro está fechado; nenhum “Criar conta” |
| Com sessão | Abrir meu espaço, no destino do seu papel (`/app`, `/admin` ou `/change-password`) | — |

Sessão inválida ou ambiente privado indisponível conta como visitante sem sessão, e a página continua no ar. A chamada não concede acesso: páginas e APIs privadas conferem a autorização. `/login` e `/register` redirecionam quem já tem sessão, e `/register` redireciona para `/login` quando o cadastro está fechado.

## Cadastro e login

`AccessScreen` une as duas. O formulário manda e o contexto só aparece a partir de 1024 px: a soma no login, os três próximos passos no cadastro. A logo fica no mesmo lugar nas três telas, com as margens de `src/components/layout/public-edges.ts`, e o formulário no mesmo lugar nas duas. A barra e o contexto são em azul-noite; abaixo de 1024 px a barra cresce e recebe o título (`night-narrow`), sem empurrar o formulário. Sob o botão do cadastro, a pessoa lê que o serviço será pago antes de criar a conta.

## Telas do produto

As imagens de `public/product/` são telas e recortes reais, em dois temas e dois idiomas, com dados inteiramente inventados. O celular recebe o desenho do celular, não uma tela de computador reduzida. O texto alternativo descreve o que se vê, com os valores principais. Nem a tela nem ele dizem que são de exemplo; ao refazer as capturas (`npm run capture:landing`), o utilitário lista os valores de `Landing.screens` que deixaram de aparecer na tela, para corrigir nos dois catálogos. Procedência e reprodução em [artifacts/landing](../artifacts/landing/README.md).

`ProductImage` reserva o espaço de cada imagem a partir de `src/components/landing/captures.json`, gerado pela captura. Os dois temas e as duas disposições estão no HTML, e o que não vale para o visitante fica escondido: como toda imagem é sob demanda (`loading="lazy"`), a escondida não é baixada. Só a da abertura pede prioridade.

## Movimento

A linha da abertura se desenha uma vez ao abrir: primeiro a cheia, até o celular, depois a pontilhada. É o único movimento da página. Textos, botões e telas estão no lugar desde o primeiro quadro, e com movimento reduzido a linha também. Sem JavaScript, tudo aparece.
