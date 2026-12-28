---
slug: best-self-hosted-budget-apps-pt-br
language: pt-BR
translationOf: best-self-hosted-budget-apps
title: "Cinco aplicativos de orçamento para hospedar em casa"
description: "Para uma pessoa que usa uma moeda só, eu começaria pelo Actual Budget. Ele funciona sem servidor."
tldr:
  - "Para uma pessoa que usa uma moeda só, eu começaria pelo Actual Budget. Ele funciona sem servidor."
  - "Para dividir contas em várias moedas, com um login por pessoa, eu compararia Sure e Pursekin."
topic: "Perguntas"
intro: "Para uma pessoa que usa uma moeda só, eu começaria pelo Actual Budget. Ele funciona sem servidor. Para dividir contas em várias moedas, com um login por pessoa, eu compararia Sure e Pursekin."
coverAlt: "Uma carteira com um martelo julga uma competição de cofrinhos. O lugar dela na mesa está vazio."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

Antes de alugar um servidor, instale o Actual Budget no computador e lance os gastos de uma semana. Talvez você já tenha resolvido o problema. Eu desenvolvo o Pursekin e vendo a versão na nuvem. Em 27 de dezembro de 2026, comparei os outros quatro pela documentação e pelo código, sem instalá-los.

## O que pesa no uso diário?

| Aplicativo                                                 | Ponto forte                            | Limitação                                |
| ---------------------------------------------------------- | -------------------------------------- | ---------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | Orçamento por envelopes                | Uma moeda e OpenID para logins separados |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | Regras e histórico detalhado           | Cada usuário mantém registros próprios   |
| [Sure](https://github.com/we-promise/sure)                 | Conexão bancária e investimentos       | Confira se aceita seu banco              |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Anotações rápidas em um Raspberry Pi   | Sem orçamentos                           |
| [Pursekin](https://github.com/spy4x/pursekin)              | Contas compartilhadas em várias moedas | Extrato só por arquivo                   |

## Faça o teste com uma semana

Pegue um extrato com salário, uma compra e um Pix entre duas contas suas. Confira os saldos e veja se o Pix virou despesa. Peça à outra pessoa para registrar a próxima compra pelo celular, com o próprio login. Se você tiver que ditar sua senha, já descobriu um limite.

Na data da comparação, o PikaPods hospedava o Actual a partir de US$ 2 por mês, o Firefly III por US$ 2,65 e o Sure por US$ 2,95. Minha nuvem custa US$ 4 por família por mês. Em casa, entram a energia e o tempo de manutenção.

O Pursekin exige Ubuntu, domínio e envio de códigos por e-mail. Leia o [guia de instalação](/pt-BR/docs/self-host) antes de contratar um servidor e teste a restauração do backup antes de importar um ano inteiro.

## Fontes

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
