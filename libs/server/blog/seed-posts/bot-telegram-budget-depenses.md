---
slug: bot-telegram-budget-depenses
language: fr
translationOf: track-expenses-in-a-telegram-bot
title: "Peut-on suivre son budget avec un bot Telegram ?"
seoTitle: "Bot Telegram pour le budget : lequel choisir, que lui taire"
description: "Oui : un bot note un achat en quelques secondes, mais relit mal un mois. Trois types comparés, ce qu’il ne faut jamais envoyer, et la méthode sans bot."
tldr:
  - "Un bot Telegram est bon à une chose : noter un achat avant de l’oublier. Pour relire, corriger et prévoir, il faut un tableau ou une appli."
  - "Lequel choisir ? Pour une simple liste, une discussion privée sans bot suffit. Pour bricoler, votre propre bot et votre tableur. Pour des soldes et des bilans, le bot d’une appli avec export."
  - "Celui qui gère le bot peut lire tout ce que vous lui écrivez. N’envoyez jamais de numéro de carte, de mot de passe ni de code de la banque."
  - "Vous pouvez commencer ce soir sans bot : une ligne par achat dans une discussion privée, et dix minutes le dimanche pour faire le total."
topic: Questions
intro: "Un bot note le café avant qu’il ne refroidisse. Voici les trois sortes de bots, ce que chacun peut lire, et une semaine entière dans une simple discussion, sans aucun bot."
coverAlt: "Un petit robot bleu, assis sur un tabouret à une table de café, écrit dans un carnet à côté d’une tasse fumante, de trois pièces et d’un avion en papier."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T12:00:00Z
newsletter: false
devto: false
---

Oui, on peut suivre ses dépenses avec un bot Telegram, et pour noter un achat sur le moment il est difficile à battre :
la discussion est déjà ouverte, et `1,80 café` s’écrit plus vite qu’on ne retrouve sa carte de fidélité. La suite, il
la fait mal. Ce n’est pas l’endroit pour relire un mois, corriger mardi dernier ou prévoir le mois d’après.

Choisissez donc un bot pour ce qu’il y a derrière, car c’est là que vivra votre journal de dépenses. Le bot, lui, n’est
qu’une boîte aux lettres bien élevée.

Autant le dire tout de suite : cela convient à ceux qui ont déjà Telegram ouvert toute la journée. Si vous devez
l’installer exprès, gardez la méthode sans bot, plus bas, et appliquez-la dans la messagerie que vous ouvrez vraiment.

## Quel type de bot choisir ?

Il y en a trois, et de l’extérieur ils se ressemblent :

| Bot         | Votre travail         | Les données     | Pour les sortir |
| ----------- | --------------------- | --------------- | --------------- |
| Tout prêt   | Un clic               | Chez son auteur | S’il exporte    |
| Le vôtre    | Un soir, puis réparer | Votre feuille   | Déjà chez vous  |
| D’une appli | S’inscrire, relier    | Dans l’appli    | L’appli exporte |

![Un mur percé de trois fentes à lettres bleues identiques. Derrière la première, l’armoire cadenassée d’un inconnu ; derrière la deuxième, un bureau avec un registre vide et une burette d’huile ; derrière la troisième, un meuble bleu aux tiroirs pleins de pièces triées.](/shots/blog-telegram-three-slots.svg)

**Le bot public tout prêt** est le plus rapide : on le cherche, on appuie sur Démarrer, on écrit. Avant d’écrire,
regardez qui se trouve en face. [@ExpenseBot](https://t.me/ExpenseBot), par exemple, joue franc jeu : sa page renvoie à
[son code](https://github.com/muety/telegram-expense-bot), et l’on voit donc ce qu’il enregistre. GitHub indique
cependant que ce code est archivé, en lecture seule, depuis le 17 décembre 2024. Le bot répondra peut-être encore des
années. Simplement, personne n’a promis de décrocher le téléphone.

**Votre propre bot, relié à une feuille de calcul**, est le choix des bricoleurs, et les données sont à vous dès la première
ligne. Inutile de partir de rien.
[Ce modèle n8n](https://n8n.io/workflows/20277-track-telegram-expenses-with-data-tables-and-monthly-reports/) range les
dépenses dans une table de n8n, envoie le bilan du mois quand on tape `/report` et propose même un `/undo` pour annuler.
[Celui-ci, pour Google Sheets](https://github.com/R3D4NG3L/PersonalExpenseReport), tourne avec Apps Script et vous prie de
ne pas renommer ses feuilles ni ses colonnes, ce que vous ferez évidemment en mars.

Un détail à vérifier : certains modèles transmettent votre message à une IA, pour que vous puissiez écrire librement.
[Celui-là](https://n8n.io/workflows/6970-track-expenses-from-telegram-to-google-sheets-with-gpt-41-mini/) passe par
OpenAI. C’est pratique, et cela fait une entreprise de plus au courant de votre café.

**Le bot d’une appli de budget** est la porte de service d’une maison qui a déjà des comptes, des catégories et des
graphiques. On s’inscrit une fois, on relie la discussion, et la dépense arrive à côté de tout le reste. C’est le bon
choix si vous voulez de toute façon les bilans. Pour une simple liste, cela fait beaucoup de meubles.

J’ai ouvert toutes ces pages le 28 décembre 2026. Je les ai lues, je n’ai pas essayé les bots.

## Qui peut lire ce que j’écris à un bot ?

Celui qui le gère. Ce n’est pas le défaut d’un bot en particulier, ils fonctionnent tous ainsi.
[Le guide de Telegram pour les développeurs](https://core.telegram.org/bots/faq) énumère ce qu’un bot reçoit, et « tous les
messages des discussions privées avec les utilisateurs » en fait partie.
[Sa politique de confidentialité](https://telegram.org/privacy) précise que les bots des autres sont
indépendants de Telegram.

![Un grand perroquet bleu à lunettes se penche de son perchoir vers un ticket de caisse. À côté, une carte bancaire vient d’être enfermée en vitesse dans un petit coffre.](/shots/blog-telegram-parrot.svg)

La discussion n’est pas non plus chiffrée de bout en bout. Telegram conserve les discussions ordinaires, chiffrées, sur
ses serveurs. Seuls les [échanges secrets](https://telegram.org/privacy) utilisent une clé connue des deux
interlocuteurs et de personne d’autre. Parler à un bot, c’est donc parler à un perroquet attentif : aimable, rapide, et il
retient tout.

[Telegram conseille](https://telegram.org/faq) de traiter tout bot comme un inconnu. Pour un journal de dépenses, je
le traduis ainsi :

- **Vous pouvez envoyer :** un montant, un mot ou deux, une catégorie. « 34,20 supermarché » dit peu de choses de vous,
  même si une année entière en dit davantage.
- **N’envoyez jamais :** un numéro de carte ou un IBAN, un mot de passe, une capture de l’appli de la banque, ni un message
  transféré de la banque. Ceux-là contiennent volontiers un code ou votre solde.

Et avant le premier achat, quatre questions :

1. **Qui le gère ?** Cherchez un nom, un site, une politique de confidentialité. L’absence de réponse en est une.
2. **Puis-je tout récupérer ?** Cherchez l’export et essayez-le dès la première semaine, quand vous n’avez que neuf lignes à perdre.
3. **Puis-je tout effacer ?** Selon Telegram, chaque bot doit avoir une politique de confidentialité, et son développeur
   doit supprimer vos données si vous le demandez, sauf celles que la loi l’autorise à garder,
   par exemple pour les impôts. Sans politique propre,
   [la politique standard](https://telegram.org/privacy-tpa) s’applique, et elle permet aussi de demander une copie.
4. **Et s’il s’arrête ?** Un bot fait par passion dure autant que la passion. Si la seule copie est chez lui, votre
   année 2026 part avec.

## Peut-on s’en sortir sans bot ?

Oui, et je commencerais par là. Telegram a des [messages enregistrés](https://telegram.org/faq), une discussion avec
soi-même. À deux, prenez votre discussion de couple. Aucun bot ne lit, mais cela reste une discussion ordinaire dans le
nuage : la liste « jamais » vaut toujours.

Un message par achat, toujours dans le même ordre :

```
montant quoi, catégorie
```

Telegram note la date pour vous. Un remboursement prend un signe moins. Si le bus de mardi vous revient mercredi, mettez le jour
devant : `mar 2,10 bus, transport`. Voici une semaine entière :

| Jour | Message                    |
| ---- | -------------------------- |
| Lun  | 34,20 supermarché, courses |
| Lun  | 1,80 café, sorties         |
| Mar  | 2,10 bus, transport        |
| Mer  | 12,50 déjeuner, sorties    |
| Jeu  | 9,40 pharmacie, santé      |
| Jeu  | 19,90 lampe, maison        |
| Ven  | 46,00 resto, sorties       |
| Sam  | 51,60 supermarché, courses |
| Sam  | -19,90 lampe, maison       |

La lampe était plus belle dans le magasin.

Le dimanche, réglez un minuteur sur dix minutes et recopiez les lignes dans un tableau à quatre colonnes : date, montant, quoi,
catégorie, avec les titres en ligne 1. Ensuite, `=SOMME.SI(D:D;"courses";B:B)` fait le total d’une catégorie :

| Catégorie   |        Total |
| ----------- | -----------: |
| Courses     |      85,80 € |
| Sorties     |      60,30 € |
| Transport   |       2,10 € |
| Santé       |       9,40 € |
| Maison      |       0,00 € |
| **Semaine** | **157,60 €** |

![Une table de cuisine le dimanche : un gros minuteur bleu en forme d’œuf, un croissant, une tasse et un carnet ouvert. Sept petits avions en papier font la queue pour être notés.](/shots/blog-telegram-sunday-egg-timer.svg)

Ce sont ces dix minutes qui servent. Personne n’apprend rien en tapant « 1,80 café ». On apprend le dimanche, quand les
sorties font 60,30 € et qu’un seul resto en représente les trois quarts.

N’importe quel tableau convient. Si vous payez en plusieurs devises,
[celui-ci](/fr/blog/tableau-budget-excel-plusieurs-devises) contient déjà les formules. Et pour garder la discussion
brute sur votre disque, [Telegram Desktop sait l’exporter](https://telegram.org/blog/export-and-more).

Au bout d’un mois, vous saurez à qui vous avez affaire. Discussion pleine et tableau vide : un bot qui remplit le tableau mérite
une soirée. Les deux vides : aucun bot n’y changera rien, et l’apprendre ne vous a rien coûté.

## Que fait le bot d’une appli de budget, et que ne fait-il pas ?

J’en développe un, je peux donc être précis, même sur la partie ennuyeuse. Envoyez `/expense 12.50` au
[bot de Pursekin](/fr/features/telegram-bot) : la dépense est enregistrée aussitôt, avec le compte et la catégorie de la
fois précédente. `/income` fait de même pour un revenu, `/transfer` déplace de l’argent entre vos comptes. `/balance` montre ce que
vous avez, `/month` le mois en cours et ses cinq plus grosses catégories. Les notifications de l’appli arrivent au même
endroit.

![Un petit robot bleu prend une seule pièce à son guichet. Un long ticket de caisse, un vieux micro et un appareil photo instantané attendent poliment derrière un cordon.](/shots/blog-telegram-robot-coins-only.svg)

L’autre moitié, maintenant. Il ne comprend pas le texte libre : « café avec Thomas, 1,80 » ne mène nulle part. Il ignore les
photos de tickets et les messages vocaux. Il n’accepte ni note ni autre date : ce que vous envoyez s’est passé aujourd’hui, et
le reste se modifie dans l’appli. Et dans un groupe, il refuse de parler d’argent, car vos cousins n’ont pas besoin de votre solde.

Si les photos vous manquent déjà, prenez un bot qui les lit. Regardez juste à deux fois où elles partent.

## Quand un bot est-il le mauvais outil ?

Quand vous voulez faire autre chose que noter une ligne. Trois signes :

- **Vous faites beaucoup de petits paiements par jour.** Si presque tout passe par la carte, la banque a déjà tapé la
  liste. Importez le relevé dans une appli ou une feuille de calcul, et gardez la discussion pour
  [les espèces](/fr/blog/suivre-depenses-en-especes-retrait-budget), qu’aucune banque ne note à votre place.
- **Vous voulez des bilans.** Une discussion montre à merveille les dix derniers messages. Elle n’a pas d’avis sur la
  question de savoir si octobre a été pire que l’an dernier.
- **Vous vous corrigez à deux.** Sur Telegram, vous modifiez vos propres messages. La faute de frappe de l’autre reste là
  jusqu’à ce que l’autre s’en occupe. Il vous faut un tableau ou une appli partagés, où chacun peut corriger une ligne.

![Une baignoire remplie à ras bord de pièces et de tickets. À côté, une petite cuillère portant une seule pièce repose sur une tasse minuscule, et la grosse vanne bleue de vidange reste inutilisée.](/shots/blog-telegram-teaspoon-bath.svg)

Recopier un relevé entier dans une discussion, ligne par ligne, c’est vider une baignoire à la petite cuillère. Ça marche, et on
admirera votre patience. Il y a aussi une bonde.
