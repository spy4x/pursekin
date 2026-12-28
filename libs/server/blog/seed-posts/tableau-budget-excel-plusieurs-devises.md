---
slug: tableau-budget-excel-plusieurs-devises
language: fr
translationOf: multi-currency-budget-spreadsheet
title: "Tableau de budget Excel gratuit pour plusieurs devises"
seoTitle: "Tableau de budget Excel gratuit, plusieurs devises"
description: "Un tableau de budget gratuit pour Excel, Google Sheets et LibreOffice. Il garde le taux de change de chaque jour, donc les mois passés ne bougent plus."
tldr:
  - "C’est un fichier .xlsx gratuit pour Excel, Google Sheets et LibreOffice, sans inscription ni macros. Son texte est en anglais."
  - "Pour chaque paiement, gardez trois choses : le montant, la devise et le taux de change du jour."
  - "Une seule case « taux du jour » réécrit le passé. Dans l’exemple, décembre passe de 1 818,72 $ à 1 891,44 $ sans un achat de plus."
  - "Google Sheets retrouve un ancien taux avec GOOGLEFINANCE. Excel le fait avec HISTORIQUE.ACTIONS, si vous avez Microsoft 365."
topic: Devises
intro: "Un tableau gratuit qui additionne un mois en plusieurs devises, et qui laisse le total du mois dernier tranquille quand le taux de change s’agite."
coverAlt: "Une boîte à œufs avec une pièce différente dans chaque alvéole : ronde, festonnée, à sept côtés, trouée. Dans l’une, un hérisson roulé en boule espère passer pour une devise."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Vous venez juste pour le fichier ? [Voici le tableau (.xlsx, gratuit)](/files/multi-currency-budget-spreadsheet.xlsx). Le mode d’emploi est plus bas.

![La feuille Month de décembre 2026, en anglais : 4 500,00 de revenus, 1 818,72 de dépenses, reste 2 681,28 dollars. En dessous, le budget et le réel par catégorie. Les restaurants dépassent de 6,84, en rouge. Les ramens le valaient bien.](/shots/blog-sheet-month.webp)

Ce tableau de budget Excel additionne un mois de dollars, d’euros et de yens, et donnera la même réponse
l’an prochain. Son secret : chaque paiement garde le taux de change de son propre jour.

**[Télécharger le tableau (.xlsx, 200 Ko)](/files/multi-currency-budget-spreadsheet.xlsx)**

Pour l’instant, le fichier n’existe qu’en anglais. Il a six feuilles, et je donne la traduction de chaque nom
la première fois qu’il apparaît. Votre anglais du collège suffira largement.

C’est un .xlsx ordinaire, qu’Excel et LibreOffice ouvrent tel quel. Dans Google Sheets, créez une feuille
de calcul vide, puis passez par [Fichier > Importer](https://support.google.com/docs/answer/40608?hl=fr).
Il ne contient ni macros ni liens vers d’autres fichiers, et ne demande pas votre adresse e-mail.

Je développe Pursekin, une appli de finances pour ceux qui jonglent avec les devises. Un marchand de
parapluies vous offre donc un journal pour vous abriter. C’est un bon journal.

## Comment remplir la première ligne ?

Le fichier s’ouvre sur un exemple : quelqu’un est payé en dollars, a son loyer en euros et part au Japon. Les
montants et les taux sont inventés. Les cases jaunes sont à vous, les blanches font les calculs.

Faites le tour du propriétaire, videz les cases jaunes de trois feuilles et mettez vos chiffres :

1. **Accounts (comptes) :** un nom, sa devise et ce qu’il contient aujourd’hui.
2. **Rates (taux) :** une date, et ce que vaut ce jour-là 1 euro ou 1 yen dans votre devise principale.
3. **Transactions (opérations) :** une date, un compte, une catégorie, un montant. Une dépense prend un signe
   moins.

La devise, le taux et le montant converti se remplissent tout seuls. La feuille Month (mois) affiche ensuite les
revenus, les dépenses et ce qui reste de chaque budget.

Votre devise principale tient dans une case de la première feuille, Start here (commencez ici). Choisissez le
yen et les totaux perdent leurs décimales, un demi-yen n’ayant jamais rien payé à personne. Les taux de l’exemple
sont en dollars : si vous passez à l’euro, saisissez-en de nouveaux.

## Quelles sont les trois colonnes d’un budget en plusieurs devises ?

Le montant, sa devise et le taux du jour. Tout le reste s’en déduit.

![Un tabouret à trois pieds, dont un manque, porte une haute pile de pièces. Une tortue remplace le pied absent, visiblement depuis un bon moment.](/shots/blog-sheet-two-legged-stool.svg)

| Déc. |          Payé | Dev. |   Taux |           En USD |
| ---- | ------------: | ---- | -----: | ---------------: |
| 1    | −&#8288;1 100 | EUR  |   1,10 | −&#8288;1 210,00 |
| 5    | −&#8288;86,40 | EUR  |   1,11 |    −&#8288;95,90 |
| 14   | −&#8288;4 800 | JPY  | 0,0064 |    −&#8288;30,72 |
| 26   | −&#8288;58,00 | EUR  |   1,14 |    −&#8288;66,12 |

La colonne du taux cherche le dernier taux connu à la date du paiement. Le 5 était un samedi, il a donc hérité
du taux de vendredi. Sans les contrôles de cases vides, la formule de la ligne 9 de Transactions est celle-ci :

```
=INDEX(Rates!$B$6:$I$505; EQUIV(A9; Rates!$A$6:$A$505; 1); EQUIV(E9; Rates!$B$5:$I$5; 0))
```

La dernière colonne multiplie le montant par le taux et arrondit au centime : `=ARRONDI(D9*F9; 2)`.

Dans le fichier, vous n’avez rien à traduire : le programme affiche chaque formule dans sa langue. Je donne ici
les noms d’Excel et de Google Sheets en français, avec des points-virgules. Si votre tableur est réglé
sur un pays à point décimal, séparez les arguments par des virgules.

Votre banque a appliqué son propre taux ? Écrivez-le par-dessus la formule, dans cette ligne seulement. Les autres
n’en sauront rien.

## Pourquoi une case « taux du jour » réécrit‑elle le mois dernier ?

Parce que tous les anciens paiements regardent cette case. Vous la mettez à jour en janvier, et décembre est
recalculé avec un taux qui n’existait pas en décembre.

![Un raton laveur sur un escabeau repeint en bleu le portrait de famille de trois chats, pour l’assortir au canapé neuf. Deux chats sont faits. Le troisième a compris.](/shots/blog-sheet-repainted-portrait.svg)

Beaucoup de tableaux faits maison marchent ainsi, et c’est très satisfaisant à l’œil : une case jaune
pour l’euro, une pour le yen, et toutes les lignes multipliées par elles. Voici le même décembre, compté des deux
façons :

| Quand vous regardez               | Un seul taux | Le taux de chaque jour |
| --------------------------------- | -----------: | ---------------------: |
| Le 8 janvier, avec un euro à 1,16 |   1 891,44 $ |             1 818,72 $ |
| Plus tard, avec un euro à 1,25    |   2 019,01 $ |             1 818,72 $ |

Voilà 200 $ de dépenses en plus dans un mois déjà terminé. Vous n’avez rien acheté. L’euro a monté, et votre loyer
du 1er décembre avec lui, sur le papier seulement.

Vérifiez vous-même. La dernière feuille, The trap (le piège), contient les deux versions. Passez-y l’euro à 1,25 et
regardez quelle colonne bouge. Ajoutez ensuite dans Rates une ligne datée du 15 janvier 2027, avec 1,25 pour l’euro et
0,0062 pour le yen : décembre reste à 1 818,72 $, et seule la feuille Accounts change.

Accounts, elle, a le droit de bouger. « Combien ai-je aujourd’hui ? » se calcule au taux d’aujourd’hui.
« Combien ai-je dépensé en décembre ? », aux taux de décembre.

## Comment retrouver le taux de change d’une date passée ?

Dans Google Sheets avec `GOOGLEFINANCE`, dans Excel avec `HISTORIQUE.ACTIONS`, et partout ailleurs en le tapant.

![Un blaireau en tablier de sommelier lève une bouteille devant la bougie et plisse les yeux pour deviner le millésime de la pièce qu’elle contient.](/shots/blog-sheet-coin-cellar.svg)

Le 28 décembre 2026, j’ai fait tourner toutes les formules du fichier dans deux programmes, LibreOffice 26.8 et
Gnumeric 1.12, et les totaux concordent. Ce sont de vieilles fonctions courantes, comme `SOMME.SI.ENS` et `EQUIV`,
qu’Excel et Google Sheets ont aussi, mais je n’ai encore ouvert le fichier dans aucun des deux. Les deux formules
ci-dessous n’existent que dans Google Sheets et dans Excel. Je les ai composées d’après les pages de Google et de
Microsoft, lues le même jour, et je ne les ai pas exécutées.

### Google Sheets : le taux d’une date avec GOOGLEFINANCE

Avec votre devise principale sur la première feuille et la date en A6, voici ce qui va dans la case B6 de Rates :

```
=INDEX(GOOGLEFINANCE("CURRENCY:"&B$5&'Start here'!$B$3; "price"; $A6); 2; 2)
```

Donnez-lui une date, et `GOOGLEFINANCE` renvoie un petit tableau avec des en-têtes, même pour un seul jour.
`INDEX` en extrait le nombre. C’est écrit sur
[la page de Google](https://support.google.com/docs/answer/3093281?hl=fr), qui précise aussi que les données
sont fournies « en l’état » et ne sont pas faites pour la Bourse.

Une fois les nombres affichés, copiez-les et recollez-les en tant que valeurs. Un taux devenu simple nombre ne
change plus d’avis.

### Excel : HISTORIQUE.ACTIONS, avec Microsoft 365

```
=HISTORIQUE.ACTIONS("EUR/USD"; A6; A6; 0; 0; 1)
```

Elle demande le cours de clôture d’un seul jour, sans la ligne d’en-têtes. D’après
[la page de Microsoft](https://support.microsoft.com/fr-fr/excel/functions/stockhistory-function), il faut
Microsoft 365 Personnel, Famille, Business Standard ou Business Premium. Cette page ne parle pas des paires de
devises. Elles figurent dans
[l’annonce de l’équipe Excel](https://techcommunity.microsoft.com/blog/excelblog/announcing-stockhistory/1404338)
(en anglais), qui dit aussi que les week-ends sont sautés. Si le texte ne passe pas, l’annonce conseille de
convertir d’abord la paire en type de données Actions.

Le [type de données Devises](https://support.microsoft.com/fr-fr/excel/get-a-currency-exchange-rate) d’Excel demande
aussi Microsoft 365 et donne le taux actuel. Pour le mois dernier, c’est une très belle réponse à une autre question.

### Dans n’importe quel programme : à la main

La Banque centrale européenne publie des
[taux de référence](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
(page en anglais) les jours ouvrés, vers 16 h, heure d’Europe centrale. Ils disent ce que vaut 1 euro. Si l’euro
est votre devise principale, retournez-les : avec un euro à 1,16 dollar, tapez `=1/1,16` pour le dollar. Pour le franc
suisse ou le dollar canadien, même recette, les deux sont dans la liste.

Une ligne par semaine suffit à une famille. Ajoutez toujours la nouvelle en bas et laissez les anciennes
tranquilles. Décembre en a encore besoin.

## Comment noter un virement entre vos propres comptes ?

Sur deux lignes, toutes deux dans la catégorie Transfer (virement) : un moins là d’où l’argent part, un plus là où
il arrive. Aucune des deux n’est une dépense ni un revenu.

![Un poisson rouge saute d’un bocal à l’autre. Devant chaque bocal, un chat a déjà noué sa serviette, persuadé que c’est son dîner.](/shots/blog-sheet-leaping-goldfish.svg)

Dans l’exemple, 1 680 $ quittent le compte en dollars et 1 500 € arrivent sur le compte en euros. Ces 1 500 € paient
ensuite les courses et le loyer suivant.

Comptez le virement comme une dépense, et vous payez les mêmes courses deux fois : quand les dollars partent, puis
quand les euros partent. Avec les deux virements de l’exemple, décembre afficherait 3 698,72 $ au lieu de 1 818,72 $.

La feuille Month additionne quand même les virements : −&#8288;23,00 $. C’est ce que vous a coûté le change de votre
propre argent. Ce jour-là, 1 500 € valaient 1 665 $ et vous en avez payé 1 680, donc 15 $ sont restés au
bureau de change. Les yens ont coûté les 8 $ restants.

## Quand un tableur vaut‑il mieux qu’une appli ?

Quand une seule personne tient les comptes, fait quelques paiements par jour et aime voir comment tombent les
totaux. Un tableur vous appartient comme aucune appli ne vous appartiendra jamais. Envie d’une colonne « je regrette » ? Ajoutez-la.

![Une petite niche a gagné une tour, un balcon, un escalier en colimaçon et une antenne parabolique. Le chien est assis dehors, car il n’y a plus de place pour un chien.](/shots/blog-sheet-dog-house.svg)

Cela commence à faire mal quand :

- vous êtes deux à écrire dedans, l’un trie une seule colonne, et le loyer porte maintenant la date des ramens ;
- vous payez en caisse, « je le note ce soir » devient dimanche soir, et les tickets forment un petit massif ;
- la banque vous donne un relevé de 200 lignes, et la fonction d’import, c’est vous ;
- une troisième et une quatrième devise réclament leur taux chaque semaine, et vous voilà aussi banque centrale.

Le fichier a ses propres murs : 15 comptes, 8 devises en plus de la principale, 20 catégories et 1 000 opérations. À
trois paiements par jour, cela tient environ onze mois.

Si vous vous reconnaissez dans cette liste, Pursekin garde les trois mêmes choses pour chaque paiement et
[trouve lui-même le taux du jour](/fr/features/multi-currency). Un virement s’y écrit une seule fois, avec ses deux
montants.

Et si le chien tient encore dans la niche, gardez la niche.
