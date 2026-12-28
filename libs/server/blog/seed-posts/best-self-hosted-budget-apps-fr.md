---
slug: best-self-hosted-budget-apps-fr
language: fr
translationOf: best-self-hosted-budget-apps
title: "Quel logiciel de budget héberger chez soi ?"
description: "Pour une personne et une seule devise, je commencerais par Actual Budget. Il fonctionne sans serveur."
tldr:
  - "Pour une personne et une seule devise, je commencerais par Actual Budget. Il fonctionne sans serveur."
  - "Pour gérer plusieurs devises à deux avec des identifiants distincts, je comparerais Sure et Pursekin."
topic: "Questions"
intro: "Pour une personne et une seule devise, je commencerais par Actual Budget. Il fonctionne sans serveur. Pour gérer plusieurs devises à deux avec des identifiants distincts, je comparerais Sure et Pursekin."
coverAlt: "Un porte-monnaie juge un concours de tirelires, marteau en main. Sa place parmi les concurrents reste vide."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

Avant de louer un serveur, installez Actual Budget sur votre ordinateur et saisissez une semaine de dépenses. Cela vous suffira peut-être. Je développe Pursekin et je vends son hébergement. Pour les quatre autres, j’ai lu la documentation et le code le 27 décembre 2026, sans les installer.

## Qu’est-ce qui change au quotidien ?

| Application                                                | Point fort                            | Limite à vérifier                             |
| ---------------------------------------------------------- | ------------------------------------- | --------------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | Budget par enveloppes                 | Une devise, accès distincts via OpenID        |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | Règles et historique détaillé         | Chacun tient ses propres comptes              |
| [Sure](https://github.com/we-promise/sure)                 | Connexions bancaires et placements    | Vérifiez si votre banque figure dans la liste |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Saisie rapide sur Raspberry Pi        | Pas de budget                                 |
| [Pursekin](https://github.com/spy4x/pursekin)              | Comptes partagés en plusieurs devises | Relevés à importer par fichier                |

## Faites le test sur une semaine

Prenez un relevé avec un salaire, un achat et un virement vers votre livret. Vérifiez les soldes et assurez-vous que le virement ne gonfle pas les dépenses. Demandez à votre partenaire de saisir un achat sur son téléphone avec son propre identifiant. Si vous devez lui dicter votre mot de passe, vous avez votre réponse.

Chez PikaPods, les tarifs mensuels démarraient à 2 dollars pour Actual, 2,65 pour Firefly III et 2,95 pour Sure. Mon offre coûte 4 dollars par foyer et par mois. Chez vous, comptez l’électricité et le temps de maintenance.

Pursekin demande Ubuntu, un nom de domaine et un service de messagerie pour les codes de connexion. Lisez le [guide d’installation](/fr/docs/self-host) avant de louer et testez une restauration avant d’importer un an d’opérations.

## Sources

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
