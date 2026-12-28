---
slug: kak-vesti-semeynyy-byudzhet-pt-br
language: pt-BR
translationOf: kak-vesti-semeynyy-byudzhet
title: "Planilha de orçamento familiar para quem ganha salários diferentes"
description: "Ana e Pavel recebem 120 mil e 80 mil rublos líquidos. Dividindo as despesas comuns pela metade, faltam 10 mil para Pavel."
tldr:
  - "Ana e Pavel recebem 120 mil e 80 mil rublos líquidos. Dividindo as despesas comuns pela metade, faltam 10 mil para Pavel."
  - "Copie a tabela para o Excel ou o Google Planilhas. As fórmulas comparam o previsto com o realizado e mostram o que falta distribuir."
topic: "Perguntas"
intro: "Ana e Pavel recebem 120 mil e 80 mil rublos líquidos. Dividindo as despesas comuns pela metade, faltam 10 mil para Pavel. Copie a tabela para o Excel ou o Google Planilhas. As fórmulas comparam o previsto com o realizado e mostram o que falta distribuir."
coverAlt: "Há recibos na mesa da cozinha. Uma chaleira ocupa uma cadeira e um coelho de pelúcia está no cadeirão."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:20:43Z
newsletter: false
devto: false
---

Quanto cada um transfere para a conta conjunta? Eu começaria perguntando quanto cada um vai guardar para uso pessoal. Neste exemplo fictício, a resposta muda a transferência em 20 mil rublos.

## Prepare o primeiro mês

O casal planeja guardar 14 mil. Moradia, mercado e restaurantes saem mais caros. Transporte e roupas compensam parte da diferença. No fim, conseguem guardar 11.600.

Cole o bloco inteiro em A1. Se ficar em uma coluna só, divida o texto por tabulações. Confira se B15 mostra 200000 e B16 mostra zero.

```
Categoria	Previsto	Realizado	Saldo
Renda de Ana	120000	120000	=C2-B2
Renda de Pavel	80000	80000	=C3-B3
Renda total	=B2+B3	=C2+C3	=C4-B4
Moradia e contas	58000	59400	=B5-C5
Telefone e assinaturas	3000	3000	=B6-C6
Escola e atividades	12000	12000	=B7-C7
Mercado e casa	45000	48700	=B8-C8
Transporte	10000	8600	=B9-C9
Restaurantes e lazer	12000	14200	=B10-C10
Roupas e saúde	10000	6500	=B11-C11
Dinheiro pessoal	20000	20000	=B12-C12
Despesas irregulares	16000	16000	=B13-C13
Reserva	14000	11600	=B14-C14
Total distribuído	=B5+B6+B7+B8+B9+B10+B11+B12+B13+B14	=C5+C6+C7+C8+C9+C10+C11+C12+C13+C14	=B15-C15
Sem destino	=B4-B15	=C4-C15
```

No mês seguinte, duplique a aba e apague só C2:C3 e C5:C14. Preserve as fórmulas em C4, C15 e C16. Troque os valores previstos na coluna B pelos seus.

Os 16 mil de despesas irregulares vêm do total do ano. Férias de 120 mil, presentes de 30 mil, escola de 24 mil e seguro de 18 mil somam 192 mil. Divida por doze e reserve esse valor todo mês.

## Quanto cada um transfere?

Os compromissos comuns somam 180 mil. Com 90 mil por pessoa, faltam 10 mil para Pavel. Na divisão proporcional à renda, entram 108 mil e 72 mil e sobram 12 mil e 8 mil. Com 110 mil e 70 mil, cada um fica com 10 mil.

Se 500 euros virarem 46.500 rublos na conta, anote os dois valores. A cotação daquela operação foi de 93 rublos por euro. Mantenha esse registro mesmo que a cotação mude amanhã.

No fim do mês, confiram os saldos nos extratos. Escolham uma despesa que surpreendeu e combinem o que mudar no próximo mês.
