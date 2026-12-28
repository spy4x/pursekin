---
slug: planilha-de-gastos-em-varias-moedas
language: pt-BR
translationOf: multi-currency-budget-spreadsheet
title: "Planilha de gastos mensais em várias moedas: grátis para Excel"
seoTitle: "Planilha de gastos mensais em várias moedas, grátis"
description: "Planilha de gastos grátis para Excel, Google Planilhas e LibreOffice. Ela guarda a cotação de cada dia, e os meses que já passaram ficam como estavam."
tldr:
  - "É um .xlsx grátis para Excel, Google Planilhas e LibreOffice, sem cadastro nem macros. O texto do arquivo está em inglês."
  - "Guarde três coisas de cada pagamento: o valor, a moeda e a cotação daquele dia."
  - "Uma célula só com a cotação de hoje reescreve o passado. No exemplo, dezembro sobe de US$ 1.818,72 para US$ 1.891,44 sem compra nenhuma."
  - "O Google Planilhas busca cotações antigas com GOOGLEFINANCE. O Excel usa HISTÓRICODEAÇÕES, se você tiver o Microsoft 365."
topic: Moedas
intro: "Uma planilha grátis que soma um mês em várias moedas e deixa o total do mês passado quieto, mesmo quando o câmbio resolve passear."
coverAlt: "Uma caixa de ovos com uma moeda diferente em cada buraco: redonda, ondulada, de sete lados, furada. Num deles há um ouriço enrolado, torcendo para passar por dinheiro."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Só veio pelo arquivo? [Pegue a planilha aqui (.xlsx, grátis)](/files/multi-currency-budget-spreadsheet.xlsx). Logo abaixo eu conto como ela funciona.

![A aba Month de dezembro de 2026, em inglês: entrou 4.500,00, saiu 1.818,72, sobraram 2.681,28 dólares. Embaixo, orçamento e gasto real por categoria. Comer fora passou 6,84 do limite, em vermelho. O lámen valeu cada centavo.](/shots/blog-sheet-month.webp)

Esta planilha de gastos mensais soma um mês de dólares, euros e ienes, e vai dar o mesmo resultado daqui a
um ano. O segredo é que cada pagamento guarda a cotação do seu próprio dia.

**[Baixar a planilha (.xlsx, 190 KB)](/files/multi-currency-budget-spreadsheet.xlsx)**

Por enquanto o arquivo só existe em inglês. São seis abas, e eu traduzo o nome de cada uma na primeira vez
que ela aparece. Dá para se virar com o inglês do videogame.

É um .xlsx comum, que o Excel e o LibreOffice abrem direto. No Google Planilhas, crie uma planilha vazia e vá em
[Arquivo > Importar](https://support.google.com/docs/answer/40608?hl=pt-BR). Não tem macros nem links para
outros arquivos, e ninguém pede o seu e-mail.

Eu faço o Pursekin, um app de finanças para quem vive com várias moedas. Ou seja, um vendedor de guarda-chuva
está te dando um jornal para cobrir a cabeça. É um bom jornal.

## Como preencher a primeira linha?

O arquivo já vem com um exemplo: alguém que recebe em dólar, paga aluguel em euro e viaja para o Japão.
Os valores e as cotações são inventados. As células amarelas são suas; as brancas fazem a conta.

Dê uma olhada, limpe as células amarelas de três abas e coloque os seus números:

1. **Accounts (contas):** um nome, a moeda e quanto tem lá hoje.
2. **Rates (cotações):** uma data e quanto vale, nesse dia, 1 euro ou 1 iene na sua moeda principal.
3. **Transactions (lançamentos):** data, conta, categoria e valor. O que sai leva um sinal de menos.

A moeda, a cotação e o valor convertido aparecem sozinhos. A aba Month (mês) mostra então o que entrou, o que
saiu e quanto sobra de cada orçamento.

A sua moeda principal fica numa única célula da primeira aba, Start here (comece aqui). Se escolher o iene, os
totais perdem as casas decimais, porque meio iene nunca pagou nada. As cotações do exemplo estão em dólar: para
usar o real, digite cotações novas.

## Quais são as três colunas de uma planilha em várias moedas?

O valor, a moeda e a cotação daquele dia. O resto sai dessas três. Quatro pagamentos de dezembro ficam assim:

![Um banquinho de três pernas, sem uma delas, segura uma pilha alta de moedas. No lugar da perna está uma tartaruga que, pela cara, já faz isso há um bom tempo.](/shots/blog-sheet-two-legged-stool.svg)

| Dia |          Pago | Cód. |   Taxa |           Em USD |
| --- | ------------: | ---- | -----: | ---------------: |
| 1   | −&#8288;1.100 | EUR  |   1,10 | −&#8288;1.210,00 |
| 5   | −&#8288;86,40 | EUR  |   1,11 |    −&#8288;95,90 |
| 14  | −&#8288;4.800 | JPY  | 0,0064 |    −&#8288;30,72 |
| 26  | −&#8288;58,00 | EUR  |   1,14 |    −&#8288;66,12 |

A coluna da taxa procura a última cotação até a data do pagamento. O dia 5 foi um sábado, então ele ficou com a de
sexta. Sem as verificações de célula vazia, a fórmula da linha 9 de Transactions é esta:

```
=ÍNDICE(Rates!$B$6:$I$505; CORRESP(A9; Rates!$A$6:$A$505; 1); CORRESP(E9; Rates!$B$5:$I$5; 0))
```

A última coluna é o valor vezes a cotação, arredondado para centavos: `=ARRED(D9*F9; 2)`.

No arquivo não há nada para traduzir: o programa mostra cada fórmula no idioma dele. Os nomes aqui são os do
Excel e do Google Planilhas em português, com ponto e vírgula entre os argumentos. Se a sua planilha estiver
configurada para um país com ponto decimal, troque por vírgulas.

O banco ou o cartão usou a cotação dele? Digite por cima da fórmula, só naquela linha. As outras nem ficam
sabendo.

## Por que uma célula com a “cotação de hoje” muda o mês passado?

Porque todos os pagamentos antigos olham para essa célula. Você atualiza em janeiro, e dezembro é recalculado com
uma cotação que em dezembro não existia.

![Um guaxinim numa escadinha pinta de azul o retrato de família de três gatos, para combinar com o sofá novo. Dois gatos já foram. O terceiro entendeu tudo.](/shots/blog-sheet-repainted-portrait.svg)

Muita planilha feita em casa funciona assim, e é uma beleza de ver: uma célula amarela para o euro, uma
para o iene, e todas as linhas multiplicadas por elas. Aqui está o mesmo dezembro, contado dos dois jeitos:

| Quando você olha                | Uma cotação só | A cotação de cada dia |
| ------------------------------- | -------------: | --------------------: |
| 8 de janeiro, com o euro a 1,16 |   US$ 1.891,44 |          US$ 1.818,72 |
| Mais tarde, com o euro a 1,25   |   US$ 2.019,01 |          US$ 1.818,72 |

São US$ 200 a mais de gastos num mês que já acabou. Você não comprou nada. O euro subiu, e o seu aluguel de 1º de
dezembro subiu junto, só no papel.

Faça o teste. A última aba, The trap (a armadilha), tem as duas versões. Mude o euro para 1,25 ali e veja qual coluna
se mexe. Depois acrescente em Rates uma linha com a data de 15 de janeiro de 2027, 1,25 para o euro e 0,0062 para o
iene: dezembro continua em US$ 1.818,72, e só a aba Accounts muda.

Accounts tem que mudar mesmo. “Quanto eu tenho hoje?” se responde com a cotação de hoje. “Quanto gastei em
dezembro?”, com as de dezembro.

## Como achar a cotação de uma data passada?

No Google Planilhas, com `GOOGLEFINANCE`. No Excel, com `HISTÓRICODEAÇÕES`. Em qualquer lugar, digitando.

![Um texugo de avental de sommelier ergue uma garrafa contra a luz da vela e aperta os olhos para adivinhar a safra da moeda que está lá dentro.](/shots/blog-sheet-coin-cellar.svg)

Rodei todas as fórmulas do arquivo em dois programas, LibreOffice 26.8 e Gnumeric 1.12, em 28 de dezembro de 2026, e os
totais bateram. São funções antigas e comuns, como `CORRESP` e `ARRED`, que o Excel e o Google Planilhas também têm,
mas ainda não abri o arquivo em nenhum dos dois. As duas fórmulas abaixo só existem no Google Planilhas e no
Excel. Montei as duas a partir das páginas do Google e da Microsoft, lidas no mesmo dia, e não cheguei a rodá-las.

### Google Planilhas: a cotação de uma data com GOOGLEFINANCE

Com a sua moeda principal na primeira aba e a data em A6, isto vai na célula B6 de Rates:

```
=ÍNDICE(GOOGLEFINANCE("CURRENCY:"&B$5&'Start here'!$B$3; "price"; $A6); 2; 2)
```

Com uma data, `GOOGLEFINANCE` devolve uma tabelinha com cabeçalhos, mesmo que seja um dia só. `ÍNDICE` tira o número de
lá. É o que diz [a página do Google](https://support.google.com/docs/answer/3093281?hl=pt-BR), que também avisa que os
dados vêm no “estado em que se encontram” e não servem para operar na bolsa. A tradução dessa página
trocou até o atributo por “preço”; na versão em inglês ele é `"price"`, e é esse que eu uso.

Quando os números aparecerem, copie e cole como valores. Uma cotação que virou número puro não muda mais
de ideia.

### Excel: HISTÓRICODEAÇÕES, com o Microsoft 365

```
=HISTÓRICODEAÇÕES("EUR/USD"; A6; A6; 0; 0; 1)
```

Ela pede o fechamento de um único dia, sem a linha de cabeçalho. Segundo
[a página da Microsoft](https://support.microsoft.com/pt-br/excel/functions/stockhistory-function), é preciso ter
Microsoft 365 Personal, Family, Business Standard ou Business Premium. Essa página não fala de pares de moedas. Eles
aparecem no
[anúncio da equipe do Excel](https://techcommunity.microsoft.com/blog/excelblog/announcing-stockhistory/1404338)
(em inglês), que também conta que fins de semana são pulados. Se o texto não funcionar, o anúncio sugere
converter antes o par para o tipo de dados Ações.

O [tipo de dados Moedas](https://support.microsoft.com/pt-br/excel/get-a-currency-exchange-rate) do Excel também pede o
Microsoft 365 e dá a cotação atual. Para o mês passado, é uma ótima resposta para outra pergunta.

### Em qualquer programa: digitando

O Banco Central Europeu publica
[taxas de referência](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
(página em inglês) nos dias úteis, por volta das 16h da Europa Central. Elas dizem quanto vale 1 euro, e o real está na
lista. Com o real como moeda principal, a taxa do euro entra direto. Para o dólar, divida a taxa do real pela do
dólar: se 1 euro vale 6 reais ou 1,16 dólar, digite `=6/1,16`.

Uma linha por semana já basta para uma casa. Coloque sempre a nova no fim e não mexa nas antigas. Dezembro
ainda precisa delas.

## Como lançar uma transferência entre as suas próprias contas?

Em duas linhas, as duas na categoria Transfer (transferência): um menos onde o dinheiro saiu e um mais onde ele
chegou. Nenhuma delas é gasto, nem renda.

![Um peixinho dourado pula de um aquário para outro. Ao lado de cada aquário há um gato de guardanapo no pescoço, certo de que o jantar é dele.](/shots/blog-sheet-leaping-goldfish.svg)

No exemplo, US$ 1.680 saem da conta em dólar e € 1.500 chegam à conta em euro. Esses € 1.500 depois pagam o mercado e o
aluguel seguinte.

Se a transferência entrar como gasto, você paga o mesmo mercado duas vezes: quando os dólares saem e quando os
euros saem. Com as duas transferências do exemplo, dezembro mostraria US$ 3.698,72 no lugar de US$ 1.818,72.

A aba Month soma as transferências mesmo assim: −&#8288;US$ 23,00. É o que custou trocar o seu próprio dinheiro.
Naquele dia, € 1.500 valiam US$ 1.665 e você pagou US$ 1.680, então US$ 15 ficaram na casa de câmbio. Os ienes
levaram os outros US$ 8.

## Quando a planilha é melhor que um app?

Quando uma só pessoa cuida das contas, faz poucos pagamentos por dia e gosta de ver o total fechar. A
planilha é sua de um jeito que nenhum app vai ser. Quer uma coluna “me arrependi”? É só criar.

![Uma casinha de cachorro ganhou uma torre, uma varanda, uma escada caracol e uma antena parabólica. O cachorro está sentado do lado de fora, porque lá dentro já não cabe um cachorro.](/shots/blog-sheet-dog-house.svg)

Começa a doer quando:

- duas pessoas escrevem nela, uma ordena uma coluna só, e o aluguel fica com a data do lámen;
- você paga no caixa, pensa “depois eu anoto”, e domingo à noite tem uma montanha de cupons fiscais;
- o banco entrega um extrato de 200 linhas, e a função de importar é você;
- uma terceira e uma quarta moeda querem cotação toda semana, e agora você também é o Banco Central.

O arquivo também tem paredes: 15 contas, 8 moedas além da principal, 20 categorias e 1.000 lançamentos. Com três
pagamentos por dia, dá uns onze meses.

Se você se viu nessa lista, o Pursekin guarda as mesmas três coisas de cada pagamento e
[busca sozinho a cotação do dia](/pt-BR/features/multi-currency). Uma transferência é lançada uma vez só, com os
dois valores.

E, se o cachorro ainda cabe na casinha, fique com a casinha.
