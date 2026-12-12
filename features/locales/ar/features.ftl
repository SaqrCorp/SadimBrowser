# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## إجراءات شريط العنوان. الكلمات بلا تشكيل لأن المستخدم يكتبها بلا تشكيل،
## ومعها الكلمات الإنجليزية ليجد الإجراء بأي من اللغتين.

sadim-quickactions-privacy = افتح إعدادات الخصوصية
sadim-quickactions-cmd-privacy = الخصوصية, خصوصية, إعدادات الخصوصية, التتبع, الكعكات, ملفات تعريف الارتباط, الأذونات, الأمان, privacy, privacy settings, tracking, cookies, permissions, security
sadim-quickactions-search-settings = افتح إعدادات البحث
sadim-quickactions-cmd-search-settings = إعدادات البحث, محرك البحث, البحث الافتراضي, search settings, search engine, default search
sadim-quickactions-languages = افتح إعدادات اللغة
sadim-quickactions-cmd-languages = اللغة, اللغات, لغة, إعدادات اللغة, العربية, الإنجليزية, languages, language settings, arabic, english
sadim-quickactions-home = افتح إعدادات الصفحة الرئيسية والتبويب الجديد
sadim-quickactions-cmd-home = الرئيسية, رئيسية, الصفحة الرئيسية, التبويب الجديد, صفحة البداية, home, homepage, new tab settings, start page
sadim-quickactions-dates = افتح إعدادات التاريخ الهجري
sadim-quickactions-cmd-dates = هجري, الهجري, التاريخ الهجري, التقويم, التقويم الهجري, التواريخ, أم القرى, hijri, hijri dates, calendar, dates, umm al-qura
sadim-quickactions-tabs = ابحث في التبويبات المفتوحة
sadim-quickactions-cmd-tabs = التبويبات, تبويبات, تبويب, ابحث في التبويبات, التبويبات المفتوحة, انتقل إلى تبويب, tabs, search tabs, find tab, open tabs, switch tab
sadim-quickactions-duplicates = أغلِق التبويبات المكرّرة
sadim-quickactions-cmd-duplicates = المكررة, مكررة, التبويبات المكررة, أغلق المكررة, duplicates, duplicate tabs, close duplicates
sadim-quickactions-sidebar-tabs = انقل التبويبات إلى الشريط الجانبي
sadim-quickactions-cmd-sidebar-tabs = التبويبات العمودية, تبويبات عمودية, الشريط الجانبي, vertical tabs, sidebar tabs, side tabs
sadim-quickactions-top-tabs = انقل التبويبات فوق شريط العنوان
sadim-quickactions-cmd-top-tabs = التبويبات الأفقية, تبويبات أفقية, التبويبات العمودية, horizontal tabs, top tabs, vertical tabs
sadim-quickactions-split = افتح عرضًا منقسمًا
sadim-quickactions-cmd-split = منقسم, عرض منقسم, العرض المنقسم, جنبا إلى جنب, split, split view, side by side
sadim-quickactions-unsplit = أنهِ العرض المنقسم
sadim-quickactions-cmd-unsplit = أنه العرض المنقسم, إنهاء العرض المنقسم, العرض المنقسم, unsplit, end split view, split view
sadim-quickactions-reader = افتح وضع القراءة أو أغلقه
sadim-quickactions-cmd-reader = القراءة, قراءة, وضع القراءة, القارئ, منظور القارئ, reader, reader view, reading
sadim-quickactions-translate-page = ترجم هذه الصفحة
sadim-quickactions-cmd-translate-page = ترجم, ترجمة, ترجم الصفحة, translate, translate page, translation
sadim-quickactions-tor = افتح نافذة تور جديدة
sadim-quickactions-cmd-tor = تور, نافذة تور, tor, tor window, onion
sadim-quickactions-wasl-summarise = لخّص هذه الصفحة مع وصل
sadim-quickactions-cmd-wasl-summarise = لخص, تلخيص, ملخص, وصل, summarise, summarize, summary, wasl
sadim-quickactions-wasl-translate-selection = ترجم النص المحدد مع وصل
sadim-quickactions-cmd-wasl-translate-selection = ترجم, ترجمة, ترجم النص المحدد, ترجم التحديد, وصل, translate, translate selection, wasl
sadim-quickactions-wasl-explain = اشرح النص المحدد مع وصل
sadim-quickactions-cmd-wasl-explain = اشرح, شرح, اشرح التحديد, وصل, explain, explain selection, wasl
sadim-quickactions-wasl-ask = اسأل وصل عن هذه الصفحة
sadim-quickactions-cmd-wasl-ask = اسأل, اسأل وصل, سؤال, وصل, ask, ask wasl, wasl

## عناوين المجموعات في قائمة إجراءات شريط العنوان.

sadim-actions-group-tabs =
    .label = التبويبات
sadim-actions-group-page =
    .label = الصفحة
sadim-actions-group-sadim =
    .label = سديم
sadim-actions-group-settings =
    .label = الإعدادات

## الإعدادات، اللغات: المجموعة الإقليمية (sadim-regional.mjs). كل ميزة
## إقليمية فيها معطّلة ما لم يفعّلها المستخدم.

sadim-regional-header =
    .label = إقليمي
# Variables:
#   $today (String): تاريخ اليوم بالتقويم الهجري، مثل «1 رجب 1448 هـ».
sadim-regional-hijri =
    .label = اعرض التواريخ بالتقويم الهجري (أم القرى)
    .description = اليوم { $today }. يظهر في السجل والتنزيلات وتفاصيل الصفحة، ويعرض وضع القراءة التقويمين معًا.

## وضع القراءة: تاريخ نشر المقال

# Variables:
#   $date (String): التاريخ بالتقويم الميلادي، مثل «10 ديسمبر 2026».
sadim-reader-published = نُشر في { $date }
# Variables:
#   $date (String): التاريخ بالتقويم الميلادي، مثل «10 ديسمبر 2026».
#   $hijri (String): التاريخ نفسه بالتقويم الهجري، مثل «1 رجب 1448 هـ».
sadim-reader-published-hijri = نُشر في { $date }، الموافق { $hijri }

## شريط العنوان: قائمة زر البحث، ومنها يختار المستخدم محركًا لبحث واحد أو
## يغيّر المحرك الافتراضي (patches/0164-sadim-urlbar-default-engine.patch).

# يظهر بعد اسم المحرك الذي يبحث به المتصفح افتراضيًا.
sadim-default-engine-marker = الافتراضي
# قرب آخر القائمة فوق عنصر الإعدادات، ويحوّلها إلى قائمة محركات يُختار منها الافتراضي.
sadim-default-engine-change = تغيير محرك البحث الافتراضي
# عنوان تلك القائمة.
sadim-default-engine-heading = اختر محرك البحث الافتراضي

## الإعدادات: قسم SShield الخاص بسديم، وبطاقة «مدمج في سديم» أول بطاقات
## «عام»: مربع لكل ميزة يضيفها سديم مع حالتها الآن
## (features/sadim-overview.mjs، patches/0185-sadim-settings-pages.patch).

# القسم في شريط أقسام الإعدادات. SShield اسم أداة الحظر في سديم.
sadim-shield-pane-title = SShield
    .title = SShield
sadim-shield-pane-header =
    .heading = SShield
sadim-overview-group =
    .label = مدمج في { -brand-short-name }
    .description = ما يضيفه { -brand-short-name }، وحالة كل ميزة الآن. تفتح كل منها بنقرة واحدة.
sadim-overview-shield =
    .label = SShield
    .description =
        { $state ->
            [off] متوقف
            [strict] مفعّل، صارم
           *[standard] مفعّل، قياسي
        }
sadim-overview-vpn =
    .label = VPN
    .description =
        { $state ->
            [on] مفعّل
           *[off] متوقف. يستخدم WireGuard أو الوكيل الخاص بك
        }
sadim-overview-tor =
    .label = نافذة خاصة عبر تور
    .description = نافذة جديدة تصل إلى المواقع عبر تور
sadim-overview-wasl =
    .label = وصل
    .description = افتحه في الشريط الجانبي (Ctrl+Alt+W)
sadim-overview-search =
    .label = محرك البحث
    .description = { $engine }
sadim-overview-tabs =
    .label = تخطيط التبويبات
    .description =
        { $layout ->
            [sidebar] التبويبات في الشريط الجانبي
           *[top] التبويبات فوق شريط العنوان
        }
sadim-overview-savers =
    .label = موفّر الذاكرة والطاقة
    .description =
        { $state ->
            [both] كلاهما مفعّل
            [memory] موفّر الذاكرة مفعّل
            [energy] موفّر الطاقة مفعّل
           *[off] كلاهما متوقف
        }
sadim-overview-regional =
    .label = إقليمي
    .description =
        { $on ->
            [0] التاريخ الهجري ومواقيت الصلاة والأرقام: كلها متوقفة
            [one] خيار واحد من ثلاثة مفعّل
            [two] خياران من ثلاثة مفعّلان
           *[other] { $on } من ثلاثة مفعّلة
        }
sadim-overview-actions =
    .label = الإجراءات السريعة
    .description = اضغط F2، أو اكتب > في شريط العنوان
