# Landing, cadastro e login

As três telas públicas: `/` apresenta o produto, `/register` cria a conta e `/login` abre o espaço. Nenhuma consulta nem revela dados financeiros de quem visita. O serviço será pago, por assinatura, e o preço ainda não foi definido (D-58); a página continua fora de indexação.

## A ideia

A página mostra o aplicativo (D-68). Cada seção é uma tela real com um título e, no máximo, duas frases curtas. Não há seção só de frases nem de contas com números soltos.

| Seção | O que mostra |
| --- | --- |
| Abertura | Título, chamada e o Início inteiro no computador. Abaixo de 1024 px, três telas de celular lado a lado, que deslizam |
| Perguntas (`#telas`) | Cinco perguntas; cada uma abre a tela que responde, ao lado da lista ou, abaixo de 1024 px, embaixo da pergunta |
| Revisão | A tela que separa duplicados, transferências e itens sem categoria |
| Vencimentos | O calendário do mês, sem legenda nem nota, os próximos 14 dias e, no computador, as faturas |
| Celular | Três telas de celular. Só a partir de 1024 px: abaixo disso elas já estão na abertura |
| Dúvidas (`#duvidas`) | Seis blocos que abrem, com uma linha sobre segurança ao lado; incluem a importação e “É pago?” |
| Fechamento | A chamada de novo |

A barra e a abertura, e a faixa do celular, usam o azul da faixa (token `band`, sobre `night`); fechamento e rodapé, o azul-noite. No tema escuro as duas são quase pretas, como o bloco principal do aplicativo (D-61). O resto fica no papel, com `data-soft` na revisão e atrás das respostas. A barra não acompanha a rolagem.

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

`ProductImage` reserva o espaço de cada imagem a partir de `src/components/landing/captures.json`, gerado pela captura. Os dois temas e as duas disposições estão no HTML, e o que não vale para o visitante fica escondido: como toda imagem é sob demanda (`loading="lazy"`), a escondida não é baixada. Só a primeira de cada disposição pede prioridade.

## Movimento

A tela da abertura sobe uma vez ao abrir, e a resposta que entra no lugar de outra sobe um pouco. Nada muda de opacidade: a imagem é visível desde o primeiro quadro. Com movimento reduzido, tudo já está no lugar. Sem JavaScript, cada resposta aparece embaixo da sua pergunta.
