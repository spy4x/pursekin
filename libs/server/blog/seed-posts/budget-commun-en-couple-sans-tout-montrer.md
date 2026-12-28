---
slug: budget-commun-en-couple-sans-tout-montrer
language: fr
translationOf: share-a-budget-without-sharing-every-transaction
title: "Un budget commun en couple sans montrer toutes ses dépenses"
seoTitle: "Budget commun en couple sans montrer chaque dépense"
description: "Un budget pour le commun, un carnet pour chacun. Un ticket de 64 € découpé ligne par ligne, qui voit quoi, et ce que révèle un relevé bancaire."
tldr:
  - "C’est possible : un budget commun pour les dépenses du foyer, et un carnet à soi pour l’argent de chacun."
  - "Un ticket mélangé se coupe en deux. Sur 64 €, les 46 € de courses vont au budget commun, les 18 € d’achats perso dans le vôtre."
  - "Un accès en lecture seule ne cache rien : il empêche de modifier les lignes, pas de les lire."
  - "Le relevé de carte ou la photo du ticket montrent quand même les 18 €. Partagez la ligne, gardez le papier."
topic: Questions
intro: "Votre moitié a besoin de savoir ce que coûtent les courses. Pour les chaussettes, elle s’en remettra. Un ticket de 64 € suffit à montrer comment partager un budget et garder le reste pour soi, sans rien cacher d’important."
coverAlt: "Un ours et un hérisson derrière un plan de travail. Entre eux, un sac transparent avec une baguette, un poireau et du lait. Juste à côté, bien en vue, un petit sac en papier fermé."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Oui, on peut tenir un budget commun en couple sans montrer toutes ses dépenses. Il faut un budget partagé
pour ce que vous payez à deux, et un carnet séparé pour l’argent de chacun. Quand un ticket mélange les
deux, on le coupe : la part commune va dans le budget commun, le reste dans votre carnet. L’autre sait ce que
coûtent les repas, et les chaussettes restent entre vous et vos pieds.

La méthode marche avec un cahier, un tableur ou une application. Le seul moment délicat, c’est le ticket
mélangé. En voici un, ciseaux en main.

## Qu’est-ce qu’on note, et où ?

Camille fait les courses et paie 64 € avec sa carte. Il y a 46 € de nourriture pour la maison. Les 18 €
restants, c’est une paire de chaussettes à pois que personne n’avait prévue, à commencer par Camille.

| Ligne             |  Montant | Où ?   | Qui la voit |
| ----------------- | -------: | ------ | ----------- |
| Courses           |     46 € | À deux | Les deux    |
| Chaussettes       |     18 € | Perso  | Camille     |
| **Ticket entier** | **64 €** |        | Camille     |

Charlie voit que Camille a dépensé 46 € en courses ce jour-là. Le budget courses baisse de 46 €, et c’est
bien ce que les courses ont coûté. Avec 64 €, le gratin aurait l’air d’avoir coûté 18 € de plus.

**La vérification :** 46 € + 18 € = 64 €. Ce doit être le total du ticket et le montant débité de la carte.
Camille la fait dans son coin, puisque les trois chiffres sont de son côté. Charlie peut contrôler les 46 €
en ouvrant le frigo.

![Des ciseaux bleus géants coupent en deux un très long ticket. Du pain, du lait et des poireaux sont posés sur le grand morceau, et une paire de chaussettes à pois trône sur le petit.](/shots/blog-private-receipt-scissors.svg)

Si Camille suit aussi le solde de sa carte dans son carnet, il lui faut une ligne de plus, car la carte a bien
perdu 64 € :

| Carnet de Camille     |  Montant |
| --------------------- | -------: |
| Pour la maison        |     46 € |
| Chaussettes           |     18 € |
| **Débit de la carte** | **64 €** |

Les 46 € sont maintenant écrits à deux endroits. Aucun souci, tant que vous n’additionnez jamais les deux
carnets : 46 € + 64 € font 110 €, et personne n’a dépensé 110 €.

Une application vous demandera de quel compte viennent les 46 € communs. N’ajoutez pas la vraie carte du côté
commun. Créez un compte « Payé par Camille » qui démarre à zéro. Après ces courses, il affiche −46 € : ce que
Camille a avancé pour la maison jusqu’ici.

## Et si l’autre n’a qu’un accès en lecture ?

Il voit tout. Un rôle décide de qui peut **modifier** une ligne. Il ne dit rien de qui peut la lire.

Dans Pursekin, l’application que je développe, un Lecteur voit tous les comptes et toutes les opérations du
groupe, y compris celles d’avant son arrivée, et ne peut en modifier aucune. Supprimer la ligne n’arrange pas
tout de suite les choses : pendant 30 jours, n’importe quel Éditeur la retrouve parmi les opérations
supprimées. Bilan : Charlie est au courant pour les chaussettes, et ne peut même pas corriger la faute de
frappe.

![Un hérisson observe à la jumelle de théâtre une tasse tout à fait banale, posée sur un socle de musée derrière un cordon de velours. Un ours en casquette de gardien somnole sur un tabouret.](/shots/blog-private-museum-mug.svg)

Ce rôle a son utilité, pour quelqu’un qui veut suivre le budget sans jamais rien y écrire. Mais au moment
[d’inviter une personne dans le groupe](/fr/features/households), partez du principe qu’elle lira tout. Elle
en a le droit.

D’autres applications placent la limite ailleurs. D’après l’aide de Honeydue (en anglais), on choisit pour
chaque compte si l’autre voit
[le solde et les opérations, le solde seul, ou rien](https://support.honeydue.com/en/articles/3179542-will-my-partner-see-my-bank-account-balances-and-transactions),
et on peut
[masquer une opération précise](https://support.honeydue.com/en/articles/3283211-how-to-change-what-my-partner-can-see).
Pursekin ne fait ni l’un ni l’autre. Si vous voulez tout au même endroit avec quelques lignes masquées, ce
type d’outil vous ira mieux. Les deux pages datent de 2019 (consultées le 28 décembre 2026) : vérifiez que
l’application existe dans votre pays, et faites un essai avec un achat sans danger.

## Que révèlent un relevé et un ticket de caisse ?

Plus que la ligne que vous avez écrite. Voici ce que Charlie apprend selon ce que Camille partage :

| Camille partage       | Charlie apprend                                                         |
| --------------------- | ----------------------------------------------------------------------- |
| La ligne de 46 €      | Le jour, le montant, la catégorie, le compte, la note et qui l’a saisie |
| Une photo du ticket   | Chaque article, chaussettes comprises, et les 64 €                      |
| Ce paiement par carte | Le magasin et 64 €, donc 18 € partis quelque part                       |
| Le relevé complet     | Les 64 € et tout ce que Camille a payé dans le mois                     |

C’est le relevé qui trahit le plus souvent. Importer un fichier va plus vite que taper, alors toute la carte
se retrouve dans le budget commun : le coiffeur, la pharmacie, et la bijouterie deux semaines avant votre
anniversaire de rencontre.

![Une valise entre dans le scanner d’un aéroport. L’écran montre du pain, du lait, un canard en plastique, des chaussettes et un cadeau avec un nœud. À côté du tapis, un hérisson se cache les yeux.](/shots/blog-private-xray-suitcase.svg)

Quatre habitudes évitent presque tout :

- **Payez en deux fois.** D’abord les courses, puis vos affaires. Vous repartez avec deux tickets, deux
  paiements et aucune soustraction. Et si les 46 € passent sur la carte du compte commun, son relevé peut se
  partager tel quel.
- **Importez votre carte dans votre carnet seulement.** Les 46 € se tapent à la main dans le commun.
- **Laissez la photo de côté.** Besoin du ticket pour la garantie ? Gardez-le chez vous.
- **Relisez la note.** « Courses (hors chaussettes) », c’est un aveu.

## Que garder en dehors du budget commun ?

Ce que vous payez avec votre argent et qui ne change rien pour l’autre : loisirs, vêtements, un déjeuner avec
un ami, un cadeau jusqu’au jour où on le déballe. Et cela vaut dans les deux sens. Si Camille a son carnet,
Charlie a le sien, et personne ne se justifie.

D’autres choses sont trop grosses pour un carnet privé. Dites-les à voix haute, même si vous gardez les
montants pour vous :

- une dette, ou une échéance que vous avez ratée ;
- un changement dans vos revenus ;
- de l’argent commun parti ailleurs ;
- une épargne sur laquelle comptent vos projets à deux.

![Un éléphant est couché dans un salon sous un petit tapis bleu qui ne lui couvre que le dos. À côté, un hérisson boit son thé dans un fauteuil d’un air innocent, et un ours regarde depuis la porte.](/shots/blog-private-elephant-rug.svg)

La vie privée, c’est quand Charlie sait que Camille a son propre carnet, et à peu près combien y passe, sans
savoir pour les pois. Le secret, c’est quand Charlie apprend l’existence d’un crédit le jour où le loyer est
rejeté. Si vous espérez qu’un sujet ne viendra jamais sur la table, c’est souvent celui de ce soir.

## Comment s’y prendre ?

1. Décidez de ce qui est commun : courses, loyer, factures, le chat. Écrivez la liste.
2. Ouvrez le budget commun. Une feuille sur le frigo ou un tableur partagé suffisent. On n’y met que des
   dépenses communes, jamais une carte entière.
3. Ouvrez votre carnet là où vous seul avez accès. Dans un tableur, prenez un **fichier à part** : un
   onglet masqué du fichier commun réapparaît en deux clics.
4. Coupez les tickets mélangés le jour même. Une semaine plus tard, plus personne ne sait ce qu’étaient ces
   18 €.
5. Une fois par mois, regardez le budget commun ensemble. Les carnets, eux, restent fermés.

Dans Pursekin, ces deux carnets sont deux groupes sous le même identifiant : un avec votre moitié, et
[un dont vous êtes le seul membre](/fr/for/couples). Dans la version hébergée, chaque groupe a besoin de son
propre abonnement. Pour garder secrète une paire de chaussettes, un cahier fait l’affaire à moindre prix.

Et un second groupe, comme un second fichier, n’a rien d’un coffre-fort. Quiconque prend votre téléphone
déverrouillé peut l’ouvrir. Il sert à ne pas mélanger vos dépenses avec le budget commun. Pour cacher le cadeau
d’anniversaire, rien n’a encore remplacé le haut de l’armoire.
