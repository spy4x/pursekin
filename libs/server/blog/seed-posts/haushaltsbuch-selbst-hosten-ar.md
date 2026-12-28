---
slug: haushaltsbuch-selbst-hosten-ar
language: ar
translationOf: haushaltsbuch-selbst-hosten
title: "كم تكلف استضافة برنامج ميزانية في المنزل؟"
description: "إذا كنت تملك Raspberry Pi 5 فتكلفة تشغيله في وضع الخمول نحو 0.98 يورو شهريًا بالتعرفة الألمانية في المثال. إيجار الخادم مع النطاق 9.86 يورو."
tldr:
  - "إذا كنت تملك Raspberry Pi 5 فتكلفة تشغيله في وضع الخمول نحو 0.98 يورو شهريًا بالتعرفة الألمانية في المثال. إيجار الخادم مع النطاق 9.86 يورو."
  - "جرّب Actual Budget على الكمبيوتر أولًا. قبل أن تضع كل سجلاتك على الخادم، استعد نسخة احتياطية في مكان آخر."
topic: "أسئلة"
intro: "إذا كنت تملك Raspberry Pi 5 فتكلفة تشغيله في وضع الخمول نحو 0.98 يورو شهريًا بالتعرفة الألمانية في المثال. إيجار الخادم مع النطاق 9.86 يورو. جرّب Actual Budget على الكمبيوتر أولًا. قبل أن تضع كل سجلاتك على الخادم، استعد نسخة احتياطية في مكان آخر."
coverAlt: "خادم صغير ينمو في أصيص تعلوه دفاتر حسابات وبجانبه مرشة ماء."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

لعملة واحدة أبدأ ببرنامج Actual. لتصنيف الحركات بقواعد تلقائية أجرّب Firefly III. أطوّر [Pursekin](/ar/docs/self-host) للأسر التي تحتاج إلى عدة عملات وحساب دخول لكل فرد. يحتاج إلى Ubuntu وDocker Compose ونطاق وبريد إلكتروني للدخول. تستورد كشوف البنك من ملفات.

## ما تكلفة سنة كاملة؟

| الجهاز                    | استهلاك الخمول | شهريًا | سنويًا   |
| ------------------------- | -------------- | ----- | ------- |
| Raspberry Pi 5            | 3.6 W          | €0.98 | €11.76  |
| Intel N100                | 9 W            | €2.45 | €29.40  |
| خادم افتراضي مستأجر ونطاق | —              | €9.86 | €118.32 |

الأسعار في ألمانيا يوم 28 ديسمبر 2026. اضرب القدرة بالواط في 730 ساعة واقسم على 1000 ثم اضرب في 0.373 يورو لكل كيلوواط ساعة. لا يشمل الحساب شراء الجهاز أو زيادة الاستهلاك عند العمل. الإيجار 9.50 يورو والنطاق 0.36 يورو شهريًا.

## تجربة Actual على جهاز واحد

شغّل Docker أولًا. يحفظ الأمر التالي البيانات في مجلد المستخدم ويحصر الوصول في الجهاز نفسه. استخدم مجلدًا فارغًا للتجربة.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

افتح http://127.0.0.1:5006 على الجهاز نفسه وعيّن كلمة مرور أولًا. للوصول عن بُعد اضبط HTTPS ولا تفتح منفذ الحاوية مباشرة للإنترنت.

## هل تستطيع استعادة بياناتك؟

احتفظ بنسخة مشفرة على جهاز آخر واحفظ كلمة المرور وإعدادات الخادم على حدة. اتبع [دليل النسخ الاحتياطي في Pursekin](/ar/docs/backups) واستعد البيانات في قاعدة تجريبية. طابق الأرصدة وآخر الحركات.

استعد الملفات بشكل منفصل وافتح إيصالًا. قد تعمل قاعدة البيانات بينما يشير السجل إلى ملف مفقود. كرر الاختبار بعد التحديث.

## المصادر

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
