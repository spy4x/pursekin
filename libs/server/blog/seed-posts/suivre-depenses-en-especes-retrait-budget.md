---
slug: suivre-depenses-en-especes-retrait-budget
language: fr
translationOf: how-to-track-atm-withdrawals-in-a-budget
title: "Retrait d’espèces : comment le noter dans son budget ?"
seoTitle: "Retrait d’espèces : comment le noter dans son budget"
description: "Notez le retrait comme un virement vers votre portefeuille, et seuls les achats comme dépenses. Un exemple sur 100 € et un tableau de caisse à copier."
tldr:
  - "Un retrait fait passer l’argent de la banque au portefeuille. La dépense commence quand vous payez quelque chose."
  - "100 € retirés et 27 € de courses, cela fait 27 € dépensés. Si votre budget affiche 127 €, il a compté les mêmes billets deux fois."
  - "Comptez vos espèces une fois par semaine. Ce qui manque devient une seule dépense, même sans la moindre idée de ce que c’était."
  - "Allergique aux tickets de caisse ? Comptez tout le retrait comme dépense, puis ne notez plus rien de ce que vous payez avec."
topic: Questions
intro: "Vous retirez 100 €, vous en dépensez 27 et votre budget affiche 127. Voici d’où viennent les cent euros de trop, deux façons de les éviter et un petit tableau qui retrouve les 5 € oubliés."
coverAlt: "Sur une piste d’athlétisme, un distributeur de billets en baskets passe un billet, comme un témoin de relais, à un portefeuille bleu déjà lancé."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Un retrait d’espèces se note dans le budget comme un virement de votre compte vers votre portefeuille. Seuls
les achats payés avec ces billets sont des dépenses. Le retrait lui-même ne coûte rien : vous aviez 100 € à la
banque, vous les avez maintenant en poche. Si la banque prend des frais, ces frais, eux, sont une dépense.

Trop d’écritures pour un sandwich ? Il existe une méthode plus paresseuse qui tombe juste aussi. Elle est
[un peu plus bas](#et-si-je-ne-veux-pas-noter-chaque-cafe), et je ne le répéterai à personne.

## Que donne le calcul, ligne par ligne ?

Donnez au portefeuille sa propre colonne, comme à une banque minuscule aux horaires déplorables. Vous partez de 500 €
sur le compte et d’un portefeuille vide :

| Ce qui se passe | Banque | Poche | Dépensé |
| --------------- | -----: | ----: | ------: |
| Départ          |  500 € |   0 € |     0 € |
| Retrait, 100 €  |  400 € | 100 € |     0 € |
| Courses, 27 €   |  400 € |  73 € |    27 € |
| Il manque 5 €   |  400 € |  68 € |    32 € |

Additionnez n’importe quelle ligne : banque, poche et dépensé font toujours 500 €. Tout est là. L’argent peut changer de
colonne, mais il ne peut pas quitter le tableau en douce.

Dans un carnet, ce sont trois colonnes. Dans une appli, le portefeuille est un compte de type « espèces » et le retrait
est un virement. J’en développe une, Pursekin, où
[les virements entre vos comptes](/fr/features/transfers) ne comptent pas comme des dépenses.

## Pourquoi mon budget affiche-t-il 127 € ?

Parce qu’il a compté les mêmes billets deux fois : au distributeur, puis à la caisse.

| Ce qui se passe | Banque | Dépensé |
| --------------- | -----: | ------: |
| Départ          |  500 € |     0 € |
| Retrait, 100 €  |  400 € |   100 € |
| Courses, 27 €   |  400 € |   127 € |

![Un billet monté sur deux jambes entre dans un tourniquet dont la lampe bleue est allumée. Une ligne en pointillés fait le tour du tourniquet et revient à l’entrée.](/shots/blog-cash-turnstile.svg)

Le plus vicieux, c’est que la colonne de la banque est juste. Elle dit 400 €, votre relevé dit 400 €, et vous refermez
l’ordinateur avec la sérénité d’un expert-comptable. Seules les dépenses sont fausses. C’est la somme de la ligne qui les
trahit : 400 € et 127 € font 527 €, alors que vous n’avez jamais eu plus de 500 €.

Pour corriger, transformez le retrait en virement. Laissez les courses tranquilles, elles n’ont rien fait.

## Où sont passés les 5 € ?

La banque garde la liste de tout. Votre portefeuille ne garde rien, à part la carte de fidélité d’un café qui a fermé. Une fois
par semaine, sortez donc les billets et comptez :

| Comptage                  | Exemple | Vous |
| ------------------------- | ------: | ---: |
| En poche la dernière fois |     0 € |      |
| Plus les retraits         |   100 € |      |
| Moins les achats notés    |    27 € |      |
| Il devrait rester         |    73 € |      |
| Il reste vraiment         |    68 € |      |
| Il manque                 |     5 € |      |

Copiez-le dans une feuille de calcul, les titres en ligne 1, et laissez la dernière colonne calculer. « Il devrait
rester », c’est `=C2+C3-C4`, et « Il manque », c’est `=C5-C6`.

![Une traînée de pièces part d’un portefeuille bleu ouvert et mène à une assiette où il manque une belle bouchée au croissant, à côté d’une tasse de café.](/shots/blog-cash-crumbs.svg)

Un café vous revient ? Ajoutez 5 € aux cafés. Rien ne vous revient ? Ajoutez 5 € à une catégorie « Espèces, aucune idée »
et passez à autre chose. Dans les deux cas, c’est une dépense payée par le portefeuille : il y reste 68 €, et les dépenses montent à
32 €. La banque reste à 400 €, elle n’y est pour rien.

S’il y a **plus** d’argent que prévu, cherchez un achat noté deux fois, un retrait oublié ou un ami qui vous a remboursé. Notez-le,
puis recomptez.

Ne courez pas après chaque euro. Ce comptage sert à savoir si « aucune idée » vaut 5 € par semaine ou 50 €. À 50 €, ce n’est
plus un oubli, c’est un loisir.

## Où mettre les frais de retrait ?

Les frais sont une dépense, le jour où vous les payez. Ils n’arrivent jamais dans votre poche, donc ne les incluez pas dans le virement. Voici
la même semaine, avec une banque qui prend 1 € pour un retrait dans un distributeur concurrent :

| Ce qui se passe | Banque | Poche | Dépensé |
| --------------- | -----: | ----: | ------: |
| Départ          |  500 € |   0 € |     0 € |
| Retrait, 100 €  |  400 € | 100 € |     0 € |
| Frais, 1 €      |  399 € | 100 € |     1 € |
| Courses, 27 €   |  399 € |  73 € |    28 € |
| Il manque 5 €   |  399 € |  68 € |    33 € |

Chaque ligne fait toujours 500 €.

![Un distributeur de billets dont la fente est fermée par une petite barrière de péage rayée. Une tirelire cochon tient la cabine, et un billet attend derrière la barrière.](/shots/blog-cash-toll.svg)

Votre relevé peut regrouper les frais de tout le mois sur une ligne à part. Notez-les alors à la date de cette ligne. S’ils
sont fondus dans le retrait, coupez les 101 € en deux : un virement de 100 € et une dépense de 1 €. Une catégorie « Frais
bancaires » suffit, et son total de décembre donne très envie de marcher jusqu’au distributeur de sa propre banque.

## Et si je ne veux pas noter chaque café ?

Alors comptez le retrait une seule fois, comme une seule dépense, et n’y pensez plus. Ces 100 € deviennent de l’argent de poche :
pour le budget, ils sont dépensés dès la sortie du distributeur. La suite reste entre vous et la boulangerie.

| Ce qui se passe | Banque | Dépensé |
| --------------- | -----: | ------: |
| Départ          |  500 € |     0 € |
| Retrait, 100 €  |  400 € |   100 € |
| Courses, 27 €   |  400 € |   100 € |
| Il manque 5 €   |  400 € |   100 € |

Ici, banque et dépensé font 500 € à chaque ligne, et la colonne du portefeuille disparaît. À condition d’être strict sur ce que
vous laissez de côté.

**Ne notez pas :**

- ce que vous payez avec ces billets, les 27 € de courses compris ;
- les 5 € manquants, déjà contenus dans les 100 € ;
- le virement vers le portefeuille, ni le portefeuille comme compte ;
- les billets qui restent à la fin du mois. Ils ont été comptés à la sortie du distributeur.

**Notez toujours :**

- le retrait, comme une seule dépense dans une catégorie « Espèces » ;
- les frais de retrait, comme une deuxième dépense. Avec l’euro de tout à l’heure, la semaine coûte 101 € ;
- tout ce que vous payez par carte, comme d’habitude ;
- les espèces redéposées à la banque, comme un remboursement dans la catégorie « Espèces ». Si vous déposez 40 €, la banque remonte
  à 440 € et les dépenses redescendent à 60 €. Ce n’est pas un revenu, même si cela fait plaisir.

![Un carnet bleu dort dans un petit lit, sous une couverture. Sur la table de nuit, un bocal plein de billets, un ruban noué autour du col.](/shots/blog-cash-notebook-asleep.svg)

## Quelle méthode choisir ?

La même semaine, vue par les deux :

| Le budget affiche | Portefeuille | Argent de poche |
| ----------------- | -----------: | --------------: |
| Dépensé           |         32 € |           100 € |
| En courses        |         27 € |             0 € |
| Espèces restantes |         68 € |     pas affiché |

**Suivez le portefeuille** si vous payez souvent en liquide, au marché par exemple, ou si vous voulez savoir ce que vous coûtent
vraiment les courses. Il faut une ligne par achat et un comptage par semaine.

**Prenez l’argent de poche** si le liquide sert aux petites choses, ou si vous avez déjà abandonné les tickets deux fois. Vous y perdez
en détail : les courses n’apparaissent jamais comme des courses, et les 68 € encore en poche ont l’air dépensés.

Vous serez en bonne compagnie dans les deux cas. Le
[manuel de GnuCash](https://lists.gnucash.org/docs/C/gnucash-guide/cbook-withdrawals1.html), en anglais, prévient que noter chaque achat
en espèces demande beaucoup de travail, et propose de noter ceux qui ont un ticket, puis d’ajuster le solde à ce que contient le
portefeuille. L’[aide de Goodbudget](https://goodbudget.com/help/using-accounts/cash-account/), en anglais elle aussi, conseille à ceux
qui ont la version gratuite et un seul compte de traiter le retrait comme une dépense, sans noter les achats. À ceux qui ont la version
payante et veulent y voir plus clair, elle recommande un compte d’espèces. J’ai lu ces deux pages le 28 décembre 2026.

La seule méthode qui ne marche jamais, c’est un peu des deux : elle donne 127 €. Pour changer, attendez le moment
juste avant un retrait, quand le portefeuille est à peu près vide.

## Et les billets rendus en caisse, et les dépôts ?

Même règle : demandez-vous dans quelle colonne l’argent est arrivé.

- **Des billets rendus à la caisse.** Vous payez 47 € par carte et le magasin vous remet 20 €. Cela fait 27 € de courses et un virement de
  20 € vers le portefeuille. Avec l’argent de poche, les 20 € sont une dépense « Espèces ».
- **Un dépôt à la banque.** Si vous suivez le portefeuille, c’est un virement en sens inverse. Rien n’est dépensé, rien n’est gagné.
- **Un relevé importé.** Chaque retrait y ressemble à n’importe quel paiement. Changez-le en virement, ou rangez-le dans « Espèces »,
  avant de croire le total. Dans Pursekin, créez d’abord le virement ([guide](/fr/docs/transfers#moving-cash), en anglais)
  et l’import ignorera cette ligne si le montant est le même. Une ligne qui inclut les frais ne correspondra pas : supprimez-la
  vous-même. Si le retrait est déjà importé comme dépense, supprimez-le, puis ajoutez le virement.

Et si le premier comptage tombe juste au centime près, vérifiez les poches du manteau. C’est louche.
