---
slug: haushaltsbuch-selbst-hosten-pt-br
language: pt-BR
translationOf: haushaltsbuch-selbst-hosten
title: "Quanto custa hospedar um app de orçamento em casa?"
description: "Se você já tem um Raspberry Pi 5, deixá-lo ligado em repouso custa cerca de € 0,98 por mês na tarifa alemã do exemplo. O aluguel com domínio sai por € 9,86."
tldr:
  - "Se você já tem um Raspberry Pi 5, deixá-lo ligado em repouso custa cerca de € 0,98 por mês na tarifa alemã do exemplo. O aluguel com domínio sai por € 9,86."
  - "Experimente o Actual Budget no computador. Antes de confiar todos os seus dados ao servidor, restaure uma cópia em outro lugar."
topic: "Perguntas"
intro: "Se você já tem um Raspberry Pi 5, deixá-lo ligado em repouso custa cerca de € 0,98 por mês na tarifa alemã do exemplo. O aluguel com domínio sai por € 9,86. Experimente o Actual Budget no computador. Antes de confiar todos os seus dados ao servidor, restaure uma cópia em outro lugar."
coverAlt: "Um pequeno servidor cresce num vaso com um livro de contas em cima. Ao lado há um regador."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

Para uma moeda só, eu começaria pelo Actual. Para classificar lançamentos por regras, olharia o Firefly III. Desenvolvo o [Pursekin](/pt-BR/docs/self-host) para famílias com logins separados e várias moedas. Ele precisa de Ubuntu, Docker Compose, domínio e e-mail para entrar. Os extratos vêm de arquivos.

## Quanto sai por ano?

| Equipamento           | Em repouso | Por mês | Por ano |
| --------------------- | ---------- | ------- | ------- |
| Raspberry Pi 5        | 3.6 W      | €0.98   | €11.76  |
| Intel N100            | 9 W        | €2.45   | €29.40  |
| VPS alugado e domínio | —          | €9.86   | €118.32 |

Preços na Alemanha em 28 de dezembro de 2026. Multiplique os watts por 730 horas, divida por 1.000 e multiplique por € 0,373 por kWh. A conta exclui a compra da máquina e o consumo extra em uso. O aluguel custa € 9,50 e o domínio € 0,36 por mês.

## Como testar o Actual no computador

Com o Docker aberto, o comando abaixo salva os dados na pasta do usuário e restringe o acesso à própria máquina. Use uma pasta vazia para testar.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

Abra http://127.0.0.1:5006 nesse computador e crie uma senha antes de começar. Para acessar de fora, configure HTTPS. Mantenha a porta do contêiner fora da internet.

## Dá para recuperar os dados?

Guarde uma cópia criptografada em outra máquina. Mantenha a senha e a configuração do servidor separadas da cópia. Siga o [guia de backup do Pursekin](/pt-BR/docs/backups) e restaure em um banco de dados de teste. Confira os últimos lançamentos e os saldos.

Restaure os arquivos à parte e abra um comprovante. Mesmo um banco de dados íntegro pode apontar para um arquivo perdido. Repita o teste após atualizar.

## Fontes

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
