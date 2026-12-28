---
slug: kak-vesti-semeynyy-byudzhet-fr
language: fr
translationOf: kak-vesti-semeynyy-byudzhet
title: "Un tableau de budget familial pour deux salaires différents"
description: "Anna et Pavel touchent 120 000 et 80 000 roubles nets. S’ils partagent les dépenses communes à parts égales, il manque 10 000 roubles à Pavel."
tldr:
  - "Anna et Pavel touchent 120 000 et 80 000 roubles nets. S’ils partagent les dépenses communes à parts égales, il manque 10 000 roubles à Pavel."
  - "Copiez le tableau dans Excel ou Google Sheets. Les formules comparent le budget au réel et indiquent ce qu’il reste à répartir."
topic: "Questions"
intro: "Anna et Pavel touchent 120 000 et 80 000 roubles nets. S’ils partagent les dépenses communes à parts égales, il manque 10 000 roubles à Pavel. Copiez le tableau dans Excel ou Google Sheets. Les formules comparent le budget au réel et indiquent ce qu’il reste à répartir."
coverAlt: "Des reçus couvrent la table de la cuisine. Une bouilloire occupe une chaise et un lapin en peluche la chaise haute."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:20:43Z
newsletter: false
devto: false
---

Combien chacun verse-t-il sur le compte joint ? Je commencerais par demander combien chacun souhaite garder pour lui. Dans cette famille fictive, la réponse change le versement de 20 000 roubles.

## Préparer le premier mois

Le couple prévoit d’épargner 14 000. Le logement, les courses et les sorties coûtent plus cher que prévu. Les transports et les vêtements compensent une partie de l’écart. Il reste 11 600 à épargner.

Collez tout le bloc en A1. Si le texte tient dans une seule colonne, séparez-le par tabulations. Vérifiez que B15 affiche 200000 et B16 zéro.

```
Catégorie	Prévu	Réel	Reste
Revenu d’Anna	120000	120000	=C2-B2
Revenu de Pavel	80000	80000	=C3-B3
Revenu total	=B2+B3	=C2+C3	=C4-B4
Logement et charges	58000	59400	=B5-C5
Téléphone et abonnements	3000	3000	=B6-C6
École et activités	12000	12000	=B7-C7
Courses et maison	45000	48700	=B8-C8
Transports	10000	8600	=B9-C9
Restaurants et loisirs	12000	14200	=B10-C10
Vêtements et santé	10000	6500	=B11-C11
Argent personnel	20000	20000	=B12-C12
Dépenses irrégulières	16000	16000	=B13-C13
Épargne	14000	11600	=B14-C14
Total réparti	=B5+B6+B7+B8+B9+B10+B11+B12+B13+B14	=C5+C6+C7+C8+C9+C10+C11+C12+C13+C14	=B15-C15
Sans affectation	=B4-B15	=C4-C15
```

Le mois suivant, dupliquez la feuille et effacez uniquement C2:C3 et C5:C14. Gardez les formules en C4, C15 et C16. Remplacez les montants prévus en colonne B.

Les 16 000 de dépenses irrégulières viennent du total annuel. Les vacances à 120 000, les cadeaux à 30 000, l’école à 24 000 et l’assurance à 18 000 donnent 192 000. Divisez par douze et mettez cette somme de côté chaque mois.

## Combien verser à deux ?

Il faut 180 000 en commun. À 90 000 chacun, il manque 10 000 à Pavel. Au prorata des revenus, ils versent 108 000 et 72 000 et gardent 12 000 et 8 000. En versant 110 000 et 70 000, ils gardent chacun 10 000.

Si 500 euros donnent 46 500 roubles sur le compte, notez les deux montants. Le taux de ce virement reste de 93 roubles pour un euro même si le cours change demain.

En fin de mois, comparez les soldes aux relevés. Choisissez un poste qui vous a surpris et convenez ensemble de ce que vous changerez le mois suivant.
