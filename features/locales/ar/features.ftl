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

## شريط العنوان: زر SShield في آخر الحقل، والسطر أسفل القائمة الذي يقول ما
## يفعله Enter (SadimUrlbar.sys.mjs). المصطلح -sshield-brand في
## browser/sadim/shield.ftl، وفيه علامتا العزل.

# تلميح زر SShield واسمه لقارئ الشاشة.
# Variables:
#   $count (Number): عدد الطلبات التي أوقفها SShield في هذه الصفحة.
sadim-urlbar-shield =
    .tooltiptext =
        { $count ->
            [zero] { -sshield-brand } يعمل، ولم يوقف شيئًا في هذه الصفحة بعد
            [one] أوقف { -sshield-brand } طلبًا واحدًا في هذه الصفحة
            [two] أوقف { -sshield-brand } طلبين في هذه الصفحة
            [few] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلبات في هذه الصفحة
            [many] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلبًا في هذه الصفحة
           *[other] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلب في هذه الصفحة
        }
    .aria-label =
        { $count ->
            [zero] { -sshield-brand } يعمل، ولم يوقف شيئًا في هذه الصفحة بعد
            [one] أوقف { -sshield-brand } طلبًا واحدًا في هذه الصفحة
            [two] أوقف { -sshield-brand } طلبين في هذه الصفحة
            [few] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلبات في هذه الصفحة
            [many] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلبًا في هذه الصفحة
           *[other] أوقف { -sshield-brand } { "\u2068" }{ $count }{ "\u2069" } طلب في هذه الصفحة
        }
# الزر نفسه حين يكون SShield متوقفًا في هذا الموقع.
sadim-urlbar-shield-site-off =
    .tooltiptext = { -sshield-brand } متوقف في هذا الموقع
    .aria-label = { -sshield-brand } متوقف في هذا الموقع
# الزر نفسه حين يكون SShield متوقفًا في كل المواقع، أو بلا قوائم بعد.
sadim-urlbar-shield-off =
    .tooltiptext = { -sshield-brand } متوقف
    .aria-label = { -sshield-brand } متوقف
# الكلمة بجانب الدرع ما دام SShield متوقفًا. اجعلها قصيرة.
sadim-urlbar-shield-off-label =
    .value = متوقف
# قائمة الزر عند النقر بالزر الأيمن. خانة اختيار تُخفي العدد بجانب الدرع أو تُظهره.
sadim-urlbar-shield-show-count =
    .label = اعرض العدد
sadim-urlbar-shield-settings =
    .label = إعدادات { -sshield-brand }

## السطر أسفل قائمة شريط العنوان. تبقى أسماء المفاتيح بالحروف اللاتينية.

sadim-urlbar-key-enter = Enter
sadim-urlbar-key-alt-enter = Alt+Enter
# Variables:
#   $engine (String): اسم محرك البحث، مثل «نور».
sadim-urlbar-enter-search = ابحث في { "\u2068" }{ $engine }{ "\u2069" }
# الصف المختار يختار محركًا للبحث التالي بدل أن يبحث الآن.
# Variables:
#   $engine (String): اسم محرك البحث.
sadim-urlbar-enter-search-mode = ابحث في { "\u2068" }{ $engine }{ "\u2069" } وحده
# Variables:
#   $host (String): الموقع الذي يفتحه الصف، مثل «example.com».
sadim-urlbar-enter-visit = افتح { "\u2068" }{ $host }{ "\u2069" }
sadim-urlbar-enter-open = افتح الصفحة
sadim-urlbar-enter-switch = انتقل إلى التبويب المفتوح
sadim-urlbar-enter-action = نفّذ الإجراء
# بعد Alt+Enter: الضغط على Enter مع Alt يفتح الصف في تبويب جديد.
sadim-urlbar-enter-newtab = تبويب جديد
# بعد المفتاحين ">" وF2: كلاهما يفتح قائمة الإجراءات.
sadim-urlbar-enter-actions = الإجراءات

## قائمة شريط العنوان: الزر في آخر بحث سابق أو صفحة زرتها
## (patches/0166-sadim-urlbar-remove-button.patch). تلميحه واسمه لقارئات الشاشة.

# على بحث سابق: يزيل البحث من سجل البحث.
sadim-urlbar-remove-search =
    .title = إزالة من سجل البحث
    .aria-label = إزالة من سجل البحث
# على صفحة زرتها: يزيل الصفحة من سجل التصفح.
sadim-urlbar-remove-page =
    .title = إزالة من سجل التصفح
    .aria-label = إزالة من سجل التصفح
