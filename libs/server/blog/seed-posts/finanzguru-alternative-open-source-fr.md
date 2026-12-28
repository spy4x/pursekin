---
slug: finanzguru-alternative-open-source-fr
language: fr
translationOf: finanzguru-alternative-open-source
title: "Quelle alternative libre à Finanzguru en Allemagne ?"
description: "Hibiscus récupère les opérations si votre banque accepte FinTS. Pour tenir un budget sur ordinateur, j’essaierais Actual Budget."
tldr:
  - "Hibiscus récupère les opérations si votre banque accepte FinTS. Pour tenir un budget sur ordinateur, j’essaierais Actual Budget."
  - "Aucun des logiciels libres ci-dessous ne reprend à la fois toutes les connexions bancaires de Finanzguru et sa détection des contrats."
topic: "Questions"
intro: "Hibiscus récupère les opérations si votre banque accepte FinTS. Pour tenir un budget sur ordinateur, j’essaierais Actual Budget. Aucun des logiciels libres ci-dessous ne reprend à la fois toutes les connexions bancaires de Finanzguru et sa détection des contrats."
coverAlt: "Sous une cloche en argent, une enveloppe contient un relevé bancaire avec trois cercles bleus et un monocle."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

Qu’est-ce qui vous manquerait en premier, le relevé automatique ou le rappel du renouvellement du forfait mobile ? Je vends l’hébergement de Pursekin. J’ai comparé les tarifs et la documentation le 28 décembre 2026, sans tester chaque banque.

## Que comprend le prix ?

| Application                                               | Connexion ou stockage                                       | Tarif                                           |
| --------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------- |
| [Finanzguru](https://finanzguru.de/)                      | Synchronisation automatique, données en Allemagne           | Gratuit, Plus 0,99 €/semaine                    |
| [Outbank](https://outbankapp.com/)                        | Données chiffrées sur vos appareils, détection des contrats | 39,99 €/an                                      |
| [MoneyMoney](https://moneymoney.app/)                     | Synchronisation bancaire sur Mac                            | 79,99 €/an                                      |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | FinTS sur ordinateur                                        | Gratuit                                         |
| [Actual Budget](https://github.com/actualbudget/actual)   | Connexion facultative via Enable Banking                    | Gratuit                                         |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Data Importer séparé sur votre serveur                      | Gratuit hors hébergement                        |
| [Pursekin](https://github.com/spy4x/pursekin)             | Fichiers, accès individuels et devises multiples            | Serveur personnel ou cloud à 4 $/mois par foyer |

Les trois premiers sont propriétaires. Pour repérer les contrats, je regarderais Outbank. Si vous préférez un logiciel libre, vérifiez que Hibiscus accepte votre type de compte dans votre banque. Pursekin ne se connecte pas à la banque.

## Comment récupérer son historique ?

Finanzguru Plus exporte vers Excel. Conservez l’original et enregistrez une copie en CSV. Je n’ai pas essayé de véritable export Finanzguru dans [Pursekin](/fr/features/import). Commencez par un mois sur un seul compte. Vérifiez les dates, le signe des remboursements et le solde final sur le relevé.

En cas d’écart, essayez le fichier de la banque. Avant de résilier, sauvegardez les contrats et les délais de préavis à part. La liste des prélèvements ne donne pas la date limite pour résilier.

## Sources

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
