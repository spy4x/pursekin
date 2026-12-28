---
slug: como-anotar-gastos-em-dinheiro-saque
language: pt-BR
translationOf: how-to-track-atm-withdrawals-in-a-budget
title: "Como anotar gastos em dinheiro e saques no orçamento?"
seoTitle: "Como anotar gastos em dinheiro e saques no orçamento"
description: "Anote o saque como transferência para a carteira e só as compras como despesa. Um exemplo com R$ 200 e uma tabela para copiar que acha o que sumiu."
tldr:
  - "Saque é dinheiro que muda do banco para a carteira. A despesa só começa quando você paga alguma coisa."
  - "Sacou R$ 200 e gastou R$ 54 no mercado? Você gastou R$ 54. Se o orçamento diz R$ 254, ele contou as mesmas notas duas vezes."
  - "Conte o dinheiro uma vez por semana. O que faltar vira uma despesa só, mesmo que você não faça ideia do que foi."
  - "Não quer guardar cupom? Conte o saque inteiro como despesa e não anote nada do que pagar com ele."
topic: Perguntas
intro: "Você saca R$ 200, gasta R$ 54 e o orçamento jura que foram R$ 254. Veja de onde saem os duzentos a mais, dois jeitos de evitar isso e uma tabelinha que acha os R$ 10 que você esqueceu."
coverAlt: "Numa pista de atletismo, um caixa eletrônico de tênis passa uma nota, como se fosse um bastão de revezamento, para uma carteira azul que já saiu correndo."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Para anotar gastos em dinheiro sem se perder, registre o saque como uma transferência do banco para a sua
carteira e lance como despesa só o que você compra com as notas. O saque em si não custa nada: os R$ 200
estavam no banco e agora estão no seu bolso. Se o banco cobrar tarifa, a tarifa é despesa.

Muita anotação para um pão de queijo? Existe um jeito mais preguiçoso que também fecha a conta. Ele está
[mais abaixo](#e-se-eu-nao-quiser-anotar-cada-cafezinho), e eu não conto para ninguém.

## Como fica, linha por linha?

Dê à carteira uma coluna só dela, como se fosse um banco minúsculo com péssimo horário de atendimento. Digamos que você
começa com R$ 1.000 no banco e a carteira vazia:

| O que houve    |    Banco | Carteira | Gasto |
| -------------- | -------: | -------: | ----: |
| Início         | R$ 1.000 |     R$ 0 |  R$ 0 |
| Saque, R$ 200  |   R$ 800 |   R$ 200 |  R$ 0 |
| Mercado, R$ 54 |   R$ 800 |   R$ 146 | R$ 54 |
| Faltam R$ 10   |   R$ 800 |   R$ 136 | R$ 64 |

Some qualquer linha: banco, carteira e gasto dão sempre R$ 1.000. É só isso. O dinheiro pode mudar de coluna, mas não
pode sair da tabela de fininho.

No caderno, são três colunas. Num aplicativo, a carteira é uma conta do tipo "dinheiro" e o saque é uma transferência. Eu
faço um, o Pursekin, e nele
[as transferências entre as suas contas](/pt-BR/features/transfers) não contam como despesa.

## Por que o meu orçamento diz R$ 254?

Porque contou as mesmas notas duas vezes: no caixa eletrônico e no caixa do mercado.

| O que houve    |    Banco |  Gasto |
| -------------- | -------: | -----: |
| Início         | R$ 1.000 |   R$ 0 |
| Saque, R$ 200  |   R$ 800 | R$ 200 |
| Mercado, R$ 54 |   R$ 800 | R$ 254 |

![Uma nota com duas pernas entra numa catraca com uma luz azul acesa. Uma linha tracejada dá a volta na catraca e retorna à entrada.](/shots/blog-cash-turnstile.svg)

O pior é que a coluna do banco está certa. Ela diz R$ 800, o extrato diz R$ 800, e você fecha o notebook se achando o
contador da família. Só o gasto está errado. Quem entrega é a soma da linha: R$ 800 mais R$ 254 dão R$ 1.054, e você nunca teve mais
de R$ 1.000.

Para consertar, troque o saque de despesa para transferência. Deixe o mercado em paz, ele não fez nada.

## Cadê os outros R$ 10?

O banco guarda uma lista de tudo. A carteira não guarda nada, só o cartão fidelidade de um café que já fechou. Então, uma vez por
semana, tire as notas e conte:

| Contagem                | Exemplo | Você |
| ----------------------- | ------: | ---: |
| Tinha na última vez     |    R$ 0 |      |
| Mais os saques          |  R$ 200 |      |
| Menos o que você anotou |   R$ 54 |      |
| Deveria ter             |  R$ 146 |      |
| Tem de verdade          |  R$ 136 |      |
| Falta                   |   R$ 10 |      |

Copie para uma planilha, com os títulos na linha 1, e deixe a última coluna fazer as contas. "Deveria ter" é
`=C2+C3-C4` e "Falta" é `=C5-C6`.

![Uma trilha de moedas sai de uma carteira azul aberta e chega a um prato com um croissant sem um bom pedaço, ao lado de uma xícara de café.](/shots/blog-cash-crumbs.svg)

Lembrou de um lanche? Some R$ 10 em lanches. Não lembrou de nada? Some R$ 10 numa categoria chamada "Dinheiro, sei lá" e siga a vida.
Nos dois casos é uma despesa paga pela carteira: ficam R$ 136 nela, e o gasto sobe para R$ 64. O banco continua com R$ 800, porque não
teve nada a ver com isso.

Se sobrar **mais** dinheiro do que deveria, procure uma compra lançada duas vezes, um saque esquecido ou um amigo que pagou o
que devia. Anote e conte de novo.

Não corra atrás de cada real. A contagem serve para saber se o "sei lá" custa R$ 10 por semana ou R$ 100. Com R$ 100, já não é
esquecimento, é hobby.

## Onde entra a tarifa do saque?

A tarifa é despesa, no dia em que você paga. Ela nunca chega à carteira, então deixe fora da transferência. A mesma semana, agora com um
saque que custa R$ 6,50, um valor inventado para o exemplo:

| O que houve  |  Banco | Carteira | Gasto |
| ------------ | -----: | -------: | ----: |
| Início       |  1.000 |        0 |     0 |
| Saque, 200   |    800 |      200 |     0 |
| Tarifa, 6,50 | 793,50 |      200 |  6,50 |
| Mercado, 54  | 793,50 |      146 | 60,50 |
| Faltam 10    | 793,50 |      136 | 70,50 |

Os valores estão em reais, e cada linha continua somando R$ 1.000.

![Um caixa eletrônico com uma cancela listrada de pedágio fechada na frente da saída das notas. Um cofrinho de porquinho cuida da cabine, e uma nota espera atrás da cancela.](/shots/blog-cash-toll.svg)

Se o extrato mostrar uma linha só de R$ 206,50, divida em duas: transferência de R$ 200 e despesa de R$ 6,50. Dê às tarifas uma categoria
própria. Ver todas juntas no fim do ano é um ótimo motivo para sacar menos vezes.

## E se eu não quiser anotar cada cafezinho?

Então conte o saque uma vez, como uma despesa só, e não olhe para trás. Os R$ 200 viram mesada: para o orçamento, eles foram gastos no momento em
que saíram da máquina. O que acontece depois fica entre você e a padaria.

| O que houve    |    Banco |  Gasto |
| -------------- | -------: | -----: |
| Início         | R$ 1.000 |   R$ 0 |
| Saque, R$ 200  |   R$ 800 | R$ 200 |
| Mercado, R$ 54 |   R$ 800 | R$ 200 |
| Faltam R$ 10   |   R$ 800 | R$ 200 |

Aqui, banco e gasto somam R$ 1.000 em toda linha, e a coluna da carteira some. Só funciona se você for firme com o que fica de fora.

**Não anote:**

- nada que você pagar com essas notas, nem os R$ 54 do mercado;
- os R$ 10 que sumiram, porque já estão dentro dos R$ 200;
- a transferência para a carteira, nem a carteira como conta;
- as notas que sobrarem no fim do mês. Elas já foram contadas no saque.

**Continue anotando:**

- o saque, como uma despesa só na categoria "Dinheiro";
- a tarifa, como uma segunda despesa. Com os R$ 6,50 de antes, a semana fecha em R$ 206,50;
- tudo o que você paga com Pix ou cartão, como sempre;
- o dinheiro que você depositar de volta, como reembolso na categoria "Dinheiro". Deposite R$ 80, e o banco sobe para R$ 880 e o gasto cai para
  R$ 120. Não é receita, por mais gostoso que pareça.

![Um caderno azul dorme numa caminha, debaixo de um cobertor. No criado-mudo há um pote cheio de notas com um laço na boca.](/shots/blog-cash-notebook-asleep.svg)

## Qual dos dois jeitos escolher?

A mesma semana fica assim:

| O orçamento diz | Carteira |   Mesada |
| --------------- | -------: | -------: |
| Gasto           |    R$ 64 |   R$ 200 |
| No mercado      |    R$ 54 |     R$ 0 |
| Sobra em notas  |   R$ 136 | não sabe |

**Controle a carteira** se você paga boa parte da vida em dinheiro, na feira por exemplo, ou se quer saber quanto o mercado custa de verdade. Dá
uma anotação por compra e uma contagem por semana.

**Use a mesada** se o dinheiro vivo é só para coisa pequena, ou se você já desistiu dos cupons duas vezes. O preço é o detalhe: o mercado nunca aparece como mercado, e
os R$ 136 que ainda estão no bolso parecem gastos.

Nos dois casos você está bem acompanhado. O
[manual do GnuCash](https://lists.gnucash.org/docs/C/gnucash-guide/cbook-withdrawals1.html), em inglês, avisa que anotar toda compra em dinheiro dá muito trabalho,
e sugere lançar as que têm recibo e depois ajustar o saldo ao que há na carteira. A
[ajuda do Goodbudget](https://goodbudget.com/help/using-accounts/cash-account/), também em inglês, orienta quem usa o plano gratuito com uma conta só a tratar
o saque como despesa e a não lançar as compras. Para quem tem o plano pago e quer enxergar melhor, ela recomenda uma conta de dinheiro. Li as duas páginas em 28 de dezembro de 2026.

O que nunca funciona é um pouco de cada, porque é daí que saem os R$ 254. Se quiser trocar de jeito, troque logo antes de um saque, com a carteira quase
vazia.

## E o Pix Troco? E o depósito em dinheiro?

A regra é a mesma: pergunte em qual coluna o dinheiro foi parar.

- **Pix Troco.** Você faz um Pix maior que a compra e
  [recebe a diferença em dinheiro](https://blog.nubank.com.br/como-sacar-dinheiro-com-pix-conheca-pix-saque-e-pix-troco/). Num Pix de R$ 94, são R$ 54 de mercado
  e uma transferência de R$ 40 para a carteira. Na mesada, os R$ 40 são despesa em "Dinheiro".
- **Pix Saque.** Sem compra nenhuma, é um saque como outro qualquer.
- **Depósito.** Se você controla a carteira, é uma transferência de volta para o banco. Ninguém gastou, ninguém ganhou.
- **Extrato importado.** Cada saque chega como uma linha igual às outras. Troque para transferência, ou coloque em "Dinheiro", antes de confiar no total. No Pursekin,
  crie antes a transferência ([guia](/pt-BR/docs/transfers#moving-cash), em inglês) e a importação pula essa linha se o valor for o mesmo.
  Uma linha com a tarifa embutida não vai bater, então apague essa você mesmo. Se o saque já entrou como despesa, apague-o e adicione a transferência.

E se a primeira contagem bater certinho, olhe os bolsos do casaco. Tem coisa aí.
