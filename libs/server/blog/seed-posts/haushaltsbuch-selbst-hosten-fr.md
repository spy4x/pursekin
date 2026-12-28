---
slug: haushaltsbuch-selbst-hosten-fr
language: fr
translationOf: haushaltsbuch-selbst-hosten
title: "Combien coûte un logiciel de budget hébergé chez soi ?"
description: "Si vous avez déjà un Raspberry Pi 5, il consomme environ 0,98 € par mois au repos au tarif allemand de cet exemple. La location avec domaine revient à 9,86 €."
tldr:
  - "Si vous avez déjà un Raspberry Pi 5, il consomme environ 0,98 € par mois au repos au tarif allemand de cet exemple. La location avec domaine revient à 9,86 €."
  - "Essayez Actual Budget sur votre ordinateur. Avant de confier toutes vos données au serveur, restaurez une copie ailleurs."
topic: "Questions"
intro: "Si vous avez déjà un Raspberry Pi 5, il consomme environ 0,98 € par mois au repos au tarif allemand de cet exemple. La location avec domaine revient à 9,86 €. Essayez Actual Budget sur votre ordinateur. Avant de confier toutes vos données au serveur, restaurez une copie ailleurs."
coverAlt: "Un petit serveur surmonté d’un livre de comptes pousse dans un pot de fleurs. Un arrosoir est posé à côté."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

Pour une seule devise, je commencerais par Actual. Pour trier les opérations avec des règles, je regarderais Firefly III. Je développe [Pursekin](/fr/docs/self-host) pour les familles qui veulent des accès individuels et plusieurs devises. Il faut Ubuntu, Docker Compose, un domaine et une messagerie pour se connecter. Les relevés s’importent par fichier.

## Combien coûte une année ?

| Matériel            | Au repos | Par mois | Par an  |
| ------------------- | -------- | -------- | ------- |
| Raspberry Pi 5      | 3.6 W    | €0.98    | €11.76  |
| Intel N100          | 9 W      | €2.45    | €29.40  |
| VPS loué et domaine | —        | €9.86    | €118.32 |

Tarifs allemands du 28 décembre 2026. Multipliez les watts par 730 heures, divisez par 1 000 puis multipliez par 0,373 € par kWh. Le calcul exclut l’achat du matériel et le surcroît de consommation en charge. La location revient à 9,50 € et le domaine à 0,36 € par mois.

## Essayer Actual sur un ordinateur

Une fois Docker lancé, cette commande enregistre les données dans votre dossier personnel et limite l’accès à la machine. Utilisez un dossier vide pour l’essai.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

Ouvrez http://127.0.0.1:5006 sur ce même ordinateur et choisissez d’abord un mot de passe. Pour un accès à distance, configurez HTTPS. Gardez le port du conteneur inaccessible depuis Internet.

## Peut-on récupérer ses données ?

Conservez une copie chiffrée sur une autre machine. Gardez le mot de passe et la configuration du serveur à part. Suivez le [guide de sauvegarde de Pursekin](/fr/docs/backups) et restaurez dans une base de test. Comparez les soldes et les dernières opérations.

Restaurez les fichiers séparément et ouvrez un reçu. Même une base intacte peut renvoyer à un fichier disparu. Refaites ce test après une mise à jour.

## Sources

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
