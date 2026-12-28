---
slug: what-the-first-version-of-my-finance-app-got-wrong-fr
language: fr
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "Cinq erreurs de calcul dans la première version de mon appli de budget"
description: "On saisissait 100 000 yens et mon application en affichait dix millions. Le test passait."
tldr:
  - "On saisissait 100 000 yens et mon application en affichait dix millions. Le test passait."
  - "J’ai réécrit l’application. De la première version, j’ai surtout gardé les exemples qui reproduisaient les erreurs."
topic: "Mes erreurs"
intro: "On saisissait 100 000 yens et mon application en affichait dix millions. Le test passait. J’ai réécrit l’application. De la première version, j’ai surtout gardé les exemples qui reproduisaient les erreurs."
relatedFeature: multi-currency
coverAlt: "Une pomme est posée près de la caisse. Trois écrans affichent des piles de pièces différentes."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

Aucune de ces erreurs ne faisait planter l’application. Elle affichait un chiffre qu’on pouvait croire. Voici les cas que je vérifie désormais.

## D’où venaient les dix millions de yens ?

Le formulaire utilisait deux décimales par défaut. Le test confirmait que 12 donnait 1 200. C’est juste pour les dollars. Le yen n’a pas de décimales. Aujourd’hui, un test saisit dans le vrai formulaire des yens, des dollars et des dinars de Bahreïn à trois décimales.

## Combien coûtait un seul panier ?

Trois encadrés affichaient trois montants. L’un additionnait directement les yens et les dollars. Un autre utilisait un taux d’exemple de 110,5 yens par dollar quand le cours tournait autour de 154. Le calcul est désormais commun. Chaque opération est convertie au cours du jour de l’achat et arrondie une fois.

## Pourquoi tous les budgets annuels étaient-ils dépassés ?

Je comparais les courses de l’année entière au plafond d’un mois. Je vérifie maintenant que les deux montants couvrent la même période.

## Où était passé le compte ?

Quand il manquait un taux de change, le compte disparaissait du total sans avertissement. Si le total est partiel, il faut le dire juste à côté.

## Que se passait-il en modifiant un virement ?

En relisant le code, j’ai vu que passer de 100 à 200 dollars aurait donné 20 000 yens en face. Le programme copiait le nombre de cents. Au cours de 154, on attendait 30 800 yens. Je conserve désormais les deux montants du relevé.

## La réécriture a-t-elle suffi ?

Le nouvel import aurait lu Rp150,000 dans un export YNAB comme 150 roupies indonésiennes. Il prenait la virgule pour un séparateur décimal et divisait la somme par mille. Cette écriture a maintenant son test.

## Sources

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
