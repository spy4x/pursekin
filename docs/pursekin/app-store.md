# Pursekin on the App Store

Everything App Store Connect asks for when the iOS app (`com.pursekin.app`, [ios.md](ios.md)) is
created and listed, ready to paste. Each answer gives its reason, so it can be checked again when
the app changes. The pictures are in [app-store/](app-store/). Signing and uploading a build are in
[docs/ios.md](../ios.md), "Publish on the App Store".

The iOS app sells nothing (App Review guideline 3.1.1, [docs/ios.md](../ios.md), "The app sells
nothing"). So no listing text or picture names a price, a plan, a subscription or a trial, and the
listing offers no in-app purchase.

## Create the app

| Field            | Answer                                                         |
| ---------------- | -------------------------------------------------------------- |
| Platform         | iOS                                                            |
| Name             | `Pursekin: Family Budget` (the English name below)             |
| Primary language | English (U.S.)                                                 |
| Bundle ID        | `com.pursekin.app`, the id in `apps/ios` ([ios.md](ios.md))    |
| SKU              | `pursekin-ios`                                                 |
| User access      | Full access                                                    |
| Primary category | Finance                                                        |
| Secondary        | None                                                           |
| Content rights   | No: the app shows only what its people enter and its own texts |
| Price            | Free, with no in-app purchases                                 |

The SKU is only Apple's internal reference and is never shown; any unique text works, and it cannot
change later. The app runs on iPhone and iPad (`TARGETED_DEVICE_FAMILY` `1,2`).

## Store listing texts

Apple's limits: the name 30 characters, the subtitle 30, the promotional text 170, the description
4000, and the keywords 100 bytes. Each block below states its count, measured in Deno: characters
with `[...text].length`, keywords in UTF-8 bytes with `new TextEncoder().encode(text).length`,
because Apple counts the keyword field in bytes, so a letter outside Latin takes two or three.
Keywords are separated by commas with no space after them, and repeat no word of the name, which
the App Store already searches.

The texts claim only what the iOS app does today: sign-in with a password or an email code (not
Google, GitHub or a passkey), no push notifications, offline after the first start, sign-up by
invitation (`SIGN_UP=invite`), and nothing for sale in the app ([docs/ios.md](../ios.md), "Known
gaps"). They follow [google-play.md](google-play.md); the description drops "free" and lists bills
where Play's lists subscriptions, so nothing on the page reads as a price or a plan. The privacy
policy is English at every language's address, so the one URL serves every listing.

### English (U.S.)

Name (23):

```text
Pursekin: Family Budget
```

Subtitle (28):

```text
Multi-currency money tracker
```

Promotional text (125):

```text
Keep every account in its own currency and see one total. Share the household's budget with your family, live on every phone.
```

Keywords (98 bytes):

```text
expense,finance,household,shared,couple,expat,spending,bank,import,offline,exchange,crypto,planner
```

Description (1976):

```text
Pursekin is a finance tracker for a person or a family whose money lives in more than one currency. Every account keeps its own currency, and you see one honest total.

• Accounts in any currency, crypto included. Every total shows in your household's main currency, converted at the rate of the day the money moved.
• Income and expenses in a few taps, each with a category and a memo. The original amount stays next to the converted one.
• Transfers between your own accounts, also between two currencies: Pursekin keeps the amount sent and the amount received.
• A monthly limit for each expense category, followed live by everyone in the household.
• The month at a glance: income, spending and what is left.
• Recurring transactions for rent, salary and bills.
• Bank statement import: your bank's CSV, OFX, QIF, CAMT.053 or MT940 file. Check every row, skip duplicates and undo the whole import in one step.
• A shared household: invite your partner or family. Each person signs in with their own login and role, and a change on one phone shows on the others at once.
• Works offline after the first start: entries you add without a network are sent once you are back online.
• The household's owner can export its finances as CSV files at any time.
• Nine languages: English, Russian, Spanish, German, Portuguese, Arabic, French, Japanese and Chinese.

Your data
Pursekin shows no ads and sells no data. Your household's accounts and transactions are for its members: nobody else looks at them unless you ask for help or the law requires it. The privacy policy at pursekin.com/privacy says what is kept and for how long, and you can delete your account in the app.

Open source
Pursekin is open source under AGPL-3.0. This app connects to Pursekin's cloud at app.pursekin.com; you can also run Pursekin on your own server and use it in a browser.

Sign-up is by invitation for now. In the app you sign in with your email and password, or with a code sent to your email.
```

### Russian

Name (25):

```text
Pursekin: семейный бюджет
```

Subtitle (30):

```text
Учёт расходов в разных валютах
```

Promotional text (104):

```text
Каждый счёт в своей валюте, а итог один. Общий бюджет с семьёй: изменения сразу видны на всех телефонах.
```

Keywords (95 bytes):

```text
финансы,деньги,семья,траты,курс,доходы,лимит,экспат
```

Description (1994):

```text
Pursekin — учёт личных финансов для человека или семьи, у которых деньги лежат в разных валютах. Каждый счёт ведётся в своей валюте, а итог вы видите один.

• Счета в любой валюте, включая криптовалюту. Все итоги — в основной валюте семьи, по курсу на день, когда прошла операция.
• Доходы и расходы в пару касаний, с категорией и комментарием. Исходная сумма хранится рядом с пересчитанной.
• Переводы между своими счетами, в том числе в разных валютах: Pursekin сохранит и отправленную, и зачисленную сумму.
• Месячный лимит на каждую категорию расходов, который вся семья видит в реальном времени.
• Месяц одним взглядом: доходы, расходы и сколько осталось.
• Регулярные операции для аренды, зарплаты и коммунальных платежей.
• Импорт банковской выписки: CSV, OFX, QIF, CAMT.053 или MT940 из вашего банка. Проверьте каждую строку, пропустите дубли и отмените импорт целиком за один шаг.
• Общий бюджет: пригласите партнёра или семью. У каждого свой логин и своя роль, а изменение на одном телефоне сразу появляется на других.
• Работает без сети после первого запуска: записи, добавленные офлайн, отправятся, когда связь вернётся.
• Владелец семьи может в любой момент выгрузить её финансы в CSV.
• Девять языков: русский, английский, испанский, немецкий, португальский, арабский, французский, японский и китайский.

Ваши данные
В Pursekin нет рекламы, и мы не продаём данные. Счета и операции семьи видят её участники; больше никто их не смотрит, если вы сами не попросите о помощи или этого не потребует закон. Политика конфиденциальности на pursekin.com/privacy (на английском) объясняет, что хранится и как долго, а удалить аккаунт можно прямо в приложении.

Открытый код
Исходный код Pursekin открыт под лицензией AGPL-3.0. Это приложение работает с облаком Pursekin на app.pursekin.com; Pursekin можно также запустить на своём сервере и пользоваться им в браузере.

Регистрация пока только по приглашению. В приложении вы входите по email и паролю или по коду, который придёт на почту.
```

### Spanish (Spain)

Name (30):

```text
Pursekin: presupuesto familiar
```

Subtitle (24):

```text
Gastos en varias monedas
```

Promotional text (134):

```text
Cada cuenta en su moneda y un solo total. Comparte el presupuesto con tu familia: un cambio en un móvil se ve al momento en los demás.
```

Keywords (93 bytes):

```text
finanzas,ahorro,hogar,pareja,divisas,cuentas,dinero,expatriado,cartera,control,banco,ingresos
```

Description (2057):

```text
Pursekin es una app de finanzas personales para una persona o una familia cuyo dinero está en más de una moneda. Cada cuenta lleva su propia moneda y tú ves un único total.

• Cuentas en cualquier moneda, cripto incluida. Cada total aparece en la moneda principal de tu hogar, al tipo de cambio del día en que se movió el dinero.
• Ingresos y gastos en pocos toques, con categoría y concepto. El importe original se guarda junto al convertido.
• Transferencias entre tus propias cuentas, también entre dos monedas: Pursekin guarda el importe enviado y el importe recibido.
• Un límite mensual por categoría de gasto, que todo el hogar sigue en directo.
• El mes de un vistazo: ingresos, gastos y lo que queda.
• Movimientos recurrentes para el alquiler, la nómina y los recibos.
• Importa el extracto de tu banco en CSV, OFX, QIF, CAMT.053 o MT940. Revisa cada fila, sáltate los duplicados y deshaz la importación en un solo paso.
• Un hogar compartido: invita a tu pareja o a tu familia. Cada persona entra con su propio acceso y su rol, y un cambio en un móvil aparece al momento en los demás.
• Funciona sin conexión tras el primer inicio: lo que anotes sin red se envía cuando vuelvas a tener conexión.
• Quien es propietario del hogar puede exportar sus finanzas en CSV cuando quiera.
• Nueve idiomas: español, inglés, ruso, alemán, portugués, árabe, francés, japonés y chino.

Tus datos
Pursekin no muestra anuncios ni vende datos. Las cuentas y movimientos de tu hogar son para sus miembros: nadie más los mira, salvo que pidas ayuda o lo exija la ley. La política de privacidad (en inglés) en pursekin.com/privacy explica qué se guarda y durante cuánto tiempo, y puedes eliminar tu cuenta desde la app.

Código abierto
Pursekin es de código abierto, con licencia AGPL-3.0. Esta app se conecta a la nube de Pursekin en app.pursekin.com; también puedes instalar Pursekin en tu propio servidor y usarlo en el navegador.

Por ahora el registro es solo por invitación. En la app entras con tu correo y contraseña, o con un código que te llega por correo.
```

### German

Name (23):

```text
Pursekin: Haushaltsbuch
```

Subtitle (30):

```text
Finanzen in mehreren Währungen
```

Promotional text (135):

```text
Jedes Konto in seiner Währung, eine Summe für alles. Teile das Budget mit deiner Familie: Änderungen erscheinen sofort auf jedem Handy.
```

Keywords (95 bytes):

```text
budget,ausgaben,familie,paar,geld,konten,devisen,expat,einnahmen,sparen,finanzplaner,kassenbuch
```

Description (2287):

```text
Pursekin ist ein Haushaltsbuch für eine Person oder eine Familie, deren Geld in mehr als einer Währung liegt. Jedes Konto bleibt in seiner eigenen Währung, und du siehst eine ehrliche Summe.

• Konten in jeder Währung, auch Krypto. Jede Summe erscheint in der Hauptwährung deines Haushalts, umgerechnet zum Kurs des Tages, an dem das Geld floss.
• Einnahmen und Ausgaben mit wenigen Fingertipps, mit Kategorie und Vermerk. Der ursprüngliche Betrag bleibt neben dem umgerechneten erhalten.
• Umbuchungen zwischen deinen eigenen Konten, auch zwischen zwei Währungen: Pursekin speichert den gesendeten und den erhaltenen Betrag.
• Ein monatliches Limit pro Ausgabenkategorie, das der ganze Haushalt live verfolgt.
• Der Monat auf einen Blick: Einnahmen, Ausgaben und was übrig ist.
• Wiederkehrende Buchungen für Miete, Gehalt und Nebenkosten.
• Kontoauszug importieren: die CSV-, OFX-, QIF-, CAMT.053- oder MT940-Datei deiner Bank. Prüfe jede Zeile, überspringe Doppelte und mach den ganzen Import in einem Schritt rückgängig.
• Ein gemeinsamer Haushalt: Lade deinen Partner oder deine Familie ein. Jeder meldet sich mit eigenem Login und eigener Rolle an, und eine Änderung auf einem Handy erscheint sofort auf den anderen.
• Funktioniert nach dem ersten Start offline: Was du ohne Netz einträgst, wird gesendet, sobald du wieder online bist.
• Der Eigentümer des Haushalts kann dessen Finanzen jederzeit als CSV exportieren.
• Neun Sprachen: Deutsch, Englisch, Russisch, Spanisch, Portugiesisch, Arabisch, Französisch, Japanisch und Chinesisch.

Deine Daten
Pursekin zeigt keine Werbung und verkauft keine Daten. Die Konten und Buchungen deines Haushalts sind für seine Mitglieder: Niemand sonst sieht sie an, außer du bittest um Hilfe oder das Gesetz verlangt es. Die Datenschutzerklärung (auf Englisch) unter pursekin.com/privacy sagt, was gespeichert wird und wie lange, und dein Benutzerkonto kannst du in der App löschen.

Open Source
Pursekin ist Open Source unter AGPL-3.0. Diese App verbindet sich mit Pursekins Cloud unter app.pursekin.com; du kannst Pursekin auch auf deinem eigenen Server betreiben und im Browser nutzen.

Die Registrierung läuft vorerst nur auf Einladung. In der App meldest du dich mit E-Mail und Passwort an oder mit einem Code, den du per E-Mail bekommst.
```

### Portuguese (Brazil)

Name (29):

```text
Pursekin: finanças da família
```

Subtitle (23):

```text
Gastos em várias moedas
```

Promotional text (124):

```text
Cada conta na sua moeda e um só total. Divida o orçamento com a família: uma mudança num celular aparece na hora nos outros.
```

Keywords (96 bytes):

```text
orçamento,controle,despesas,casal,dinheiro,contas,câmbio,expatriado,carteira,planilha,receitas
```

Description (2078):

```text
O Pursekin é um app de controle financeiro para uma pessoa ou uma família com dinheiro em mais de uma moeda. Cada conta fica na própria moeda, e você vê um único total.

• Contas em qualquer moeda, cripto incluída. Todos os totais aparecem na moeda principal da família, convertidos pela cotação do dia em que o dinheiro se moveu.
• Receitas e despesas em poucos toques, com categoria e descrição. O valor original fica guardado ao lado do convertido.
• Transferências entre suas próprias contas, também entre duas moedas: o Pursekin guarda o valor enviado e o valor recebido.
• Um limite mensal para cada categoria de despesa, que toda a família acompanha em tempo real.
• O mês num relance: receitas, despesas e o que resta.
• Lançamentos recorrentes para aluguel, salário e contas fixas.
• Importe o extrato do seu banco em CSV, OFX, QIF, CAMT.053 ou MT940. Confira cada linha, pule duplicados e desfaça a importação inteira de uma vez.
• Uma família compartilhada: convide seu parceiro ou sua família. Cada pessoa entra com seu próprio login e papel, e uma mudança em um celular aparece na hora nos outros.
• Funciona offline depois da primeira abertura: o que você registrar sem rede é enviado quando a conexão voltar.
• O dono da família pode exportar as finanças em CSV a qualquer momento.
• Nove idiomas: português, inglês, russo, espanhol, alemão, árabe, francês, japonês e chinês.

Seus dados
O Pursekin não mostra anúncios e não vende dados. As contas e os lançamentos da sua família são para os membros dela: ninguém mais os vê, a não ser que você peça ajuda ou a lei exija. A política de privacidade (em inglês) em pursekin.com/privacy explica o que é guardado e por quanto tempo, e você pode excluir sua conta no próprio app.

Código aberto
O Pursekin é de código aberto, sob a licença AGPL-3.0. Este app se conecta à nuvem do Pursekin em app.pursekin.com; você também pode rodar o Pursekin no seu próprio servidor e usá-lo no navegador.

Por enquanto, o cadastro é só por convite. No app, você entra com e-mail e senha, ou com um código enviado para o seu e-mail.
```

### Arabic

Name (24):

```text
Pursekin: ميزانية الأسرة
```

Subtitle (26):

```text
إدارة المصروفات بعدة عملات
```

Promotional text (107):

```text
كل حساب بعملته ومجموع واحد للكل. شارك الميزانية مع عائلتك: أي تغيير على هاتف يظهر فورًا على الهواتف الأخرى.
```

Keywords (94 bytes):

```text
مصاريف,مالية,محفظة,دخل,حسابات,صرف,عائلة,ادخار,زوجين
```

Description (1708):

```text
Pursekin تطبيق لإدارة الأموال الشخصية لفرد أو أسرة تتوزع أموالها على أكثر من عملة. يحتفظ كل حساب بعملته، وترى أنت مجموعًا واحدًا.

• حسابات بأي عملة، بما فيها العملات المشفّرة. يظهر كل مجموع بالعملة الأساسية لأسرتك، محوّلًا بسعر صرف اليوم الذي تحرّك فيه المال.
• سجّل الدخل والمصروفات بلمسات قليلة، مع الفئة والبيان. يبقى المبلغ الأصلي محفوظًا بجانب المبلغ المحوَّل.
• تحويلات بين حساباتك، حتى بين عملتين مختلفتين: يحتفظ Pursekin بالمبلغ المرسل والمبلغ المستلم معًا.
• حد شهري لكل فئة من المصروفات، تتابعه الأسرة كلها لحظة بلحظة.
• الشهر في نظرة واحدة: الدخل والمصروفات والمتبقي.
• معاملات متكررة للإيجار والراتب والفواتير.
• استورد كشف حسابك البنكي بصيغة CSV أو OFX أو QIF أو CAMT.053 أو MT940. راجع كل سطر، وتخطَّ المكرر، وتراجع عن الاستيراد كله بخطوة واحدة.
• أسرة مشتركة: ادعُ شريكك أو عائلتك. يدخل كل شخص بحساب مستخدم ودور خاصين به، ويظهر أي تغيير على هاتف فورًا على الهواتف الأخرى.
• يعمل دون اتصال بعد التشغيل الأول: ما تسجّله دون شبكة يُرسَل عند عودة الاتصال.
• يستطيع مالك الأسرة تصدير بياناتها المالية بصيغة CSV في أي وقت.
• تسع لغات: العربية والإنجليزية والروسية والإسبانية والألمانية والبرتغالية والفرنسية واليابانية والصينية.

بياناتك
لا يعرض Pursekin إعلانات ولا يبيع البيانات. حسابات الأسرة ومعاملاتها لأعضائها: لا يطّلع عليها أحد غيرهم إلا إذا طلبت المساعدة أو اقتضى القانون ذلك. توضح سياسة الخصوصية (بالإنجليزية) على pursekin.com/privacy ما يُحفظ ومدة حفظه، ويمكنك حذف حساب المستخدم الخاص بك من داخل التطبيق.

مفتوح المصدر
Pursekin مفتوح المصدر بترخيص AGPL-3.0. يتصل هذا التطبيق بسحابة Pursekin على app.pursekin.com، ويمكنك أيضًا تشغيل Pursekin على خادمك الخاص واستخدامه في المتصفح.

التسجيل حاليًا بالدعوة فقط. تسجّل الدخول في التطبيق ببريدك الإلكتروني وكلمة المرور، أو برمز يصلك على بريدك.
```

### French

Name (26):

```text
Pursekin : budget familial
```

Subtitle (29):

```text
Dépenses en plusieurs devises
```

Promotional text (152):

```text
Chaque compte dans sa devise, un seul total. Partagez le budget avec votre famille : une modification sur un téléphone apparaît aussitôt sur les autres.
```

Keywords (99 bytes):

```text
finances,foyer,couple,argent,comptes,dépense,expatrié,portefeuille,revenus,épargne,banque,change
```

Description (2247):

```text
Pursekin est une app de finances personnelles pour une personne ou une famille dont l’argent est dans plusieurs devises. Chaque compte garde sa devise, et vous voyez un seul total.

• Des comptes dans n’importe quelle devise, crypto comprise. Chaque total s’affiche dans la devise principale du foyer, au taux du jour où l’argent a bougé.
• Revenus et dépenses en quelques gestes, avec une catégorie et un libellé. Le montant d’origine est gardé à côté du montant converti.
• Des virements entre vos propres comptes, même entre deux devises : Pursekin garde le montant envoyé et le montant reçu.
• Un plafond mensuel par catégorie de dépense, suivi en direct par tout le foyer.
• Le mois d’un coup d’œil : revenus, dépenses et ce qui reste.
• Des opérations récurrentes pour le loyer, le salaire et les factures.
• Importez le relevé de votre banque en CSV, OFX, QIF, CAMT.053 ou MT940. Vérifiez chaque ligne, écartez les doublons et annulez l’import en une fois.
• Un foyer partagé : invitez votre conjoint ou votre famille. Chacun se connecte avec son propre identifiant et son rôle, et une modification sur un téléphone apparaît aussitôt sur les autres.
• Fonctionne hors ligne après le premier lancement : ce que vous saisissez sans réseau est envoyé dès le retour de la connexion.
• Le propriétaire du foyer peut exporter ses finances en CSV à tout moment.
• Neuf langues : français, anglais, russe, espagnol, allemand, portugais, arabe, japonais et chinois.

Vos données
Pursekin n’affiche aucune publicité et ne vend aucune donnée. Les comptes et les opérations du foyer sont pour ses membres : personne d’autre ne les consulte, sauf si vous demandez de l’aide ou si la loi l’exige. La politique de confidentialité (en anglais) sur pursekin.com/privacy dit ce qui est gardé et combien de temps, et vous pouvez supprimer votre compte dans l’app.

Open source
Pursekin est open source, sous licence AGPL-3.0. Cette app se connecte au cloud de Pursekin sur app.pursekin.com ; vous pouvez aussi installer Pursekin sur votre propre serveur et l’utiliser dans un navigateur.

Pour l’instant, l’inscription se fait uniquement sur invitation. Dans l’app, vous vous connectez avec votre e-mail et votre mot de passe, ou avec un code reçu par e-mail.
```

### Japanese

Name (17):

```text
Pursekin：複数通貨の家計簿
```

Subtitle (15):

```text
家族とリアルタイムで共有できる
```

Promotional text (57):

```text
口座はそれぞれの通貨のまま、合計は一つに。世帯の家計を家族と共有し、一台での変更がすぐ全員のスマホに反映されます。
```

Keywords (96 bytes):

```text
支出,収入,外貨,為替,夫婦,予算,口座,節約,海外在住,資産,お金,家族,共有
```

Description (1005):

```text
Pursekin は、お金が複数の通貨にまたがる個人や家族のための家計簿アプリです。口座はそれぞれの通貨のまま、合計は一つにまとめて表示します。

・どの通貨の口座も、暗号資産も登録できます。すべての合計を世帯の基準通貨で表示し、お金の動いた日の為替レートで換算します。
・収入と支出は数タップで記録。カテゴリと摘要も付けられます。元の金額は換算後の金額と並べて残ります。
・自分の口座の間の振替も、通貨が違っても記録できます。Pursekin は送金額と受取額の両方を残します。
・支出カテゴリごとに月の上限を設定し、世帯の全員でリアルタイムに確認できます。
・今月の収入、支出、残りがひと目でわかります。
・家賃、給料、光熱費は定期取引として登録できます。
・銀行の CSV、OFX、QIF、CAMT.053、MT940 ファイルを取り込めます。1 行ずつ確認し、重複はスキップ、インポート全体も 1 回で取り消せます。
・世帯を共有：パートナーや家族を招待できます。一人ひとりが自分のアカウントと役割でサインインし、一台のスマホでの変更がすぐに他の端末にも表示されます。
・初回の起動後はオフラインでも使えます。通信のないときに記録した内容は、つながったときに送信されます。
・世帯のオーナーはいつでも家計のデータを CSV で書き出せます。
・9 か国語に対応：日本語、英語、ロシア語、スペイン語、ドイツ語、ポルトガル語、アラビア語、フランス語、中国語。

データについて
Pursekin には広告がなく、データを販売することもありません。世帯の口座と取引はメンバーのためのものです。サポートを依頼された場合や法律で求められた場合を除き、他の人が見ることはありません。何をどれだけの期間保存するかは pursekin.com/privacy のプライバシーポリシー（英語）に記載しています。アカウントはアプリ内で削除できます。

オープンソース
Pursekin はオープンソースソフトウェアです（AGPL-3.0）。このアプリは app.pursekin.com の Pursekin クラウドに接続します。自分のサーバーで Pursekin を動かし、ブラウザで使うこともできます。

現在、新規登録は招待制です。アプリではメールアドレスとパスワード、またはメールに届くコードでサインインします。
```

### Chinese (Simplified)

Name (16):

```text
Pursekin：多币种家庭记账
```

Subtitle (11):

```text
全家共享，改动实时同步
```

Promotional text (46):

```text
每个账户保留自己的币种，总额只有一个。与家人共享账本，一部手机上的改动立即出现在其他手机上。
```

Keywords (97 bytes):

```text
理财,预算,汇率,外币,支出,收入,账本,夫妻,资产,钱包,海外,存钱,家人,共享
```

Description (753):

```text
Pursekin 是一款记账应用，适合资金分布在多种货币中的个人或家庭。每个账户保留自己的币种，你看到的是一个统一的总额。

• 支持任意币种的账户，包括加密货币。所有合计都按资金变动当天的汇率换算成家庭的本位币。
• 轻点几下即可记录收入和支出，并附上分类和备注。原始金额与换算后的金额一起保存。
• 记录你自己账户之间的转账，跨币种也可以：Pursekin 会同时保存转出金额和到账金额。
• 为每个支出分类设置每月限额，全家实时查看。
• 一眼看清本月：收入、支出和剩余。
• 用定期交易记录房租、工资和水电费。
• 导入银行导出的 CSV、OFX、QIF、CAMT.053 或 MT940 文件。逐行核对，跳过重复，整次导入一步撤销。
• 家庭共享：邀请伴侣或家人加入。每个人用自己的账号和角色登录，一部手机上的改动会立即出现在其他手机上。
• 首次启动后可离线使用：断网时记下的内容会在恢复连接后发送。
• 家庭的所有者可以随时把账目导出为 CSV。
• 支持九种语言：简体中文、英语、俄语、西班牙语、德语、葡萄牙语、阿拉伯语、法语和日语。

你的数据
Pursekin 没有广告，也不出售数据。家庭的账户和交易只供家庭成员查看：除非你请求帮助或法律要求，其他人不会查看。pursekin.com/privacy 上的隐私政策（英文）说明了保存哪些数据、保存多久。你可以在应用内删除自己的账号。

开源
Pursekin 是开源软件，采用 AGPL-3.0 许可证。此应用连接 app.pursekin.com 上的 Pursekin 云服务；你也可以在自己的服务器上运行 Pursekin，并在浏览器中使用。

目前仅限受邀注册。在应用中，你可以用邮箱和密码登录，或使用发送到邮箱的验证码登录。
```

## URLs and copyright

| Field              | Answer                         | Why                                                                                                                                 |
| ------------------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Support URL        | `https://pursekin.com/privacy` | The website has no support page yet; the privacy policy names who runs Pursekin and an email address to write to.                   |
| Marketing URL      | `https://pursekin.com`         | The website's home page.                                                                                                            |
| Privacy Policy URL | `https://pursekin.com/privacy` | English at every language's address, so one URL serves every listing.                                                               |
| Copyright          | `2026 NeatSoft PTE LTD`        | The company that runs Pursekin's cloud, as the privacy policy says. Apple adds the © itself. Use the developer account's legal name. |

The support and privacy URLs are the same for every language; App Store Connect asks for them in
each, so paste them into all nine.

## App Privacy

What the iOS app's user, through the app, sends to Pursekin's cloud. The app is the SPA in a
webview, so it sends what the SPA sends. The answers follow the Google Play data safety answers in
[google-play.md](google-play.md), "Data safety", in Apple's data types.

**Tracking: No.** Pursekin links no data with other companies' data for advertising and shares none
with data brokers. The app shows no ads, reads no advertising identifier and counts nothing: the
website's own visit counter (Umami) does not run in the app (privacy policy, `#processors`,
`#website`). So the app needs no App Tracking Transparency prompt.

Every collected type below is linked to the person, because it is kept with their account, and none
is used for tracking.

| Data type                                    | Collected | Purposes                                           | Why, and where                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | --------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact Info: Name                           | Yes       | App Functionality                                  | A person's name, if they add it; household members see it (`#stores`, "Your account").                                                                                                                                                                                           |
| Contact Info: Email Address                  | Yes       | App Functionality, Developer's Advertising or Marketing | Sign-in, sign-in codes, invitations and reminders by email (`#processors`). The newsletter pages exist in the SPA too (`apps/spa/src/app.tsx`), and a person who subscribes there gets the newsletter at that address, so the marketing purpose is declared.            |
| Contact Info: Phone Number, Physical Address, Other User Contact Info | No |                                       | Never asked for.                                                                                                                                                                                                                                                                 |
| Health & Fitness                             | No        |                                                    | None.                                                                                                                                                                                                                                                                            |
| Financial Info: Payment Info                 | No        |                                                    | The app takes no payment. On the website Stripe takes the card on its own page (`#stores`, "Payments").                                                                                                                                                                          |
| Financial Info: Credit Info                  | No        |                                                    | Never asked for.                                                                                                                                                                                                                                                                 |
| Financial Info: Other Financial Info         | Yes       | App Functionality                                  | Accounts, balances, transactions, transfers, budgets, recurring transactions and savings goals that people enter, and the bank statements they upload to import, deleted once the import is saved or within two days (`#stores`, "Your finances", "Imports"). Exchange-rate sources receive only currency codes and dates. |
| Location: Precise, Coarse                    | No        |                                                    | The app reads no location. IP addresses are kept in sign-in records for security (see Product Interaction), not used to locate anyone.                                                                                                                                         |
| Sensitive Info                               | No        |                                                    | Never asked for.                                                                                                                                                                                                                                                                 |
| Contacts                                     | No        |                                                    | The app reads no address book.                                                                                                                                                                                                                                                   |
| User Content: Photos or Videos               | Yes       | App Functionality                                  | A profile picture, and pictures a household uploads (`#stores`, `#who-sees`). No video is accepted.                                                                                                                                                                              |
| User Content: Other User Content             | Yes       | App Functionality                                  | Memos, the names of accounts, categories and households, and files a household uploads.                                                                                                                                                                                         |
| User Content: Emails or Text Messages, Audio Data, Gameplay Content, Customer Support | No |                       | There is no messaging between people and no sound. A support request is an email, sent outside the app.                                                                                                                                                                          |
| Browsing History                             | No        |                                                    | The app opens only app.pursekin.com; any other address opens in Safari.                                                                                                                                                                                                          |
| Search History                               | No        |                                                    | Search runs on the phone, in the app's local copy; what is typed is never sent (`#cookies`).                                                                                                                                                                                    |
| Identifiers: User ID                         | Yes       | App Functionality                                  | The account's number (the `user_id` cookie, `#cookies`), and the Telegram account's id if the person links the bot (`#stores`, "Connections").                                                                                                                                  |
| Identifiers: Device ID                       | No        |                                                    | No advertising id or hardware id is read. The device list keeps a name made from the user agent and a shortened IP address (`#stores`), which identify no device.                                                                                                              |
| Purchases: Purchase History                  | No        |                                                    | The app sells nothing and sends no purchase. A household that subscribes does so on the website, so its plan is not collected through the app.                                                                                                                                   |
| Usage Data: Product Interaction              | Yes       | App Functionality                                  | Each sign-in with time, IP address and user agent, the devices signed in, and the household's activity log of who changed what (`#stores`). Apple counts security and fraud prevention as App Functionality.                                                                    |
| Usage Data: Advertising Data, Other Usage Data | No      |                                                    | No ads, and the app counts no visits.                                                                                                                                                                                                                                            |
| Diagnostics: Crash Data, Performance Data    | No        |                                                    | Production sends no browser error reports: `https://app.pursekin.com/config.json` carries no error-report address. Change this answer if `SPA_ERROR_REPORT_DSN` is set.                                                                                                          |
| Diagnostics: Other Diagnostic Data           | Yes       | App Functionality                                  | The server keeps request logs and metrics, with IP addresses, to run and fix the service (`#website`). Declared as linked, because a log line can be matched to a signed-in request.                                                                                           |
| Surroundings, Body, Other Data Types         | No        |                                                    | None.                                                                                                                                                                                                                                                                            |

Statement reading with AI (DeepSeek, or the household's own provider) is off unless a household
turns it on, and it receives a masked sample with every letter and digit replaced (`#ai`): it names
no person and holds none of the household's data, so it adds no data type.

## Age rating

Answer the questionnaire like this; the result is 4+.

| Question                                                                                     | Answer | Why                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Every content question (violence, sexual content, profanity, horror, alcohol and drugs, mature themes, medical) | None | The app shows only its own screens and the household's entries.                                                       |
| Simulated gambling, gambling, contests                                                       | None, No | None.                                                                                                                               |
| Loot boxes                                                                                   | No     | Nothing is sold.                                                                                                                     |
| Unrestricted web access                                                                      | No     | The app opens only `app.pursekin.com`; Capacitor opens any other host in Safari, and the App-Bound Domains are `app.pursekin.com` and `localhost` ([ios.md](ios.md)). |
| User-generated content                                                                       | Yes    | Members of one household see each other's entries and memos. Only people invited into that household see them; there is no public profile, feed or chat. |
| Messaging and chat                                                                           | No     | People cannot send messages to each other.                                                                                           |
| Advertising                                                                                  | No     | The app shows no ads.                                                                                                                |
| Parental controls, age assurance                                                             | No     | The app is for adults managing a household's money.                                                                                  |
| Health or wellness topics                                                                    | No     | None.                                                                                                                                |
| Made for Kids                                                                                | No     | The app is not made for children.                                                                                                    |

## App Review information

**Sign-in required: yes.** Everything needs an account, and sign-up is by invitation. Before
submitting, the owner creates an account for Apple's reviewers on app.pursekin.com that signs in with
an email and a password, and adds it to a household with sample accounts and transactions. Its email
and password go into App Store Connect, the version's "App Review Information", "Sign-In
Information". The reviewer's credentials go only into App Store Connect, never into this repository.

The contact fields (first name, last name, phone, email) are the owner's to fill in.

Notes (English):

```text
Sign in with the email and password above. The account belongs to a household with sample accounts and transactions. No other step is needed.

Delete account: on iPhone, tap "Account" in the bottom bar; on iPad, tap the avatar at the bottom of the side rail. In the menu that opens, tap your name to open the Profile. Then open "Delete account" and tap "Delete". The app asks for the password; tap "Delete my account", and the account is deleted for good after a 7-day grace period.

The app sells nothing: it shows no price or plan and has no in-app purchase or link to one. Households that pay for Pursekin do so on the website, and the app only signs in to an existing account.

The app opens app.pursekin.com in a web view, so it is the same service people use in a browser, with offline use after the first start. Sign-in works with a password or with a code sent by email.
```

The delete path is the SPA's: Profile, "Delete account" (`/profile/danger-zone`,
`libs/ui/account-delete.tsx`), with its 7-day grace (`ACCOUNT_DELETION_GRACE_DAYS` in
`libs/domain/identity/+lib.ts`). It refuses while the person owns a household that other people
use, or one whose subscription is not cancelled (`libs/server/auth/account-deletion.ts`). So the
reviewer's household has no other members and no subscription. A household with no plan can add
nothing ([docs/billing-plans.md](../billing-plans.md)), so an operator gives it a paid plan as a
gift instead (`POST /admin/billing/:groupId/gift`, [docs/billing-operator.md](../billing-operator.md)):
a gift has no subscription, so it never stops the reviewer from deleting the account.

## Export compliance

App Store Connect asks for each build whether the app uses encryption. Answer: yes, but only the
encryption built into iOS (HTTPS to app.pursekin.com), which is exempt, so no documentation is
needed. `apps/ios/ios/App/App/Info.plist` does not set `ITSAppUsesNonExemptEncryption`, so the
question comes back with every build until it does; setting it to `NO` in a later change answers it
once in the app.

## Screenshots

The App Store takes up to ten screenshots per device size; App Store Connect requires the 6.3-inch
iPhone size, and the 13-inch iPad size because the app also runs on iPad. Upload the six of each
size in this order, the same for every language: the pictures show the app in English, in the light
theme, with the sample household. All are PNGs without an alpha channel.

| App Store Connect size     | Files                                                             | Pixels    |
| -------------------------- | ----------------------------------------------------------------- | --------- |
| iPhone 6.9-inch display    | `app-store/iphone-large-1-overview.png` to `iphone-large-6-members.png`   | 1320×2868 |
| iPhone 6.3-inch display    | `app-store/iphone-medium-1-overview.png` to `iphone-medium-6-members.png` | 1206×2622 |
| iPad 13-inch display       | `app-store/ipad-1-overview.png` to `ipad-6-members.png`           | 2064×2752 |

The six screens: overview, accounts, transactions, budgets, the transfer editor and the household's
members. They run with the iOS app's user agent, so they show what the app shows: no Billing tab
and no price.

### Make them again

The screenshots come from the screenshot script, against the development stack
([apps/mpa/screenshots/README.md](../../apps/mpa/screenshots/README.md)). Start it with
`deno task proxy:start` and `deno task dev` from the repository root, with `admin` in
`COMPOSE_PROFILES`, then run this from `apps/mpa`:

```bash
deno task screenshots --app-store
```

It writes `<device>-<n>-<screen>.png` here, with dates as dd/mm/yyyy. Check the sizes with
`identify -format '%f %wx%h\n' docs/pursekin/app-store/*.png` from the repository root, and look at
every picture before you commit it.

## Before the first submission

1. Follow [docs/ios.md](../ios.md), "Publish on the App Store": the Apple Developer Program, signing
   in Xcode, the archive and the upload. Test the build in TestFlight first.
2. Create the app with the answers in "Create the app" above.
3. Create the reviewer account, its household with sample data and the household's gift, and fill
   in "App Review Information" (above).
4. Paste the texts of all nine languages, the URLs, the App Privacy answers and the age rating, and
   upload the screenshots.
5. Answer the export compliance question for the build (above).
6. Read "Known gaps" in [docs/ios.md](../ios.md): App Review guideline 4.2 may refuse an app that
   only shows a website.
