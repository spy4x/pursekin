---
slug: what-the-first-version-of-my-finance-app-got-wrong-pt-br
language: pt-BR
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "Cinco erros de cálculo na primeira versão do meu app de finanças"
description: "Você digitava 100 mil ienes e meu aplicativo mostrava 10 milhões. O teste passava."
tldr:
  - "Você digitava 100 mil ienes e meu aplicativo mostrava 10 milhões. O teste passava."
  - "Reescrevi o aplicativo. Da primeira versão guardei os exemplos que mostravam onde as contas davam errado."
topic: "Meus erros"
intro: "Você digitava 100 mil ienes e meu aplicativo mostrava 10 milhões. O teste passava. Reescrevi o aplicativo. Da primeira versão guardei os exemplos que mostravam onde as contas davam errado."
relatedFeature: multi-currency
coverAlt: "Há uma maçã no balcão. Três visores do caixa mostram pilhas diferentes de moedas."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

Nenhum desses erros derrubava o aplicativo. Ele mostrava um número em que dava para acreditar. Hoje eu confiro estes casos.

## De onde vieram os 10 milhões de ienes?

O formulário usava duas casas decimais por padrão. O teste confirmava que 12 virava 1.200. Para dólares, certo. O iene não tem casas decimais. Hoje um teste digita ienes, dólares e dinares do Bahrein, com três casas, no formulário de verdade.

## Quanto custou uma única compra?

Três painéis davam três respostas. Um somava ienes com dólares direto. Outro usava a cotação de exemplo de 110,5 ienes por dólar quando a real estava perto de 154. Agora todos usam o mesmo cálculo. Cada lançamento é convertido pela cotação do dia e arredondado uma vez.

## Por que todo orçamento estourava na visão anual?

Eu comparava o mercado do ano inteiro com o limite de um mês. Agora confiro se os dois valores cobrem o mesmo período.

## Cadê a conta?

Quando faltava uma cotação, o saldo daquela conta sumia do total sem aviso. Se o total estiver incompleto, isso precisa aparecer ao lado dele.

## O que acontecia ao editar uma transferência?

Lendo o código, vi que ao trocar 100 dólares por 200, o outro lado viraria 20 mil ienes. O programa copiava o valor em centavos. A 154 ienes por dólar, seriam 30.800. Hoje registro os dois valores que aparecem no banco.

## Recomeçar resolveu tudo?

O novo importador teria lido Rp150,000 no arquivo do YNAB como 150 rupias indonésias. Interpretou a vírgula como separador decimal e dividiu o valor por mil. Hoje há um teste para essa grafia também.

## Fontes

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
