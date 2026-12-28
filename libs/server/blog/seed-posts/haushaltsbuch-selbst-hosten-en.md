---
slug: haushaltsbuch-selbst-hosten-en
language: en
translationOf: haushaltsbuch-selbst-hosten
title: "How much does it cost to host a budget app at home?"
description: "A Raspberry Pi 5 you already own costs about €0.98 a month to keep idle at the German electricity price below. A rented server with a domain costs €9.86 in this example."
tldr:
  - "A Raspberry Pi 5 you already own costs about €0.98 a month to keep idle at the German electricity price below. A rented server with a domain costs €9.86 in this example."
  - "Try Actual Budget on your own computer first. Before you trust any server with your only copy, restore a backup somewhere else."
topic: "Questions"
intro: "A Raspberry Pi 5 you already own costs about €0.98 a month to keep idle at the German electricity price below. A rented server with a domain costs €9.86 in this example. Try Actual Budget on your own computer first. Before you trust any server with your only copy, restore a backup somewhere else."
coverAlt: "A tiny server grows out of a flowerpot with a ledger on top. A watering can stands nearby."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

For my own budget in one currency I’d start with Actual. For rules that sort transactions, I’d look at Firefly III. I build [Pursekin](/docs/self-host) for families who want separate logins and several currencies. It needs an Ubuntu server, Docker Compose, a domain and email for sign-in. Bank statements come in as files.

## What does a year cost?

| Device                | Idle power | Monthly | Yearly  |
| --------------------- | ---------- | ------- | ------- |
| Raspberry Pi 5        | 3.6 W      | €0.98   | €11.76  |
| Intel N100            | 9 W        | €2.45   | €29.40  |
| Rented VPS and domain | —          | €9.86   | €118.32 |

These are German prices on 28 December 2026. Multiply watts by 730 hours, divide by 1,000 and multiply by €0.373 per kWh. That leaves out the hardware purchase and extra load. The rental is €9.50 plus €0.36 for the domain each month.

## Try Actual on one computer

With Docker running, the command below keeps the data in your home directory and limits access to this machine. Use an empty data directory for the trial.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

Open http://127.0.0.1:5006 on the same computer and set a password first. For remote access, configure HTTPS before you connect. Keep the raw Docker port private.

## Can you get the data back?

Keep an encrypted copy off the machine and store the recovery password and deployment configuration separately. Follow the [backup guide](/docs/backups) for Pursekin. Restore to a spare database and compare the latest entries and balances.

Restore uploaded files separately and open an actual receipt. A working database can still point to a missing file. Repeat the check after an update.

## Sources

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
