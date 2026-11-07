# Landing pública

A rota `/` apresenta o produto sem consultar nem revelar dados financeiros de quem visita. O acesso continua fechado: a landing encaminha para o login, não cria contas e não habilita o uso de dados reais em produção.

## Conteúdo

A página explica as tarefas centrais do Vintilha: localizar o dinheiro, entender compromissos e disponibilidade, acompanhar mudanças e decidir o que revisar.

- Hero com benefício verificável, estado do beta, CTA e captura da visão geral com valores ocultos.
- Seções de contas, cartões, planejamento, análise e investimentos, identificadas como parciais quando aplicável.
- Resumo de regras brasileiras, proteção e limites atuais do produto.
- FAQ sobre acesso, dados, integrações, dispositivos e preço; sem promessas de cobertura ou resultados.
- Capturas marcadas como dados sintéticos. Não usar depoimentos, contagens de clientes, métricas inventadas ou imagens de terceiros como se fossem produto.

A marca e os controles de idioma e tema seguem [I18n e identidade visual](interface-i18n.md). O conteúdo tem cobertura equivalente em pt-BR e inglês.

## Destino do acesso

A página usa o resolvedor central de sessão no servidor. Envia ao cliente público somente o destino calculado; identidade e dados financeiros não integram o HTML público.

| Estado da sessão | Destino |
| --- | --- |
| Visitante ou sessão inválida | `/login` |
| Participante autorizado | `/app` |
| Administrador | `/admin` |
| Troca de senha obrigatória | `/change-password` |
| Runtime privado indisponível | `/login`; a página pública permanece disponível |

O CTA não concede acesso. Páginas e APIs privadas revalidam a autorização no destino. A landing não usa cache compartilhado para decisões de sessão, mantém o beta fora de indexação e não habilita cadastro público.

## Capturas do produto

As imagens em `public/product/` são capturas locais de tenants inteiramente sintéticos, separadas por tela, idioma e tema. Não contêm nomes, contas ou valores de pessoas reais. Preserve o manifesto de captura e a procedência dos arquivos em `artifacts/landing/` quando substituir imagens.

`ProductImage` escolhe a resolução adequada ao viewport. A imagem principal carrega com prioridade; imagens de outras seções podem carregar sob demanda. Arquivos e texto alternativo devem continuar legíveis sem JavaScript e em movimento reduzido.

## Limites

A landing é uma apresentação estática do estado atual. Não faz chamadas a bancos, provedores de IA ou e-mail, não substitui o login e não prova cobertura, prontidão de produção ou desempenho comercial. Atualize as afirmações quando mudar o estado em [módulos](modulos-persistentes.md), [conectores](conectores-externos.md) e [critérios de aceite](entrega-e-aceite.md).
