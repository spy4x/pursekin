---
slug: bot-de-gastos-no-telegram
language: pt-BR
translationOf: track-expenses-in-a-telegram-bot
title: "Dá para controlar os gastos com um bot no Telegram?"
seoTitle: "Bot de gastos no Telegram: qual escolher e o que não enviar"
description: "Dá: o bot anota a compra em segundos, mas é ruim para rever o mês. Comparo três tipos, digo o que nunca enviar e mostro como fazer sem bot nenhum."
tldr:
  - "Um bot no Telegram é bom em uma coisa: anotar a compra antes que você esqueça. Para rever, corrigir e planejar, você precisa de uma planilha ou de um aplicativo."
  - "Qual escolher? Para uma simples lista, basta uma conversa privada, sem bot. Se você gosta de fuçar, monte o seu bot com planilha. Para saldos e relatórios, use o bot de um app que exporte dados."
  - "Quem cuida do bot pode ler tudo o que você escreve. Nunca envie número de cartão, senha nem código do banco."
  - "Você pode começar hoje sem bot: uma linha por compra numa conversa privada e dez minutos no domingo para somar."
topic: Perguntas
intro: "O bot anota o café antes de o café esfriar. Aqui estão os três tipos, o que cada um consegue ler e uma semana inteira numa conversa comum, sem bot nenhum."
coverAlt: "Um robozinho azul sentado num banco alto, à mesa de um café, escreve num bloquinho ao lado de uma xícara fumegante, três moedas e um avião de papel."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T12:00:00Z
newsletter: false
devto: false
---

Dá, sim, para controlar os gastos com um bot no Telegram, e para anotar a compra na hora é difícil achar coisa
melhor: a conversa já está aberta, e `8,50 café` você digita mais rápido do que acha o cartão fidelidade. O que vem depois ele
faz mal. Não é lugar para rever o mês, corrigir a terça-feira passada nem planejar o mês que vem.

Então escolha o bot pelo que está atrás dele, porque é lá que o seu diário de gastos vai morar. O bot em
si é só uma caixa de correio educada.

## Que tipo de bot de gastos escolher?

São três, e por fora parecem iguais:

| Bot       | Seu trabalho           | Os dados        | Como tirar       |
| --------- | ---------------------- | --------------- | ---------------- |
| Pronto    | Um toque               | Com quem o fez  | Se ele exportar  |
| Seu       | Uma noite, e consertos | Na sua planilha | Já está com você |
| De um app | Cadastro e vínculo     | No app          | O app exporta    |

![Uma parede com três caixas de correio azuis idênticas. Atrás da primeira, o armário de outra pessoa com cadeado; atrás da segunda, uma mesa com um livro-caixa vazio e uma almotolia; atrás da terceira, uma cômoda azul com moedas separadas.](/shots/blog-telegram-three-slots.svg)

**O bot público, já pronto**, é o caminho mais rápido: você procura, aperta Iniciar e escreve. Antes de escrever, descubra
quem está do outro lado. O [@ExpenseBot](https://t.me/ExpenseBot), por exemplo, joga limpo: a página dele leva
[ao código](https://github.com/muety/telegram-expense-bot), então dá para ver o que ele guarda. Só que o GitHub marca esse código
como arquivado, apenas para leitura, desde 17 de dezembro de 2024. Pode ser que o bot continue respondendo por
anos. É que ninguém prometeu atender o telefone.

**O seu próprio bot, ligado a uma planilha**, é a escolha de quem gosta de fuçar, e os dados são seus desde a primeira
linha. Não precisa começar do zero.
[Este modelo do n8n](https://n8n.io/workflows/20277-track-telegram-expenses-with-data-tables-and-monthly-reports/)
guarda os gastos numa tabela do próprio n8n, manda o relatório do mês quando você envia `/report` e tem até um `/undo` para desfazer.
[Este outro, para o Google Planilhas](https://github.com/R3D4NG3L/PersonalExpenseReport), roda em Apps Script e pede que você não
renomeie as abas nem as colunas, que é exatamente o que você vai fazer em março.

Um detalhe para conferir: alguns modelos mandam a sua mensagem para uma IA, para você escrever do jeito que quiser.
[Este aqui](https://n8n.io/workflows/6970-track-expenses-from-telegram-to-google-sheets-with-gpt-41-mini/) usa a da
OpenAI. É prático, e também é mais uma empresa sabendo do seu café.

**O bot de um aplicativo de orçamento** é a porta dos fundos de uma casa que já tem contas, categorias e
gráficos. Você se cadastra uma vez, vincula a conversa, e o gasto aparece junto com todo o resto. Vale a pena se
você quer os relatórios de qualquer jeito. Para uma simples lista, é móvel demais.

Abri todas essas páginas em 28 de dezembro de 2026. Eu li as páginas, não testei os bots.

## Quem consegue ler o que eu mando para um bot?

Quem cuida dele. Não é defeito de um bot específico, todos funcionam assim.
[O guia do Telegram para desenvolvedores](https://core.telegram.org/bots/faq) lista o que um bot recebe, e lá
estão "todas as mensagens de conversas privadas com usuários".
[A política de privacidade](https://telegram.org/privacy) acrescenta que os bots de terceiros são independentes do Telegram.

![Um grande papagaio azul de óculos se inclina do poleiro na direção de um recibo de papel. Ao lado, um cartão do banco foi guardado às pressas num cofrinho.](/shots/blog-telegram-parrot.svg)

A conversa também não tem criptografia de ponta a ponta. O Telegram guarda as conversas comuns, criptografadas, nos
servidores dele. Só os [chats secretos](https://telegram.org/privacy) usam uma chave que ninguém tem além das duas pessoas
conversando. Falar com um bot é falar com um papagaio atento: simpático, rápido e de ótima memória.

[O conselho do Telegram](https://telegram.org/faq) é tratar qualquer bot como um desconhecido. Para um diário de gastos, eu
traduzo assim:

- **Pode mandar:** um valor, uma ou duas palavras, uma categoria. "142,30 mercado" diz pouco sobre você, embora um ano
  inteiro diga bem mais.
- **Nunca mande:** número de cartão ou de conta, senha, print do app do banco ou mensagem encaminhada do banco. Essas adoram
  trazer um código ou o seu saldo.

E, antes da primeira compra, quatro perguntas:

1. **Quem cuida dele?** Procure um nome, um site, uma política de privacidade. Não ter resposta também é resposta.
2. **Consigo tirar tudo de lá?** Procure a exportação e teste já na primeira semana, quando você só tem nove linhas a perder.
3. **Consigo apagar?** O Telegram diz que todo bot precisa ter uma política de privacidade e que o desenvolvedor tem de apagar
   os seus dados se você pedir, exceto o que a lei permite guardar, como registros para fins fiscais. Sem política própria, vale [a padrão](https://telegram.org/privacy-tpa), que também dá
   direito a pedir uma cópia.
4. **E se ele parar?** Bot feito por hobby dura o que dura o hobby. Se a única cópia estiver lá, o seu 2026 vai junto.

## E se eu uso mesmo é o WhatsApp?

As perguntas são as mesmas quatro. Muda a caixa de correio, e continua havendo alguém atrás dela.
[O próprio WhatsApp explica](https://faq.whatsapp.com/1148840052398648/) que, quando uma empresa recebe a sua mensagem,
valem as práticas de privacidade dessa empresa. E o método sem bot, logo abaixo, funciona igualzinho lá.

## Dá para fazer sem bot nenhum?

Dá, e eu começaria por aqui. O Telegram tem as [Mensagens salvas](https://telegram.org/faq), uma conversa com você mesmo. Se
vocês dividem as contas, usem a conversa do casal. Nenhum bot lê junto, mas ela continua sendo uma conversa comum na
nuvem, então a lista do "nunca mande" continua valendo.

Uma mensagem por compra, sempre na mesma ordem:

```
valor o quê, categoria
```

A data quem põe é o Telegram. Devolução leva um sinal de menos. Se na quarta você lembrar do ônibus de terça, coloque o
dia na frente: `ter 5,30 ônibus, transporte`. Uma semana inteira fica assim:

| Dia | Mensagem                |
| --- | ----------------------- |
| Seg | 142,30 mercado, comida  |
| Seg | 8,50 café, na rua       |
| Ter | 5,30 ônibus, transporte |
| Qua | 32,00 almoço, na rua    |
| Qui | 27,90 farmácia, saúde   |
| Sex | 118,00 pizza, na rua    |
| Sáb | 164,70 mercado, comida  |
| Sáb | 89,90 abajur, casa      |
| Dom | -89,90 abajur, casa     |

O abajur era mais bonito na loja.

No domingo, marque dez minutos no timer e passe as linhas para uma planilha com quatro colunas: data, valor, o quê e
categoria. Os títulos ficam na linha 1. Aí `=SOMASE(D:D;"comida";B:B)` soma uma categoria:

| Categoria  |          Soma |
| ---------- | ------------: |
| Comida     |     R$ 307,00 |
| Na rua     |     R$ 158,50 |
| Transporte |       R$ 5,30 |
| Saúde      |      R$ 27,90 |
| Casa       |       R$ 0,00 |
| **Semana** | **R$ 498,70** |

![Uma mesa de cozinha no domingo: um grande timer azul em forma de ovo, um croissant, uma caneca e um caderno aberto. Sete aviõezinhos de papel fazem fila para serem anotados.](/shots/blog-telegram-sunday-egg-timer.svg)

O que vale são esses dez minutos. Ninguém aprende nada digitando "8,50 café". Aprende no domingo, quando comer na rua deu
R$ 158,50 e três quartos disso foram uma pizza.

Qualquer planilha serve. Se você paga em mais de uma moeda, [esta aqui](/pt-BR/blog/planilha-de-gastos-em-varias-moedas) já vem com
as fórmulas. E, se quiser a conversa guardada no computador,
[o Telegram Desktop exporta](https://telegram.org/blog/export-and-more).

Depois de um mês você vai saber que tipo de pessoa é. Conversa cheia e planilha vazia: um bot que preenche a planilha merece uma noite
sua. As duas vazias: não há bot que resolva, e descobrir isso saiu de graça.

## O que o bot de um aplicativo faz e o que não faz?

Eu faço um, então posso ser exato, inclusive na parte chata. Mande `/expense 12.50` para o
[bot do Pursekin](/pt-BR/features/telegram-bot) e ele salva o gasto na hora, com a conta e a categoria que você usou por
último. `/income` faz o mesmo com um dinheiro que entrou, e `/transfer` move dinheiro entre as suas contas. `/balance` mostra
quanto você tem, `/month` mostra o mês até agora e as cinco maiores categorias. Os avisos do aplicativo chegam na mesma conversa.

![Um robozinho azul recebe uma única moeda no balcão. Um recibo compridíssimo, um microfone antigo e uma câmera instantânea esperam educadamente atrás de uma corda.](/shots/blog-telegram-robot-coins-only.svg)

Agora a outra metade. Ele não entende texto livre, então "café com o João, 8,50" não dá em nada. Ignora foto de recibo e
mensagem de voz. Não aceita observação nem outra data: o que você manda aconteceu hoje, e o resto se ajusta no aplicativo. E
em grupo ele se recusa a falar de dinheiro, porque os seus primos não precisam saber do seu saldo.

Se você leu a lista e sentiu falta das fotos, escolha um bot que leia. Só olhe duas vezes para onde as fotos vão.

## Quando o bot é a ferramenta errada?

Quando você quer fazer qualquer coisa além de anotar uma linha. Três sinais:

- **Você faz muitos pagamentos pequenos por dia.** Se quase tudo passa pelo cartão ou pela conta, o banco já digitou a lista.
  Importe o extrato num aplicativo ou numa planilha e deixe a conversa para
  [o dinheiro vivo](/pt-BR/blog/como-anotar-gastos-em-dinheiro-saque), que banco nenhum anota por você.
- **Você quer relatórios.** Uma conversa mostra lindamente as últimas dez mensagens. Se este outubro foi pior que o
  do ano passado, ela não tem opinião.
- **Vocês dois corrigem um ao outro.** No Telegram, você edita as suas mensagens. O erro de digitação do outro fica lá até o
  outro resolver. Aí vocês precisam de uma planilha ou de um app compartilhado, em que qualquer um dos dois arruma a linha.

![Uma banheira cheia até a borda de moedas e recibos. Ao lado, uma colherzinha com uma única moeda descansa sobre uma xícara minúscula, e a grande válvula azul do ralo continua sem uso.](/shots/blog-telegram-teaspoon-bath.svg)

Digitar um extrato inteiro numa conversa, linha por linha, é esvaziar a banheira de colherzinha. Funciona, e vão
admirar a sua paciência. Mas existe um ralo.
