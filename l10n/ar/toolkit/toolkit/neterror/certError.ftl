# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for toolkit/toolkit/neterror/certError.ftl, after the en-US overlay: Mozilla keeps the
# certificate store, it does not back Sadim. cert-error-mitm-connection follows with «ذلك المخزن».
# [CONFIRM] native review.

cert-error-mitm-mozilla = يعتمد { -brand-short-name } على مخزن مفتوح للجميع لسلطات الشهادات، تديره ⁨Mozilla⁩ غير الربحية. يساعد هذا المخزن على التحقق من أن سلطات الشهادات تتبع أفضل الممارسات لحماية المستخدمين.

# عناوين صفحات الأخطاء وتحذير الشهادة بكلمات أوضح. «متقدم» لا يقول ما في القسم، فصار «التفاصيل».
# [CONFIRM] مراجعة لغوية من متحدث أصلي.

connectionFailure-title = تعذّر الاتصال بهذا الموقع
netTimeout-title = استغرق الموقع وقتًا طويلًا للرد
proxyConnectFailure-title = رفض الخادوم الوسيط الاتصال
fp-certerror-body-title = انتبه: في هذا الاتصال مشكلة أمنية
# عنوان التبويب، كلمتان تقولان ما في الصفحة (Mozilla: «تحذير: خطر أمني»).
fp-certerror-page-title = مشكلة أمنية
fp-certerror-intro = وجد { -brand-short-name } مشكلة أمنية في <strong>{ $hostname }</strong>. قد يحاول من ينتحل هوية هذا الموقع سرقة بيانات بطاقتك أو كلمات السر أو بريدك الإلكتروني.
fp-certerror-advanced-button = التفاصيل
fp-certerror-hide-advanced-button = أخفِ التفاصيل
fp-certerror-advanced-title = التفاصيل
fp-certerror-why-site-dangerous = لماذا يبدو هذا الموقع خطرًا؟
fp-certerror-what-can-you-do = ماذا يمكنك أن تفعل؟
fp-certerror-self-signed-why-dangerous-body = تُثبت المواقع هويتها بشهادة تصدرها سلطة شهادات. شهادة هذا الموقع موقّعة ذاتيًا، أي لم تصدرها سلطة معترف بها، لذلك لا يثق بها { -brand-short-name } افتراضيًا.
fp-certerror-self-signed-what-can-you-do-body = لا شيء تقريبًا. الأرجح أن المشكلة في الموقع نفسه.
fp-certerror-self-signed-important-note = ملاحظة: في شبكة شركة، قد يستخدم فريق تقنية المعلومات شهادات موقّعة ذاتيًا. اطلب منهم أن يؤكدوا أن هذه الشهادة لهم.
fp-certerror-return-to-previous-page-recommended-button-2 = عُد إلى الصفحة السابقة (يُنصح به)
    .accesskey = ع
fp-certerror-override-exception-button-2 = تابع إلى { $hostname } (على مسؤوليتك)
    .accesskey = ت
