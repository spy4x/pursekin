---
slug: kak-perenesti-dannye-iz-dzen-mani-pt-br
language: pt-BR
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "Como sair do Zenmoney sem perder o histórico"
seoTitle: "Como exportar dados do Zenmoney para um app de código aberto"
description: "Como exportar dados do Zenmoney em CSV, testar um único mês em um app de código aberto e achar as transferências que se disfarçam de gasto."
tldr:
  - "Exporte pelo app do Zenmoney no celular: Mais, Configurações, Exportar operações para CSV."
  - "Leve primeiro um mês fechado e confira. O resto do histórico vem quando esse mês bater."
  - "Confira os gastos separados dos saldos: uma transferência partida em duas só aparece nos gastos."
  - "Se você depende da sincronização automática com o banco, fique no Zenmoney."
topic: Perguntas
intro: "Para exportar os dados do Zenmoney para um app de código aberto, salve as operações em CSV, importe um único mês e compare saldos, gastos e transferências. Se o mês bater, traga o resto. Só olhar o saldo não resolve: ele bate mesmo com os gastos errados."
coverAlt: "Um gato laranja com uma malinha azul é o primeiro a entrar na casa nova. As caixas e a planta esperam o veredito na varanda."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

Na Rússia, quem entra primeiro na casa nova é o gato. A mudança fica na varanda esperando a opinião
dele. Com o histórico de gastos dá para fazer igual: um mês passa pela porta, e os outros dez anos
esperam do lado de fora.

Um dos apps abaixo, o Pursekin, sou eu que faço. Ou seja, estou apitando um jogo em que também jogo.
Por isso tudo o que digo sobre os outros tem link, conferido em 28 de dezembro de 2026. Só testei
arquivos no formato do Zenmoney no Pursekin. Sobre o Actual Budget e o Firefly III, conto o que está
na documentação deles.

## Quando é melhor continuar no Zenmoney?

Quando a compra de ontem já aparece lá sozinha e você quer que continue assim. O Zenmoney
[puxa as operações dos bancos conectados][zen-ai], e a lista dele tem mais de duzentos bancos de
vários países.

O Pursekin não se conecta a banco nenhum. Você baixa o extrato, importa e faz de novo no mês que vem.
Se da última vez a planilha de gastos durou até quinta-feira, leve isso em conta antes de encaixotar
as coisas.

Sair faz sentido se você quer código aberto, os dados no seu servidor ou contas compartilhadas em que
cada pessoa tem o próprio login. A comparação recurso por recurso está em
[Zenmoney e Pursekin lado a lado](/pt-BR/alternatives/zenmoney-alternative).

## Qual app de código aberto aceita o arquivo?

O trabalho da mudança depende de duas coisas: se o app reconhece as transferências entre as suas
contas e o que ele faz com uma segunda moeda.

| App                    | Arquivo do Zenmoney                                                                    | Transferências                                                      | Duas moedas                                                  | Licença  |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ | -------- |
| [Actual Budget][act]   | [CSV, uma conta por vez][act-imp]; você indica as colunas                              | [Pode reconhecer o outro lançamento na importação][act-tr]          | [Não diferencia moedas][act-cur]                             | MIT      |
| [Firefly III][ff]      | [CSV pelo Data Importer, que é separado][ff-file], com [um papel por coluna][ff-roles] | [Reconhece se as duas contas já estão cadastradas como suas][ff-tr] | [Guarda os dois valores][ff-cur]                             | AGPL-3.0 |
| [Pursekin][pk] (o meu) | [Reconhece direto](/pt-BR/features/import)                                             | Reconhece se a linha traz as duas contas                            | Guarda os dois valores se as contas tiverem nomes diferentes | AGPL-3.0 |

O **Actual Budget** é uma ótima escolha para quem vive em uma moeda só e gosta do método dos
envelopes. Você vai ter que dividir o arquivo por conta e deixar, em cada transferência, apenas o
lado da conta em que está importando. Importe a primeira conta, marque o lançamento como
transferência e só então importe a segunda conta.

O **Firefly III** combina com quem gosta de criar regras e mantém um servidor por prazer. Cadastre as
contas antes. Se ele não souber que a poupança é sua, guardar dinheiro vira gasto.

O **Pursekin** eu escrevi para uma casa com dinheiro em várias moedas. Ele lê o formato do Zenmoney
sem configuração. Não tem conexão com bancos, app na App Store nem assistente de IA.

## Como exportar os dados do Zenmoney?

1. Abra o app no celular e espere terminar a sincronização.
2. Dê um nome diferente a cada conta. Se há um "Cartão" em rublos e outro "Cartão" em dólares, chame
   de "Cartão RUB" e "Cartão USD". O motivo está mais abaixo.
3. Vá em [«Ещё» → «Настройки» → «Экспорт операций в CSV»][zen-export], ou seja, Mais, Configurações,
   Exportar operações para CSV. Escolha todos os dados. Em algumas versões o item se chama só
   «Экспорт».
4. Salve o arquivo, faça uma cópia e não mexa mais no original.

Use o celular: o suporte do Zenmoney [já dizia há cinco anos][zen-web] que baixar o CSV pelo site tinha
parado de funcionar. A versão web ainda mostra um item de exportação, que eu não testei. Se for tentar,
não filtre por uma conta só. Segundo [um usuário][zen-filter], as transferências perdem o outro lado.

Se o Excel jogar tudo em uma coluna, use [a importação ou "Texto para Colunas"][zen-excel]. O separador
é o ponto e vírgula.

Esse arquivo tem anos de compras em texto puro, até aquelas das três da manhã. Melhor não mandar no
grupo da família.

## Teste primeiro a cópia de um mês

Escolha um mês já fechado, com pelo menos uma compra e uma transferência entre as suas contas. Se
houver câmbio no meio, melhor ainda.

1. Na cópia, deixe a primeira linha, com os nomes das colunas, e as linhas desse mês. Salve como CSV.
2. Anote, pelo extrato do banco, quanto havia em cada conta no começo e no fim do mês.
3. No Pursekin, escolha uma casa sem lançamentos. Abra "Contas", toque no menu de três pontos e
   escolha "Importar de outro app". Selecione a cópia. Antes de salvar, confira a prévia e as linhas
   que o aplicativo vai ignorar.
4. Preencha o saldo inicial de cada conta. As colunas que o Pursekin lê não trazem esse número, então
   as contas novas começam do zero.
5. Confira o mês com a planilha abaixo.

Anote as diferenças. "Desfazer a importação" remove os lançamentos importados. Os lançamentos
manuais e as alterações no saldo inicial das contas que já existiam ficam. Só faça as correções
depois de importar todo o histórico.

Faça o teste hoje com essa cópia; o Zenmoney continua no lugar. O Pursekin é grátis no
[seu próprio servidor](/pt-BR/docs/self-host), e na nuvem a importação pede um
[plano pago](/pt-BR/pricing).

## Por que os saldos batem e os gastos não?

Um novembro inventado: o cartão começa com 50.000 rublos e a poupança com 100.000. No mês inteiro há
uma compra de 2.400 e uma transferência de 10.000 do cartão para a poupança. Nenhum pão de queijo.
Bem que eu avisei que era inventado.

Cole isto na célula A1 do Excel ou do Google Planilhas:

```
Conta	Início	Receitas	Gastos	Transferências recebidas	Transferências enviadas	Deveria ter	No app novo	Diferença
Cartão	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
Poupança	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
Total	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

O cartão deve terminar com 37.600 e a poupança com 110.000. Somando as duas, há 2.400 a menos, o preço
da compra. Na linha Total, transferências recebidas e enviadas são iguais.

Agora imagine que a transferência chega partida: um gasto no cartão e uma receita na poupança. O autor
de [um script que analisa exportações do Zenmoney][zen-an] conta que o app muitas vezes não liga as
transferências entre contas suas em bancos diferentes. Ou seja, não é caso raro.

| O que conferir  | Transferência reconhecida | Transferência partida |
| --------------- | ------------------------: | --------------------: |
| Cartão no fim   |                    37.600 |                37.600 |
| Poupança no fim |                   110.000 |               110.000 |
| Receitas        |                         0 |                10.000 |
| Gastos          |                     2.400 |                12.400 |

Os saldos batem até o último rublo. Só que, no relatório, quem fez uma compra de 2.400 gastou 12.400 e
ainda arrumou um bico que ninguém conhecia. Então confira as duas coisas: o saldo de cada conta e o
total de gastos.

![Uma moeda pula de um pote de vidro para outro. No meio, a caixa registradora já imprimiu um cupom que chega ao chão.](/shots/blog-pereezd-chek.svg)

No Actual, abra "All accounts", selecione o débito e o crédito de mesmo valor e escolha
[Make transfer][act-tr]. No Pursekin, depois de importar todo o histórico, substitua os dois
lançamentos por uma transferência. Se forem dezenas de pares, vincule os lançamentos no Zenmoney
antes de exportar.

## O que dá errado com duas moedas e tarifas?

Trocar 9.000 rublos por 100 dólares é uma transferência. Saem rublos, entram dólares, e você não gastou
nada. Na planilha, faça uma linha Total para cada moeda. O Excel soma rublo com dólar e nem fica
vermelho.

A importação do Pursekin tem aqui um [defeito conhecido][bug]. Foi isto que meus arquivos de teste
fizeram em 28 de dezembro de 2026:

- **As contas têm nomes diferentes.** Saem 9.000 rublos, entram 100 dólares, uma transferência. Certo.
- **As duas contas se chamam "Cartão".** Nada de transferência. Aparece um gasto de 9.000 rublos, e os
  100 dólares vão para a mesma conta em rublos, onde a importação pula a linha porque a moeda não
  combina. Por isso pedi para trocar os nomes.
- **O banco cobra tarifa.** Saem 10.100 rublos do cartão e chegam 10.000. O Pursekin registra uma
  transferência de 10.100, e sobram 100 na poupança. Depois de importar todo o histórico, corrija a
  transferência para 10.000 e lance um gasto de 100.

![Duas malas azuis idênticas na esteira do aeroporto. Uma se abriu e mostra botas de feltro; a outra, chinelos e uma máscara de mergulho.](/shots/blog-pereezd-chemodany.svg)

Confira também as dívidas, uma por uma. Há nove anos o suporte do Zenmoney [confirmou][zen-debt] que
uma dívida em outra moeda é exportada na moeda principal do seu perfil no Zenmoney. Não sei se isso mudou.

## Quanto histórico cabe em uma importação?

O Pursekin aceita arquivos de até 5 MB e 20.000 linhas. Se passar disso, divida por ano e mantenha a
linha com os nomes das colunas no topo de cada parte. Uma casa comporta 100 contas e 100 categorias.
Quem chega perto da centésima já deve ter uma só para tampa de pote.

![Um sofá entalado na diagonal em uma porta. Ao lado, em cima de um banquinho, um serrote espera com educação.](/shots/blog-pereezd-divan.svg)

Desfaça o teste antes de carregar tudo. O saldo inicial também muda: agora é o que havia na conta antes
da primeira operação do arquivo. Se ficar o de novembro, nenhum saldo vai bater.

Para cada arquivo, some as linhas salvas e as ignoradas. Confira se o total bate com o número de
linhas de dados do CSV e descubra por que cada linha foi ignorada. Os lançamentos sem categoria vão
para "Uncategorized".

## Quando apagar o Zenmoney?

Use os dois apps por um mês e preencha a planilha de novo. O CSV original fica guardado para sempre;
ocupa menos espaço que uma foto da planta.

Se depois de um mês você só abre o app novo para comparar com o antigo, já tem a resposta. O gato voltou
para a varanda, e ninguém ganha discussão com gato.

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
