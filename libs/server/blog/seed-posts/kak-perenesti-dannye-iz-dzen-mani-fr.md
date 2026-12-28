---
slug: kak-perenesti-dannye-iz-dzen-mani-fr
language: fr
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "Quitter Zenmoney sans perdre son historique"
seoTitle: "Exporter ses données Zenmoney vers une application libre"
description: "Exporter ses données Zenmoney en CSV, tester un seul mois dans une application libre, puis repérer les virements qui se font passer pour des dépenses."
tldr:
  - "Exportez depuis l’application mobile de Zenmoney : Plus, Réglages, Exporter les opérations en CSV."
  - "Importez d’abord un mois terminé et vérifiez-le. Le reste de l’historique suivra."
  - "Contrôlez les dépenses à part : un virement coupé en deux laisse les soldes justes et gonfle les dépenses."
  - "Si vous tenez à la synchronisation bancaire automatique, restez sur Zenmoney."
topic: Questions
intro: "Pour exporter vos données Zenmoney vers une application libre, enregistrez vos opérations en CSV, importez un seul mois, puis comparez les soldes, les dépenses et les virements. Si le mois est juste, faites venir la suite. Des soldes corrects ne suffisent pas à le prouver."
coverAlt: "Un chat roux, une minuscule valise bleue dans la gueule, entre le premier dans la nouvelle maison. Les cartons et le ficus attendent son verdict sur le perron."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

En Russie, on fait entrer le chat en premier dans un nouveau logement. Les meubles attendent son
avis. Procédez de même avec vos comptes : un mois franchit la porte, les dix années restantes
patientent sur le perron.

Pursekin, l’une des applications ci-dessous, c’est moi qui la développe. J’arbitre donc un match que
je joue aussi. Tout ce que j’affirme sur les autres renvoie à une source, vérifiée le 28 décembre 2026.
Je n’ai testé des fichiers au format Zenmoney que dans Pursekin. Pour Actual Budget et Firefly III,
je m’appuie sur leur documentation.

## Quand vaut-il mieux rester sur Zenmoney ?

Quand vos courses d’hier apparaissent toutes seules et que cela vous convient très bien. Zenmoney
[récupère les opérations des banques connectées][zen-ai], et sa liste en compte plus de deux cents,
dans plusieurs pays.

Pursekin ne se connecte à aucune banque. Vous téléchargez un relevé, vous l’importez, et vous
recommencez le mois suivant. Si votre dernier cahier de comptes s’arrête au 4 janvier, tenez-en
compte avant de déménager.

Partir a du sens si vous voulez du code ouvert, vos données sur votre serveur, ou des comptes
communs où chacun a son propre accès. Pour le détail des fonctions, voyez
[Zenmoney et Pursekin côte à côte](/fr/alternatives/zenmoney-alternative).

## Quelle application libre peut lire le fichier ?

Le déménagement dépend de deux choses : l’application reconnaît-elle un virement entre vos propres
comptes, et que fait-elle d’une deuxième devise ?

| Application                | Fichier Zenmoney                                                                  | Virements internes                                                   | Deux devises                                                   | Licence  |
| -------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- | -------- |
| [Actual Budget][act]       | [CSV, un compte à la fois][act-imp], colonnes à associer                          | [Peut reconnaître la contrepartie à l’import][act-tr]                | [Ne distingue pas les devises][act-cur]                        | MIT      |
| [Firefly III][ff]          | [CSV via le Data Importer, à part][ff-file], avec [un rôle par colonne][ff-roles] | [Reconnus si les deux comptes existent déjà comme les vôtres][ff-tr] | [Garde les deux montants][ff-cur]                              | AGPL-3.0 |
| [Pursekin][pk] (la mienne) | [Reconnu tel quel](/fr/features/import)                                           | Reconnus si la ligne indique les deux comptes                        | Garde les deux montants si les comptes ont des noms différents | AGPL-3.0 |

**Actual Budget** est un très bon choix si vous vivez dans une seule devise et aimez la méthode des
enveloppes. Il faudra découper le fichier par compte et, pour chaque virement, ne garder que le côté
du compte dans lequel vous importez. Importez le premier compte, marquez l’opération comme virement,
puis importez le second compte.

**Firefly III** convient à ceux qui aiment écrire des règles et qui ont un serveur par plaisir. Créez
vos comptes d’abord. S’il ignore que l’épargne est à vous, chaque virement vers elle devient une
dépense.

**Pursekin**, je l’ai écrit pour un foyer dont l’argent est réparti en plusieurs devises. Il lit le
format de Zenmoney sans réglage. Il n’a ni synchronisation bancaire, ni application sur l’App Store,
ni assistant IA.

## Comment exporter ses données de Zenmoney ?

1. Ouvrez l’application mobile et laissez la synchronisation se terminer.
2. Donnez un nom distinct à chaque compte. Une « Carte » en roubles et une « Carte » en dollars
   deviennent « Carte RUB » et « Carte USD ». L’explication arrive plus bas.
3. Allez dans [«Ещё» → «Настройки» → «Экспорт операций в CSV»][zen-export], c’est-à-dire Plus,
   Réglages, Exporter les opérations en CSV. Prenez toutes les données. Selon la version, l’entrée
   s’appelle simplement «Экспорт».
4. Enregistrez le fichier, faites-en une copie et ne touchez plus à l’original.

Passez par le téléphone : l’assistance de Zenmoney [disait il y a déjà cinq ans][zen-web] que le
téléchargement CSV ne marchait plus sur le site. La version web affiche encore une entrée Export, que
je n’ai pas essayée. Si vous la tentez, ne filtrez pas sur un seul compte. D’après
[un utilisateur][zen-filter], les virements y perdent leur autre moitié.

Si Excel entasse tout dans une colonne, passez par
[l’importation ou « Convertir »][zen-excel]. Le séparateur est le point-virgule.

Ce fichier contient des années d’achats en clair, y compris ceux que vous aviez promis de ne plus
faire. Choisissez bien où vous le rangez.

## Essayez d’abord la copie d’un seul mois

Prenez un mois terminé, avec au moins un achat et un virement entre vos comptes. S’il contient un
change, c’est encore mieux.

1. Dans la copie, gardez la première ligne, celle des noms de colonnes, et les lignes de ce mois.
   Enregistrez en CSV.
2. Sur vos relevés bancaires, notez le solde de chaque compte au début et à la fin du mois.
3. Dans Pursekin, choisissez un foyer vide. Dans « Comptes », ouvrez le menu à trois points, puis «
   Importer depuis une autre application ». Sélectionnez la copie. Avant d’enregistrer, vérifiez
   l’aperçu et les lignes que Pursekin prévoit d’ignorer.
4. Indiquez le solde initial de chaque compte. Les colonnes que lit Pursekin n’en contiennent pas,
   et les nouveaux comptes partent donc de zéro.
5. Contrôlez le mois avec le tableau ci-dessous.

Notez les écarts. « Annuler l’import » retire les opérations importées. Les écritures manuelles et
les modifications du solde initial des comptes qui existaient déjà restent en place. Attendez
d’avoir importé tout l’historique pour faire les corrections.

Faites l’essai aujourd’hui sur cette copie, Zenmoney ne bouge pas pendant ce temps. Pursekin est
gratuit sur [votre propre serveur](/fr/docs/self-host) ; dans le cloud, l’import demande une
[formule payante](/fr/pricing).

## Pourquoi les soldes sont-ils justes et les dépenses fausses ?

Imaginons un mois de novembre. La carte démarre à 50 000 roubles, l’épargne à 100 000. Il s’y passe
deux choses : un achat de 2 400 roubles et un virement de 10 000 roubles vers l’épargne. Un mois
aussi calme n’existe que dans les exemples.

Collez ceci dans la cellule A1 d’Excel ou de Google Sheets :

```
Compte	Début	Revenus	Dépenses	Virements reçus	Virements émis	Attendu	Dans la nouvelle appli	Écart
Carte	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
Épargne	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
Total	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

La carte doit finir à 37 600 et l’épargne à 110 000. L’ensemble a baissé de 2 400, soit le prix des
courses. Sur la ligne Total, virements reçus et virements émis sont égaux.

Supposons maintenant que le virement arrive en deux morceaux, une dépense sur la carte et un revenu
sur l’épargne. L’auteur d’un [script d’analyse des exports Zenmoney][zen-an] signale que
l’application ne relie souvent pas les virements entre vos comptes de banques différentes. Le cas n’a donc rien d’exotique.

| Ce que vous vérifiez | Virement reconnu | Virement coupé en deux |
| -------------------- | ---------------: | ---------------------: |
| Carte à la fin       |           37 600 |                 37 600 |
| Épargne à la fin     |          110 000 |                110 000 |
| Revenus              |                0 |                 10 000 |
| Dépenses             |            2 400 |                 12 400 |

Les soldes tombent juste au rouble près. Pourtant, d’après le rapport, la personne qui a fait 2 400
roubles de courses en a dépensé 12 400 et cache un deuxième emploi. Vérifiez donc le solde de chaque
compte, puis le total des dépenses.

![Une pièce saute d’un bocal à l’autre. Entre les deux, la caisse enregistreuse a déjà imprimé un ticket qui traîne par terre.](/shots/blog-pereezd-chek.svg)

Dans Actual, ouvrez « All accounts », cochez le débit et le crédit du même montant et choisissez
[Make transfer][act-tr]. Dans Pursekin, une fois tout l’historique importé, remplacez les deux
opérations par un seul virement. S’il y en a des dizaines, reliez-les dans Zenmoney avant l’export.

## Que se passe-t-il avec deux devises ou des frais ?

Changer 9 000 roubles en 100 dollars, c’est un virement. Des roubles partent, des dollars arrivent et
vous n’avez rien dépensé. Dans le tableau, prévoyez une ligne Total par devise. Excel additionne les
roubles et les dollars sans le moindre scrupule.

L’import de Pursekin a ici un [défaut connu][bug]. Voici ce qu’ont donné mes fichiers d’essai le
28 décembre 2026 :

- **Les comptes ont des noms différents.** 9 000 roubles sortent, 100 dollars entrent, en un seul
  virement. C’est juste.
- **Les deux comptes s’appellent « Carte ».** Pas de virement. Vous obtenez 9 000 roubles de dépense
  et 100 dollars rattachés au même compte en roubles, une ligne que l’import ignore parce que la
  devise ne correspond pas. D’où le changement de nom.
- **La banque prélève des frais.** 10 100 roubles quittent la carte, 10 000 arrivent. Pursekin
  enregistre un virement de 10 100 et l’épargne affiche 100 de trop. Après l’import complet,
  corrigez le virement à 10 000 et ajoutez une dépense de 100.

![Deux valises bleues identiques sur un tapis à bagages. L’une s’est ouverte sur des bottes de feutre, l’autre sur des tongs et un masque de plongée.](/shots/blog-pereezd-chemodany.svg)

Regardez aussi les dettes une à une. Il y a neuf ans, l’assistance de Zenmoney
[confirmait][zen-debt] qu’une dette en devise étrangère s’exporte dans la devise principale de votre profil Zenmoney. J’ignore si cela a changé.

## Quelle quantité d’historique tient dans un import ?

Pursekin accepte un fichier de 5 Mo et de 20 000 lignes au plus. Au-delà, découpez par année et
gardez la ligne des noms de colonnes en tête de chaque morceau. Un foyer peut contenir 100 comptes et
100 catégories. À la centième, vous avez sans doute déjà séparé le fromage de chèvre du fromage de
brebis.

![Un canapé est coincé en diagonale dans une porte. Sur un tabouret voisin, une scie attend poliment.](/shots/blog-pereezd-divan.svg)

Annulez l’essai avant de tout charger. Le solde initial change aussi : il s’agit maintenant de ce que
contenait le compte avant la toute première opération du fichier. Avec celui de novembre, tous les
soldes seraient faux.

Pour chaque fichier, additionnez les lignes enregistrées et les lignes ignorées. Vérifiez que le
total correspond au nombre de lignes de données du CSV et cherchez la cause de chaque omission. Les
opérations sans catégorie vont dans « Uncategorized ».

## Quand supprimer Zenmoney ?

Gardez les deux applications pendant un mois, puis remplissez le tableau une deuxième fois. Conservez
le CSV d’origine : il prend moins de place qu’une photo du ficus.

Et si, au bout d’un mois, vous n’ouvrez la nouvelle application que pour la comparer à l’ancienne,
vous avez votre réponse. Le chat est ressorti sur le perron. Inutile de lui montrer le bail.

[zen-ai]: https://zenmoney.ru/ai/
[zen-export]: https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom
[zen-web]: https://support.zenmoney.ru/communities/1/topics/2929-eksport-dannyih
[zen-filter]: https://support.zenmoney.ru/communities/1/topics/828-v-eksport-csv-ne-podtyagivayutsya-dannyie
[zen-excel]: https://support.zenmoney.ru/communities/1/topics/698-kak-eksportirovat-v-excel
[zen-debt]: https://support.zenmoney.ru/communities/1/topics/815-eksport-dolgov-csv-v-fajle-nepravilno-ukazana-valyuta-tranzaktsij
[zen-an]: https://github.com/artempas/zenmoney_analytics
[act]: https://actualbudget.org/
[act-imp]: https://actualbudget.org/docs/transactions/importing/
[act-tr]: https://actualbudget.org/docs/transactions/transfers/
[act-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[ff]: https://www.firefly-iii.org/
[ff-file]: https://docs.firefly-iii.org/how-to/data-importer/import/file/
[ff-roles]: https://docs.firefly-iii.org/references/data-importer/roles/
[ff-tr]: https://docs.firefly-iii.org/how-to/data-importer/import/transfers/
[ff-cur]: https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/
[pk]: https://github.com/spy4x/pursekin
[bug]: https://github.com/spy4x/pursekin/issues/934
