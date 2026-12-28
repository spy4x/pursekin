---
slug: best-self-hosted-budget-apps-ar
language: ar
translationOf: best-self-hosted-budget-apps
title: "خمسة تطبيقات لإدارة ميزانية الأسرة على خادمك"
description: "لشخص واحد يستخدم عملة واحدة أبدأ بتطبيق Actual Budget. يعمل على الحاسوب من دون خادم."
tldr:
  - "لشخص واحد يستخدم عملة واحدة أبدأ بتطبيق Actual Budget. يعمل على الحاسوب من دون خادم."
  - "للحسابات المشتركة بعملات مختلفة، قارن بين Sure وPursekin. لكل شخص بيانات دخول خاصة به."
topic: "أسئلة"
intro: "لشخص واحد يستخدم عملة واحدة أبدأ بتطبيق Actual Budget. يعمل على الحاسوب من دون خادم. للحسابات المشتركة بعملات مختلفة، قارن بين Sure وPursekin. لكل شخص بيانات دخول خاصة به."
coverAlt: "محفظة تحمل مطرقة الحكم في مسابقة للحصّالات، ومكانها بين المتسابقين فارغ."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

قبل استئجار خادم، جرّب تسجيل مصاريف أسبوع على حاسوبك في Actual Budget. قد يكفيك ذلك. أنا مطوّر Pursekin وأتقاضى رسومًا مقابل استضافته. قارنت التطبيقات الأربعة الأخرى من خلال وثائقها وشيفرتها في 27 ديسمبر 2026 من دون تثبيتها.

## ما الذي يهم في الاستخدام اليومي؟

| التطبيق                                                    | أفضل استخدام                  | ما ينبغي الانتباه إليه                        |
| ---------------------------------------------------------- | ----------------------------- | --------------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | توزيع المال على أظرف          | عملة واحدة ويلزم OpenID لفصل الحسابات الشخصية |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | القواعد وسجلّ العمليات المفصل  | لكل مستخدم دفتر منفصل                         |
| [Sure](https://github.com/we-promise/sure)                 | ربط المصارف وتتبع الاستثمارات | تحقق من دعم مصرفك                             |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | تسجيل سريع على Raspberry Pi   | لا يضع ميزانيات                               |
| [Pursekin](https://github.com/spy4x/pursekin)              | حسابات مشتركة بعملات متعددة   | استيراد كشف الحساب من ملف                     |

## اختبار بكشف حساب واحد

اختر أسبوعًا فيه راتب ومشتريات وتحويل بين حسابين تملكهما. طابق الرصيدين وتأكد من أن التحويل لم يُحتسب مصروفًا. اطلب من شريكك تسجيل عملية من هاتفه بحسابه الخاص. إذا اضطررت إلى إملاء كلمة مرورك عليه فقد اكتشفت المشكلة.

وقت المقارنة بدأت أسعار الاستضافة الشهرية على PikaPods من دولارين لتطبيق Actual و2.65 دولار لتطبيق Firefly III و2.95 دولار لتطبيق Sure. تكلف خدمتي السحابية 4 دولارات للأسرة شهريًا. في المنزل تتحمل تكلفة الكهرباء ووقت الصيانة.

يتطلب Pursekin خادم Ubuntu ونطاقًا وخدمة بريد لإرسال رموز الدخول. اقرأ [دليل التثبيت](/ar/docs/self-host) قبل الاستئجار وجرّب استعادة نسخة احتياطية قبل نقل سجل عام كامل.

## المصادر

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
