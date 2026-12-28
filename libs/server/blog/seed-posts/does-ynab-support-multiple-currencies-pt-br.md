---
slug: does-ynab-support-multiple-currencies-pt-br
language: pt-BR
translationOf: does-ynab-support-multiple-currencies
title: "Dá para usar mais de uma moeda no YNAB?"
description: "O YNAB aceita uma moeda por plano. Para receber em dólar e pagar aluguel em euro, a orientação é manter dois planos."
tldr:
  - "O YNAB aceita uma moeda por plano. Para receber em dólar e pagar aluguel em euro, a orientação é manter dois planos."
  - "Para uma viagem curta, crie uma categoria e lance o valor final que apareceu na fatura do cartão."
topic: "Moedas"
intro: "O YNAB aceita uma moeda por plano. Para receber em dólar e pagar aluguel em euro, a orientação é manter dois planos. Para uma viagem curta, crie uma categoria e lance o valor final que apareceu na fatura do cartão."
coverAlt: "Dois cofrinhos de porquinho estão de costas um para o outro no sofá, separados por algumas notas."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:13:43Z
newsletter: false
devto: false
---

Quando transfiro dinheiro para a conta em euros, quero saber quanto sobrou nas duas contas juntas. Com os planos separados, preciso converter e somar os saldos por conta própria.

## Como registrar a transferência?

Separe o dinheiro em uma categoria no plano em dólares e registre a saída nela. No plano em euros, distribua o valor que caiu na conta depois das tarifas. Ao juntar os relatórios, exclua os dois lançamentos para não aumentar artificialmente a renda e as despesas.

O Actual Budget tem uma regra experimental com cotação manual. A 1,10, o saldo de 2.400 euros aparece como 2.640 dólares. Se a cotação subir para 1,15, faltam 120 dólares no relatório.

## De onde vieram os 100 dólares?

Use 4.000 dólares e 2.000 euros. Mude a cotação de 1,10 para 1,15. O saldo total passa de 6.200 para 6.300 dólares sem nenhum depósito.

<CurrencySwing />

## Como fechar o mês?

| Lançamento    | USD     | EUR     | USD/EUR | Valor em USD |
| ------------- | ------- | ------- | ------- | ------------ |
| Saldo inicial | $4,000  | €2,000  | 1.10    | $6,200       |
| Salário       | +$5,000 |         |         | +$5,000      |
| Seguro        | −$300   |         |         | −$300        |
| Transferência | −$2,240 | +€2,000 | 1.11    | −$20         |
| Aluguel       |         | −€1,200 | 1.11    | −$1,332      |
| Mercado       |         | −€400   | 1.14    | −$456        |
| Ganho cambial |         |         |         | +$128        |
| Saldo final   | $6,460  | €2,400  | 1.15    | $9,220       |

Saíram 2.240 dólares e entraram 2.000 euros, que valiam 2.220 dólares naquele dia. O câmbio custou 20 dólares. Dos 128 de ganho cambial, sobraram 108. A conta fecha em 6.200 + 5.000 − 2.088 + 108 = 9.220.

Desenvolvo o [Pursekin](/pt-BR/features/multi-currency). Ele guarda os dois valores da transferência, mas não sincroniza com o banco. Confira o saldo de cada conta na moeda do extrato antes de conferir o total.

## Fontes

[YNAB](https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno) · [Actual Budget](https://actualbudget.org/docs/budgeting/multi-currency/)
