import type { Catalog } from "@spy4x/platform/universal/i18n"

export default {
  "Mail.sentBy": "— رسالة من",
  "Mail.signIn": "تسجيل الدخول",
  "Mail.openProfile": "افتح ملفك الشخصي",
  "Mail.openGroup": "افتح المجموعة",
  "Mail.dontShare": "لا تشارك هذا الرمز مع أحد. لن يطلبه منك {host} أبدًا.",
  "PasswordResetMail.subject": "رمزك لإعادة تعيين كلمة المرور",
  "PasswordResetMail.asked":
    "وصلنا طلب لإعادة تعيين كلمة مرور حساب المستخدم الخاص بك على {host}. أدخل هذا الرمز في علامة التبويب التي طلبته منها:",
  "PasswordResetMail.valid": {
    "zero": "الرمز صالح لمرة واحدة، واستخدامه يسجّل خروجك من جميع أجهزتك.",
    "one": "الرمز صالح لمرة واحدة ولمدة دقيقة واحدة، واستخدامه يسجّل خروجك من جميع أجهزتك.",
    "two": "الرمز صالح لمرة واحدة ولمدة دقيقتين، واستخدامه يسجّل خروجك من جميع أجهزتك.",
    "few": "الرمز صالح لمرة واحدة ولمدة {count} دقائق، واستخدامه يسجّل خروجك من جميع أجهزتك.",
    "many": "الرمز صالح لمرة واحدة ولمدة {count} دقيقة، واستخدامه يسجّل خروجك من جميع أجهزتك.",
    "other": "الرمز صالح لمرة واحدة ولمدة {count} دقيقة، واستخدامه يسجّل خروجك من جميع أجهزتك.",
  },
  "PasswordResetMail.ignore": "إذا لم تطلب ذلك، فتجاهل هذه الرسالة، ولن تتغير كلمة مرورك.",
  "PasswordResetNoticeMail.subject": "إعادة تعيين كلمة المرور",
  "PasswordResetNoticeMail.asked":
    "أرسل إليك فريق {host} هذه الرسالة لتتمكن من اختيار كلمة مرور جديدة لحساب المستخدم الخاص بك.",
  "PasswordResetNoticeMail.how":
    "افتح الصفحة أدناه وأدخل هذا البريد الإلكتروني. سنرسل إليك رمزًا هناك، ثم تختار كلمة المرور الجديدة.",
  "PasswordResetNoticeMail.button": "إعادة تعيين كلمة المرور",
  "PasswordResetNoticeMail.ignore":
    "إذا لم تكن تريد كلمة مرور جديدة، فتجاهل هذه الرسالة، ولن تتغير كلمة مرورك.",
  "SignInCodeMail.subject": "رمز تسجيل الدخول إلى {host}",
  "SignInCodeMail.asked":
    "وصلنا طلب لتسجيل الدخول إلى {host} بهذا البريد الإلكتروني في {when}. أدخل هذا الرمز في علامة التبويب التي طلبته منها:",
  "SignInCodeMail.valid": {
    "zero": "الرمز صالح لمرة واحدة. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
    "one":
      "الرمز صالح لمرة واحدة ولمدة دقيقة واحدة. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
    "two":
      "الرمز صالح لمرة واحدة ولمدة دقيقتين. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
    "few":
      "الرمز صالح لمرة واحدة ولمدة {count} دقائق. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
    "many":
      "الرمز صالح لمرة واحدة ولمدة {count} دقيقة. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
    "other":
      "الرمز صالح لمرة واحدة ولمدة {count} دقيقة. وإن لم يكن هناك حساب مستخدم بهذا البريد بعد، فسيُنشئه لك.",
  },
  "SignInCodeMail.ignore":
    "إذا لم تطلب ذلك، فتجاهل هذه الرسالة. لا يمكن لأحد تسجيل الدخول من دون هذا الرمز.",
  "EmailCodeMail.subject": "رمز تأكيد بريدك الإلكتروني",
  "EmailCodeMail.asked": "أدخل هذا الرمز على {host} لتأكيد بريدك الإلكتروني.",
  "EmailCodeMail.valid": {
    "zero": "يعمل الرمز مرة واحدة فقط.",
    "one": "يعمل الرمز مرة واحدة فقط، وخلال دقيقة واحدة.",
    "two": "يعمل الرمز مرة واحدة فقط، وخلال دقيقتين.",
    "few": "يعمل الرمز مرة واحدة فقط، وخلال {count} دقائق.",
    "many": "يعمل الرمز مرة واحدة فقط، وخلال {count} دقيقة.",
    "other": "يعمل الرمز مرة واحدة فقط، وخلال {count} دقيقة.",
  },
  "EmailCodeMail.ignore": "إذا لم تطلب ذلك، فتجاهل هذه الرسالة، ولن يتغير شيء.",
  "EmailCodeMail.label":
    "هذا الرمز لعملية التسجيل التي تحمل العلامة {label}. لا تستخدمه إلا إذا أظهرت صفحة التسجيل العلامة نفسها.",
  "InvitationMail.subject": "دعوة للانضمام إلى «{group}»",
  "InvitationMail.invited":
    "دعاك <strong>{who}</strong> للانضمام إلى «{group}» على {host} بدور {role}.",
  "InvitationMail.invitedNoName": "لديك دعوة للانضمام إلى «{group}» على {host} بدور {role}.",
  "InvitationMail.open": {
    "zero": "افتح الدعوة الآن لتقبلها أو ترفضها.",
    "one": "افتح الدعوة خلال يوم واحد لتقبلها أو ترفضها.",
    "two": "افتح الدعوة خلال يومين لتقبلها أو ترفضها.",
    "few": "افتح الدعوة خلال {count} أيام لتقبلها أو ترفضها.",
    "many": "افتح الدعوة خلال {count} يومًا لتقبلها أو ترفضها.",
    "other": "افتح الدعوة خلال {count} يوم لتقبلها أو ترفضها.",
  },
  "InvitationMail.button": "افتح الدعوة",
  "InvitationMail.account":
    "الدعوة مرسلة إلى هذا البريد الإلكتروني، لذا اقبلها من حساب المستخدم الذي يستخدمه.",
  "InvitationMail.ignore": "إذا كنت لا ترغب في الانضمام، فتجاهل هذه الرسالة ببساطة.",
  "AccountDeletionMail.subject": "سيُحذف حساب المستخدم الخاص بك في {date}",
  "AccountDeletionMail.asked":
    "بناءً على طلبك، سيُحذف حساب المستخدم الخاص بك على {host} نهائيًا في <strong>{date}</strong>.",
  "AccountDeletionMail.keep":
    "غيّرت رأيك؟ سجّل الدخول قبل هذا التاريخ لتحتفظ بحساب المستخدم الخاص بك.",
  "AccountDeletionMail.notYou":
    "إذا لم تطلب ذلك، فسجّل الدخول الآن لتحتفظ بحساب المستخدم الخاص بك، ثم غيّر كلمة المرور.",
  "AccountRestoredMail.subject": "لن يُحذف حساب المستخدم الخاص بك",
  "AccountRestoredMail.restored":
    "سجّل أحدهم الدخول إلى حساب المستخدم الخاص بك على {host}، لذا لن يُحذف الحساب.",
  "AccountRestoredMail.notYou":
    "إذا لم تكن أنت، فسجّل الدخول وغيّر كلمة المرور، ثم احذف حساب المستخدم الخاص بك من جديد.",
  "DataExportReadyMail.subject": "نسخة بياناتك جاهزة",
  "DataExportReadyMail.ready": "نزّلها من ملفك الشخصي قبل <strong>{date}</strong>.",
  "DataExportReadyMail.notYou": "إذا لم تطلب ذلك، فغيّر كلمة المرور وسجّل الخروج من أجهزتك الأخرى.",
  "SignInMethodMail.passkeyAddedSubject": "أُضيف مفتاح مرور إلى حساب المستخدم الخاص بك",
  "SignInMethodMail.passkeyAdded":
    "أُضيف مفتاح مرور إلى حساب المستخدم الخاص بك على {host} في {when}، ويمكن الآن تسجيل الدخول به.",
  "SignInMethodMail.passkeyAddedNotYou":
    "إذا لم تكن أنت، فأزل مفتاح المرور من ملفك الشخصي وغيّر كلمة المرور.",
  "SignInMethodMail.passkeyRemovedSubject": "أُزيل مفتاح مرور من حساب المستخدم الخاص بك",
  "SignInMethodMail.passkeyRemoved":
    "أُزيل مفتاح مرور من حساب المستخدم الخاص بك على {host} في {when}، ولم يعد ممكنًا تسجيل الدخول به.",
  "SignInMethodMail.passkeyRemovedNotYou":
    "إذا لم تكن أنت، فسجّل الدخول وغيّر كلمة المرور، ثم أضف مفتاح المرور من جديد.",
  "SignInMethodMail.linkedSubject": "رُبط {provider} بحساب المستخدم الخاص بك",
  "SignInMethodMail.linked":
    "رُبط {provider} بحساب المستخدم الخاص بك على {host} في {when}، ويمكنك الآن تسجيل الدخول به.",
  "SignInMethodMail.linkedNotYou":
    "إذا لم تكن أنت، فألغِ ربط {provider} من ملفك الشخصي وغيّر كلمة المرور.",
  "SignInMethodMail.unlinkedSubject": "أُلغي ربط {provider} بحساب المستخدم الخاص بك",
  "SignInMethodMail.unlinked":
    "أُلغي ربط {provider} بحساب المستخدم الخاص بك على {host} في {when}، ولم يعد بإمكانك تسجيل الدخول به.",
  "SignInMethodMail.unlinkedNotYou":
    "إذا لم تكن أنت، فسجّل الدخول وغيّر كلمة المرور، ثم اربط {provider} من جديد.",
  "ApiTokenMail.subject": "أُنشئ رمز API مميز جديد",
  "ApiTokenMail.created": "أُنشئ رمز API مميز باسم «{name}» لحساب المستخدم الخاص بك على {host}.",
  "ApiTokenMail.readUntil": "يمكنه قراءة المجموعة «{group}»، وتنتهي صلاحيته في {date}.",
  "ApiTokenMail.readForever": "يمكنه قراءة المجموعة «{group}»، ولا تنتهي صلاحيته.",
  "ApiTokenMail.writeUntil": "يمكنه قراءة المجموعة «{group}» وتعديلها، وتنتهي صلاحيته في {date}.",
  "ApiTokenMail.writeForever": "يمكنه قراءة المجموعة «{group}» وتعديلها، ولا تنتهي صلاحيته.",
  "ApiTokenMail.notYou":
    "إذا لم تكن أنت، فألغِ الرمز من ملفك الشخصي وغيّر كلمة المرور. تغيير كلمة المرور يُلغي كل رموز API المميزة ووصول كل التطبيقات.",
  "AppApprovedMail.subject": "تمت الموافقة على تطبيق لاستخدام حسابك",
  "AppApprovedMail.approved": "تمت الموافقة على {app} لحسابك على {host} في {when}.",
  "AppApprovedMail.read": "يمكنه قراءة المجموعة «{group}» حتى {date}.",
  "AppApprovedMail.write": "يمكنه قراءة المجموعة «{group}» وتعديلها حتى {date}.",
  "AppApprovedMail.data": "يُرسَل ما يقرؤه إلى الشركة المسؤولة عن التطبيق.",
  "AppApprovedMail.notYou":
    "إذا لم تكن أنت، فألغِ وصوله من ملفك الشخصي وغيّر كلمة المرور. تغيير كلمة المرور يُلغي كل رموز API المميزة ووصول كل التطبيقات.",
  "AppCredentialsMail.subject": "بيانات اعتماد تطبيق جديدة في حسابك على {host}",
  "AppCredentialsMail.created":
    "تم إنشاء بيانات اعتماد باسم «{name}» في {date}. يمكن لتطبيق استخدامها لطلب الوصول إلى حسابك. لا يمكن لأي شيء قراءة بياناتك حتى توافق عليه.",
  "AppCredentialsMail.sendsBackTo": "سيعيدك التطبيق إلى {host}.",
  "AppCredentialsMail.notYou":
    "إذا لم تكن أنت، فغيّر كلمة المرور واحذف بيانات الاعتماد من ملفك الشخصي.",
  "PersonalBillingMail.trialWhat": "تنتهي الفترة التجريبية لخطة {plan} في <strong>{date}</strong>.",
  "PersonalBillingMail.trialWithCard":
    "بعدها يبدأ الاشتراك وتُخصم الرسوم من بطاقتك. لإيقافه، ألغِه من ملفك الشخصي قبل ذلك التاريخ.",
  "PersonalBillingMail.trialWithoutCard":
    "للاحتفاظ بالخطة، أضف بطاقة من ملفك الشخصي قبل ذلك التاريخ. عند انتهاء الفترة التجريبية، يبدأ الاشتراك وتُخصم الرسوم من بطاقتك. ومن دون بطاقة، تنتقل إلى الخطة المجانية.",
  "PersonalBillingMail.paymentWhat": "تعذّر الدفع لخطة {plan}.",
  "PersonalBillingMail.paymentKept":
    "تبقى الخطة متاحة لك حتى <strong>{date}</strong> بينما نعيد محاولة الدفع. وللاحتفاظ بها بعد ذلك، حدّث البطاقة من ملفك الشخصي.",
  "PersonalBillingMail.paymentFree":
    "أنت الآن على الخطة المجانية. لاستعادة خطتك، حدّث البطاقة من ملفك الشخصي.",
  "PersonalBillingMail.planWhat":
    "أُلغيت خطة {plan}، وتنتهي في <strong>{date}</strong>، ثم تنتقل إلى الخطة المجانية.",
  "PersonalBillingMail.planNext": "غيّرت رأيك؟ جدّد الخطة من ملفك الشخصي قبل ذلك التاريخ.",

  "BillingNoticeMail.paidPlan": "مدفوعة",
  "BillingNoticeMail.trialSubject": "تنتهي الفترة التجريبية لخطة {plan} في {date}",
  "BillingNoticeMail.trialWhat":
    "تنتهي الفترة التجريبية لخطة {plan} في المجموعة «{group}» في <strong>{date}</strong>.",
  "BillingNoticeMail.trialWithCard":
    "بعدها يبدأ الاشتراك وتُخصم الرسوم من بطاقتك. لإيقافه، ألغِه من صفحة المجموعة قبل ذلك التاريخ.",
  "BillingNoticeMail.trialWithoutCard":
    "للاحتفاظ بالخطة، أضف بطاقة من صفحة المجموعة قبل ذلك التاريخ، فيبدأ الاشتراك وتُخصم الرسوم من بطاقتك. ومن دون بطاقة، تنتقل المجموعة إلى الخطة المجانية.",
  "BillingNoticeMail.paymentSubject": "تعذّر الدفع لخطة {plan}",
  "BillingNoticeMail.paymentWhat": "تعذّر الدفع لخطة {plan} في المجموعة «{group}».",
  "BillingNoticeMail.paymentKept":
    "تبقى الخطة متاحة لك حتى <strong>{date}</strong> بينما نعيد محاولة الدفع. وللاحتفاظ بها بعد ذلك، حدّث البطاقة من صفحة المجموعة.",
  "BillingNoticeMail.paymentFree":
    "انتقلت المجموعة إلى الخطة المجانية. لاستعادة خطتك، حدّث البطاقة من صفحة المجموعة.",
  "BillingNoticeMail.planSubject": "تنتهي خطة {plan} في {date}",
  "BillingNoticeMail.planWhat":
    "أُلغيت خطة {plan} في المجموعة «{group}»، وتنتهي في <strong>{date}</strong>، ثم تنتقل المجموعة إلى الخطة المجانية.",
  "BillingNoticeMail.planNext": "غيّرت رأيك؟ جدّد الخطة من صفحة المجموعة قبل ذلك التاريخ.",
  "GiftEndingMail.subject": "تنتهي خطة {plan} المُهداة إليك في {date}",
  "GiftEndingMail.what":
    "خطة {plan} في المجموعة «{group}» هدية مجانية، وتنتهي في <strong>{date}</strong>.",
  "GiftEndingMail.next":
    "بعد ذلك تعود المجموعة إلى خطتها الخاصة، أي الخطة المجانية، ما لم تشترك من صفحة المجموعة.",
  "FeedbackReplyMail.subject": "ردّنا على ملاحظاتك حول {host}",
  "FeedbackReplyMail.intro": "هذا ردّنا على الملاحظات التي أرسلتها من {host}:",
  "FeedbackReplyMail.yours": "رسالتك:",
  "SubscriberConfirmMail.subject": "أكّد اشتراكك في أخبار {host}",
  "SubscriberConfirmMail.asked": "سُجّل هذا البريد الإلكتروني لتلقّي أخبار {host}.",
  "SubscriberConfirmMail.within": "أكّد الاشتراك خلال ثلاثة أيام لتبدأ في تلقّيها.",
  "SubscriberConfirmMail.button": "تأكيد الاشتراك",
  "SubscriberConfirmMail.ignore": "إذا لم تطلب ذلك، فتجاهل هذه الرسالة، ولن نرسل إليك شيئًا.",
  "SubscriberWelcomeMail.subject": "اشتركت في أخبار {host}",
  "SubscriberWelcomeMail.subscribed": "أنت الآن مشترك في أخبار {host}.",
  "SubscriberWelcomeMail.reason": "وصلتك هذه الرسالة لأنك اشتركت في أخبار {host}.",
  "SubscriberWelcomeMail.unsubscribe": "إلغاء الاشتراك",
  "SubscriberIssue.reason": "وصلتك هذه الرسالة لأنك اشتركت في أخبار {host}.",
  "SubscriberIssue.readPost": "اقرأ المقال",
  "StarterCategory.housing": "السكن",
  "StarterCategory.food": "الطعام",
  "StarterCategory.groceries": "البقالة",
  "StarterCategory.eatingOut": "المطاعم",
  "StarterCategory.transport": "المواصلات",
  "StarterCategory.utilities": "الفواتير",
  "StarterCategory.health": "الصحة",
  "StarterCategory.shopping": "التسوق",
  "StarterCategory.entertainment": "الترفيه",
  "StarterCategory.travel": "السفر",
  "StarterCategory.subscriptions": "الاشتراكات",
  "StarterCategory.salary": "الراتب",
  "StarterCategory.interest": "الفوائد",
  "StarterCategory.otherIncome": "دخل آخر",
  "SubscriberIssue.inShort": "باختصار",
  "WeeklyDigestMail.subject": "أسبوعك في مجموعاتك",
  "WeeklyDigestMail.intro": "إليك ما فعله الآخرون في مجموعاتك على {host} منذ ملخّصك الأخير.",
  "WeeklyDigestMail.group": "<strong>{group}</strong>: {changes}.",
  "WeeklyDigestMail.entriesAdded": {
    "zero": "لا معاملات جديدة",
    "one": "معاملة جديدة واحدة",
    "two": "معاملتان جديدتان",
    "few": "{count} معاملات جديدة",
    "many": "{count} معاملة جديدة",
    "other": "{count} معاملة جديدة",
  },
  "WeeklyDigestMail.entriesEdited": {
    "zero": "لم تُعدَّل أي معاملة",
    "one": "عُدّلت معاملة واحدة",
    "two": "عُدّلت معاملتان",
    "few": "عُدّلت {count} معاملات",
    "many": "عُدّلت {count} معاملة",
    "other": "عُدّلت {count} معاملة",
  },
  "WeeklyDigestMail.transfersAdded": {
    "zero": "لا تحويلات جديدة",
    "one": "تحويل جديد واحد",
    "two": "تحويلان جديدان",
    "few": "{count} تحويلات جديدة",
    "many": "{count} تحويلًا جديدًا",
    "other": "{count} تحويل جديد",
  },
  "WeeklyDigestMail.transfersEdited": {
    "zero": "لم يُعدَّل أي تحويل",
    "one": "عُدّل تحويل واحد",
    "two": "عُدّل تحويلان",
    "few": "عُدّلت {count} تحويلات",
    "many": "عُدّل {count} تحويلًا",
    "other": "عُدّل {count} تحويل",
  },
  "WeeklyDigestMail.budgetChanges": {
    "zero": "لا تغييرات في الميزانيات",
    "one": "تغيير واحد في الميزانيات",
    "two": "تغييران في الميزانيات",
    "few": "{count} تغييرات في الميزانيات",
    "many": "{count} تغييرًا في الميزانيات",
    "other": "{count} تغيير في الميزانيات",
  },
  "WeeklyDigestMail.created": {
    "zero": "لا ملاحظات جديدة",
    "one": "ملاحظة جديدة واحدة",
    "two": "ملاحظتان جديدتان",
    "few": "{count} ملاحظات جديدة",
    "many": "{count} ملاحظة جديدة",
    "other": "{count} ملاحظة جديدة",
  },
  "WeeklyDigestMail.edited": {
    "zero": "لم تُعدَّل أي ملاحظة",
    "one": "عُدّلت ملاحظة واحدة",
    "two": "عُدّلت ملاحظتان",
    "few": "عُدّلت {count} ملاحظات",
    "many": "عُدّلت {count} ملاحظة",
    "other": "عُدّلت {count} ملاحظة",
  },
  "WeeklyDigestMail.joined": {
    "zero": "لم ينضم أحد",
    "one": "انضم شخص واحد",
    "two": "انضم شخصان",
    "few": "انضم {count} أشخاص",
    "many": "انضم {count} شخصًا",
    "other": "انضم {count} شخص",
  },
  "WeeklyDigestMail.more": {
    "zero": "ولا تغييرات في مجموعات أخرى.",
    "one": "وهناك تغييرات في مجموعة أخرى.",
    "two": "وهناك تغييرات في مجموعتين أخريين.",
    "few": "وهناك تغييرات في {count} مجموعات أخرى.",
    "many": "وهناك تغييرات في {count} مجموعة أخرى.",
    "other": "وهناك تغييرات في {count} مجموعة أخرى.",
  },
  "WeeklyDigestMail.allGroups": "اعرض كل مجموعاتك",
  "WeeklyDigestMail.why": "تصلك هذه الرسالة لأنك فعّلت الملخّص الأسبوعي. يمكنك إيقافه بنقرة واحدة:",
  "WeeklyDigestMail.unsubscribe": "أوقف الملخّص الأسبوعي",
  "BillReminderMail.subjectToday": "يحين موعد {title} اليوم",
  "BillReminderMail.subjectDue": {
    "zero": "يحين موعد {title} اليوم",
    "one": "يحين موعد {title} بعد يوم واحد",
    "two": "يحين موعد {title} بعد يومين",
    "few": "يحين موعد {title} بعد {count} أيام",
    "many": "يحين موعد {title} بعد {count} يومًا",
    "other": "يحين موعد {title} بعد {count} يوم",
  },
  "BillReminderMail.today": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» اليوم.",
  "BillReminderMail.due": {
    "zero": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» اليوم.",
    "one": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» بعد يوم واحد.",
    "two": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» بعد يومين.",
    "few": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» بعد {count} أيام.",
    "many": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» بعد {count} يومًا.",
    "other": "يحين موعد <strong>{title}</strong> ({amount}) في «{group}» بعد {count} يوم.",
  },
  "BillReminderMail.open": "افتح المعاملات المتكررة",
  "BillReminderMail.why":
    "تصلك هذه الرسالة لأنك فعّلت تذكيرات الدفعات بالبريد الإلكتروني. يمكنك إيقافها في كل مجموعاتك بنقرة واحدة، وتبقى التذكيرات داخل التطبيق مفعّلة:",
  "BillReminderMail.unsubscribe": "أوقف تذكيرات الدفعات بالبريد الإلكتروني",
} satisfies Catalog
