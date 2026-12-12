# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## الإعدادات، اللغات: المجموعة الإقليمية (international/ في SadimBrowser).
## كل مفتاح فيها متوقف افتراضيًا للجميع.

sadim-intl-regional-header =
    .label = إقليمي
    .description = ميزات تخص منطقة أو تقويمًا أو كتابة بعينها. تبقى كل منها متوقفة حتى تشغّلها.

# المتغيرات:
#   $today (String) - تاريخ اليوم بالتقويم الهجري، مثل «٢٠ جمادى الآخرة ١٤٤٨ هـ»
sadim-intl-regional-hijri =
    .label = التاريخ الهجري
    .description = اعرض التواريخ في السجل والتنزيلات وتفاصيل الصفحة بالتقويم الهجري (أم القرى). اليوم { $today }.

sadim-intl-regional-digits =
    .label = الأرقام المشرقية (١٢٣)
    .description = اعرض الأرقام التي تلي النص العربي في صفحات الويب بالشكل ١٢٣. ومع الواجهة العربية تستخدمها التواريخ والأعداد أيضًا بعد إعادة التشغيل.

sadim-intl-regional-franco-arabic =
    .label = الفرانكو في شريط العنوان
    .description = عندما تكتب العربية بحروف لاتينية، مثل 3arabi، يقترح { -brand-short-name } البحث بالحروف العربية. يجري التحويل على هذا الجهاز.

sadim-intl-regional-prayer-times =
    .label = مواقيت الصلاة في التبويب الجديد

sadim-intl-regional-ramadan =
    .label = وضع رمضان

sadim-intl-regional-news =
    .label = الأخبار العربية في التبويب الجديد

sadim-intl-regional-sponsored =
    .label = الاختصارات الممولة الإقليمية
    .description = اختصارات ممولة من معلنين في منطقتك على التبويب الجديد.

sadim-intl-regional-new-tab =
    .label = خصّص التبويب الجديد
    .description = مواقيت الصلاة ووضع رمضان والأخبار العربية بطاقات في التبويب الجديد.

## شريط العنوان: سطر الفرانكو.

# المتغيرات:
#   $query (String) - النص المكتوب بعد تحويله إلى الحروف العربية
sadim-arabizi-search = ابحث بالعربية: { $query }

## شريط في النافذة الأولى حين لا تكون لغة النظام مضمّنة وتنشر Mozilla حزمة لغة لها.

# المتغيرات:
#   $language (String) - لغة النظام باسمها في تلك اللغة، مثل «français»
sadim-intl-language-offer = يستطيع { -brand-short-name } عرض قوائمه وإعداداته بلغة { $language }. تأتي حزمة اللغة من موقع إضافات Mozilla.
# المتغيرات:
#   $language (String) - لغة النظام باسمها في تلك اللغة
sadim-intl-language-offer-accept = استخدم { $language }
sadim-intl-language-offer-decline = ليس الآن
# المتغيرات:
#   $language (String) - لغة النظام باسمها في تلك اللغة
sadim-intl-language-offer-restart = أعد تشغيل { -brand-short-name } لإكمال التحويل إلى { $language }.
sadim-intl-language-offer-restart-button = أعد التشغيل
# المتغيرات:
#   $language (String) - لغة النظام باسمها في تلك اللغة
sadim-intl-language-offer-failed = تعذّر تنزيل حزمة لغة { $language }. حاول مجددًا من الإعدادات، اللغات.
