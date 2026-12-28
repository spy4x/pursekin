---
slug: does-ynab-support-multiple-currencies-fr
language: fr
translationOf: does-ynab-support-multiple-currencies
title: "Peut-on gérer plusieurs devises dans YNAB ?"
description: "YNAB accepte une devise par budget. Pour un salaire en dollars et un loyer en euros, son guide conseille deux budgets."
tldr:
  - "YNAB accepte une devise par budget. Pour un salaire en dollars et un loyer en euros, son guide conseille deux budgets."
  - "Pour un voyage, une catégorie suffit souvent. Saisissez le montant définitif débité sur la carte."
topic: "Devises"
intro: "YNAB accepte une devise par budget. Pour un salaire en dollars et un loyer en euros, son guide conseille deux budgets. Pour un voyage, une catégorie suffit souvent. Saisissez le montant définitif débité sur la carte."
coverAlt: "Deux tirelires en forme de cochon se tournent le dos sur un canapé, séparées par des billets."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:13:43Z
newsletter: false
devto: false
---

Après avoir viré de quoi payer mon loyer, je veux savoir combien il me reste sur mes deux comptes réunis. Avec deux budgets, je dois convertir les soldes et faire la somme moi-même.

## Comment saisir le virement ?

Réservez une catégorie au virement dans le budget en dollars et inscrivez-y le débit. Dans le budget en euros, répartissez la somme reçue après déduction des frais. En regroupant vos comptes, écartez ces deux écritures du calcul des revenus et des dépenses.

Actual Budget propose une règle expérimentale avec un taux saisi à la main. À 1,10, les 2 400 euros valent 2 640 dollars dans le rapport. Si le cours passe à 1,15, il manque 120 dollars.

## D’où viennent les 100 dollars ?

Essayez avec 4 000 dollars et 2 000 euros. Faites passer le taux de 1,10 à 1,15. Le total passe de 6 200 à 6 300 dollars sans le moindre versement.

<CurrencySwing />

## Comment vérifier le mois entier ?

| Opération      | USD     | EUR     | USD/EUR | Valeur en USD |
| -------------- | ------- | ------- | ------- | ------------- |
| Début          | $4,000  | €2,000  | 1.10    | $6,200        |
| Salaire        | +$5,000 |         |         | +$5,000       |
| Assurance      | −$300   |         |         | −$300         |
| Virement       | −$2,240 | +€2,000 | 1.11    | −$20          |
| Loyer          |         | −€1,200 | 1.11    | −$1,332       |
| Courses        |         | −€400   | 1.14    | −$456         |
| Gain de change |         |         |         | +$128         |
| Fin            | $6,460  | €2,400  | 1.15    | $9,220        |

La banque débite 2 240 dollars et crédite 2 000 euros qui valent 2 220 dollars ce jour-là. Le change coûte donc 20 dollars. Sur les 128 dollars de gain de change, il reste 108. On retrouve bien 6 200 + 5 000 − 2 088 + 108 = 9 220.

Je développe [Pursekin](/fr/features/multi-currency). Il conserve les deux montants du virement, sans synchronisation bancaire. Vérifiez chaque solde dans la devise du relevé avant de comparer les totaux.

## Sources

[YNAB](https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno) · [Actual Budget](https://actualbudget.org/docs/budgeting/multi-currency/)
