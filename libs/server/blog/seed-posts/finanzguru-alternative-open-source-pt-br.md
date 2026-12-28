---
slug: finanzguru-alternative-open-source-pt-br
language: pt-BR
translationOf: finanzguru-alternative-open-source
title: "Qual alternativa de código aberto substitui o Finanzguru na Alemanha?"
description: "O Hibiscus baixa os lançamentos se o banco aceitar FinTS. Para cuidar do orçamento no computador, eu testaria o Actual Budget."
tldr:
  - "O Hibiscus baixa os lançamentos se o banco aceitar FinTS. Para cuidar do orçamento no computador, eu testaria o Actual Budget."
  - "Nenhuma opção aberta abaixo reproduz por completo as conexões bancárias e a identificação de contratos do Finanzguru ao mesmo tempo."
topic: "Perguntas"
intro: "O Hibiscus baixa os lançamentos se o banco aceitar FinTS. Para cuidar do orçamento no computador, eu testaria o Actual Budget. Nenhuma opção aberta abaixo reproduz por completo as conexões bancárias e a identificação de contratos do Finanzguru ao mesmo tempo."
coverAlt: "Sob uma tampa de prata, um envelope guarda um extrato bancário com três círculos azuis e um monóculo."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

Do que você sentiria falta primeiro, dos lançamentos automáticos ou do aviso de renovação do plano de celular? Vendo a hospedagem do Pursekin. Comparei documentação e preços em 28 de dezembro de 2026, sem testar cada banco.

## O que o preço inclui?

| Aplicativo                                                | Conexão ou armazenamento                                    | Preço                                               |
| --------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------- |
| [Finanzguru](https://finanzguru.de/)                      | Sincronização automática, dados na Alemanha                 | Grátis, Plus € 0,99/semana                          |
| [Outbank](https://outbankapp.com/)                        | Dados criptografados nos dispositivos, identifica contratos | € 39,99/ano                                         |
| [MoneyMoney](https://moneymoney.app/)                     | Sincronização bancária no Mac                               | € 79,99/ano                                         |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | FinTS no computador                                         | Grátis                                              |
| [Actual Budget](https://github.com/actualbudget/actual)   | Conexão opcional via Enable Banking                         | Grátis                                              |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Data Importer separado no servidor                          | Grátis mais hospedagem                              |
| [Pursekin](https://github.com/spy4x/pursekin)             | Arquivos, logins separados e várias moedas                  | Servidor próprio ou nuvem por US$ 4/mês por família |

Os três primeiros têm código fechado. Se precisa identificar contratos, eu começaria pelo Outbank. Se prefere código aberto, confira se o Hibiscus aceita o seu tipo de conta naquele banco. O Pursekin não acessa o banco.

## Como levar o histórico?

O Finanzguru Plus exporta para Excel. Guarde o original e salve uma cópia em CSV. Ainda não testei um arquivo real do Finanzguru no [Pursekin](/pt-BR/features/import). Importe um mês de uma conta só. Confira as datas, o sinal dos estornos e o saldo final no extrato.

Se não bater, tente o arquivo do banco. Antes de cancelar a assinatura, salve os contratos e os prazos de aviso prévio à parte. A lista de débitos não mostra até quando dá para pedir o cancelamento.

## Fontes

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
