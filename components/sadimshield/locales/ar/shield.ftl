# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# SShield، أداة الحظر في سديم. scripts/apply.sh installs this file as
# browser/sadim/shield.ftl in the Arabic l10n checkout. Written in Arabic, not
# translated; [CONFIRM] native review. One word for tracking: «التتبع».
# Trackers are «المتتبعات», one «متتبع», and block is «يحظر» with its forms
# «حظر», «محظور», «احظر» (owner, 2026-12-15).

# The feature's name stays the Latin "SShield" with no Arabic translation
# (owner, 2026-12-11), between first-strong and pop isolates (U+2068, U+2069)
# so it reads left to right inside Arabic text; Gecko adds no isolates itself
# (intl.l10n.enable-bidi-marks is off). [CONFIRM] the Arabic form with the owner.
-sshield-brand = { "\u2068" }SShield{ "\u2069" }

## Site panel

sadim-shield-header = { -sshield-brand }

sadim-shield-site-on =
    .label = { -sshield-brand } في هذا الموقع
    .description = يحظر الإعلانات والمتتبعات والمواقع الضارة.
sadim-shield-site-on-strict =
    .label = { -sshield-brand } في هذا الموقع
    .description = صارم: يخفي أيضًا إشعارات ملفات تعريف الارتباط والنوافذ المنبثقة. قد تتعطل بعض المواقع.
sadim-shield-site-off =
    .label = { -sshield-brand } في هذا الموقع
    .description = متوقف. تُحمَّل إعلانات هذا الموقع والمتتبعات فيه.

# Variables:
#   $time (number) - When SShield turns back on, as a time of day
sadim-shield-paused-until = متوقف حتى { DATETIME($time, hour: "numeric", minute: "numeric") }.
sadim-shield-off-here = متوقف في هذا الموقع حتى تعيد تشغيله.
sadim-shield-off-everywhere = { -sshield-brand } متوقف من الإعدادات.
sadim-shield-no-lists = لا قوائم لدى { -sshield-brand } بعد. سيُنزّلها بعد قليل من تشغيل { -brand-short-name }.
# The protection area's status line: everything SShield stopped on the page,
# the number on its button. No plural forms, since $count comes formatted.
# Variables:
#   $count (string) - The total, already in the reader's digits (content/panel.js)
sadim-shield-blocked = المحظور في هذه الصفحة: { $count }
sadim-shield-nothing = لم يُحظر شيء في هذه الصفحة.
sadim-shield-save-error = تعذّر الحفظ. حاول مرة أخرى.
# Under the counts: addresses SShield cleaned of tracking parameters on the
# page. Cleaning is not blocking, so it is not in the status line's count.
# Variables:
#   $count (string) - How many, already in the reader's digits (content/panel.js)
sadim-shield-cleaned = عناوين نُظِّفت من التتبع: { $count }

sadim-shield-category-ads = الإعلانات
sadim-shield-category-trackers = المتتبعات
sadim-shield-category-harmful = المواقع الضارة
sadim-shield-category-annoyances = المزعجات
sadim-shield-category-fixes = إصلاحات المواقع
sadim-shield-category-dangerous = المواقع الخطرة

# Variables:
#   $count (string) - How many requests SShield stopped in one category, already
#   in the reader's digits (content/panel.js)
sadim-shield-count = { $count }

sadim-shield-hosts =
    .aria-label = المواقع المحظورة في هذه الصفحة

sadim-shield-keep-off =
    .label = أبقِ { -sshield-brand } متوقفًا في هذا الموقع
# Brings back the elements the person hid on this site with "Hide this element".
# Variables:
#   $count (string) - How many, already in the reader's digits (content/panel.js)
sadim-shield-show-hidden =
    .label = أظهِر العناصر المخفية ({ $count })
sadim-shield-settings =
    .label = إعدادات { -sshield-brand }

## The bar after SShield is turned off on a site

sadim-shield-working = هل يعمل الموقع الآن؟
sadim-shield-working-yes =
    .label = نعم
    .accesskey = ن
sadim-shield-working-no =
    .label = لا، أعد تشغيل { -sshield-brand }
    .accesskey = ل

## Settings, Privacy and Security

sadim-shield-group =
    .label = { -sshield-brand }
    .description = يحظر الإعلانات والمتتبعات والمواقع الضارة قبل تحميلها. تتحدّث قوائمه وحدها دون إعادة التشغيل.

sadim-shield-enabled =
    .label = احظر الإعلانات والمتتبعات والمواقع الضارة

sadim-shield-level =
    .label = المستوى
sadim-shield-level-standard =
    .label = قياسي
    .description = موصى به. يحظر الإعلانات والمتتبعات والمواقع الضارة.
sadim-shield-level-strict =
    .label = صارم
    .description = يخفي أيضًا إشعارات ملفات تعريف الارتباط والنوافذ المنبثقة وغيرها من المزعجات. قد تتعطل بعض المواقع.

# Variables:
#   $date (number) - When the lists in use were published
#   $lists (number) - How many lists are in use
sadim-shield-status-current =
    .label = قوائم بتاريخ { DATETIME($date, dateStyle: "medium") }
    .description =
        { $lists ->
            [zero] لا قوائم مستخدمة
            [one] قائمة واحدة مستخدمة
            [two] قائمتان مستخدمتان
            [few] { $lists } قوائم مستخدمة
            [many] { $lists } قائمة مستخدمة
           *[other] { $lists } قائمة مستخدمة
        }
sadim-shield-status-stale =
    .label = قوائم بتاريخ { DATETIME($date, dateStyle: "medium") }
    .description = فشل آخر تحقق. يواصل { -sshield-brand } العمل بهذه القوائم.
sadim-shield-status-expired =
    .label = قوائم بتاريخ { DATETIME($date, dateStyle: "medium") }
    .description = هذه القوائم قديمة. يواصل { -sshield-brand } العمل بها حتى تصل قوائم جديدة.

# Variables:
#   $date (number) - When the lists in use were published
#   $lists (number) - How many lists are in use
#   $names (string) - The lists this update leaves out, joined the reader's way
sadim-shield-status-missing =
    .label = قوائم بتاريخ { DATETIME($date, dateStyle: "medium") }
    .description =
        { $lists ->
            [zero] لا قوائم مستخدمة. المفقود من هذا التحديث: ⁨{ $names }⁩.
            [one] قائمة واحدة مستخدمة. المفقود من هذا التحديث: ⁨{ $names }⁩.
            [two] قائمتان مستخدمتان. المفقود من هذا التحديث: ⁨{ $names }⁩.
            [few] { $lists } قوائم مستخدمة. المفقود من هذا التحديث: ⁨{ $names }⁩.
            [many] { $lists } قائمة مستخدمة. المفقود من هذا التحديث: ⁨{ $names }⁩.
           *[other] { $lists } قائمة مستخدمة. المفقود من هذا التحديث: ⁨{ $names }⁩.
        }
sadim-shield-status-none =
    .label = لا قوائم بعد
    .description = سيُنزّلها { -sshield-brand } بعد قليل من تشغيل { -brand-short-name }.
sadim-shield-status-failed =
    .label = لا قوائم بعد
    .description = تعذّر التنزيل. سيحاول { -sshield-brand } مرة أخرى.
sadim-shield-status-off =
    .label = { -sshield-brand } متوقف
sadim-shield-status-checking =
    .label = جارٍ البحث عن قوائم جديدة

sadim-shield-check-now =
    .label = تحقّق الآن

# Variables:
#   $count (number) - How many sites are on the list
sadim-shield-exceptions =
    .label = المواقع التي أوقفت فيها { -sshield-brand }
    .description =
        { $count ->
            [0] لا مواقع بعد
            [one] موقع واحد
            [two] موقعان
            [few] { $count } مواقع
            [many] { $count } موقعًا
           *[other] { $count } موقع
        }

sadim-shield-exceptions-window =
    .title = المواقع التي أوقفت فيها { -sshield-brand }
sadim-shield-exceptions-desc = لا يحظر { -sshield-brand } شيئًا في هذه المواقع. تبقى المواقع التي أوقفته فيها لساعة في القائمة حتى تنتهي الساعة.

## المواقع الخطرة (docs/SHIELD.md section 12): مفتاح الإعدادات، وكلمات صفحة
## التحذير لصفحة في قوائم SShield للمواقع الخطرة
## (patches/0163-sadim-dangerous-page.patch). [CONFIRM] native review of the Arabic.

sadim-shield-dangerous =
    .label = نبّهني إلى المواقع الخطرة
    .description = قبل أن تُفتح صفحة من قائمة { -sshield-brand } لمواقع التصيّد، تسألك صفحة تحذير أولًا. تأتي القائمة من بلاغات عامة، ويُتحقّق منها على هذا الجهاز، وقد تفوتها مواقع جديدة.

sadim-shield-dangerous-page-title = أمامك موقع خطِر
sadim-shield-dangerous-page-short-desc = أوقف { -brand-short-name } هذه الصفحة لأن بلاغات وصفتها بأنها موقع تصيّد: موقع يتظاهر بأنه مصرف أو متجر أو حساب تستعمله، ليأخذ كلمات السر أو أرقام البطاقات.

# Variables:
#   $sitename (string) - The blocked site's host, for example example.com
sadim-shield-dangerous-page-details = <span data-l10n-name='sitename'>{ $sitename }</span> في قائمة { -sshield-brand } للمواقع الخطرة. تأتي القائمة من بلاغات عامة، فقد تخطئ، وقد تفوتها مواقع جديدة. <a data-l10n-name='report_detection'>هذا الموقع آمن: أبلغ عن خطأ</a>. أو <a data-l10n-name='ignore_warning_link'>تابع على أي حال</a>، ولن يحذّرك { -brand-short-name } من هذا الموقع مرة أخرى حتى يُعاد تشغيله.
# Variables:
#   $sitename (string) - The blocked site's host, for example example.com
sadim-shield-dangerous-page-details-no-override = <span data-l10n-name='sitename'>{ $sitename }</span> في قائمة { -sshield-brand } للمواقع الخطرة. تأتي القائمة من بلاغات عامة، فقد تخطئ، وقد تفوتها مواقع جديدة. <a data-l10n-name='report_detection'>هذا الموقع آمن: أبلغ عن خطأ</a>.
sadim-shield-dangerous-page-learn-more = القائمة هي { "\u2068" }Phishing.Database{ "\u2069" }، ويتحقّق منها { -brand-short-name } على هذا الجهاز: لا تُرسَل العناوين التي تفتحها إلى أي مكان لفحصها. <a data-l10n-name='learn_more_link'>عن القائمة</a>

## صفحات تسجيل الدخول المقلِّدة (docs/SHIELD.md section 12.7): مفتاح الإعدادات
## والشريط الذي يظهر فوق صفحة تطلب كلمة سر أو رقم بطاقة على عنوان يقلّد علامة
## معروفة. يجري الفحص على هذا الجهاز.

sadim-shield-lookalike =
    .label = نبّهني إلى صفحات تسجيل الدخول المقلِّدة
    .description = عندما تطلب صفحة كلمة سر أو رقم بطاقة على عنوان يقلّد مصرفًا أو خدمة أو متجرًا معروفًا، يعرض { -sshield-brand } شريطًا أولًا. يجري الفحص على هذا الجهاز من قائمة تأتي مع { -brand-short-name }: لا يُرسَل شيء إلى أي مكان. وقد يخطئ، وقد تفوته مقلِّدات.

# Variables:
#   $brand (string) - The brand the address imitates, for example PayPal
#   $domain (string) - The page's own host, for example paypa1.com
sadim-shield-lookalike-bar = العنوان { "\u2068" }{ $domain }{ "\u2069" } ليس عنوانًا لـ{ "\u2068" }{ $brand }{ "\u2069" } لكنه يشبهه، وتطلب هذه الصفحة كلمة سر أو رقم بطاقة. تحقّق من العنوان قبل أن تكتب أي شيء.
sadim-shield-lookalike-back =
    .label = رجوع
    .accesskey = ر
sadim-shield-lookalike-trust =
    .label = أثق بهذا الموقع
    .accesskey = ث

# The page's context menu: hide the element under the pointer on this site from now on.
sadim-shield-hide-element =
    .label = أخفِ هذا العنصر
    .accesskey = خ
## Clear browsing data and the clear history when closed settings (patches/0168)

sadim-shield-sanitize-count =
    .label = عدد ما أوقفه { -sshield-brand }
sadim-shield-sanitize-count-description = الرقم في بطاقة { -sshield-brand } في التبويب الجديد، محفوظ على هذا الجهاز فقط

## تمويه البصمة الرقمية (docs/SHIELD.md section 13): مفتاح الإعدادات، متوقف
## افتراضيًا، ومفتاحه لموقع واحد في لوحة الموقع. «البصمة الرقمية» كما في
## إعدادات سديم. [CONFIRM] native review.

sadim-shield-fingerprinting =
    .label = تمويه البصمة الرقمية
    .description = تحصل المواقع والمتتبعات على تفاصيل وهمية عن الشاشة والنافذة وبطاقة الرسوميات والخطوط والمعالج، فيصعب عليها التعرّف على هذا الجهاز من موقع إلى آخر. ولا يغيّر نوع جهازك، هاتفًا كان أو حاسوبًا، ولا لغتك ولا منطقتك الزمنية ولا بلدك. وإن لم يعمل موقع، فيمكنك إيقافه لذلك الموقع من شريط العنوان.
sadim-shield-fingerprinting-site =
    .label = تمويه البصمة الرقمية في هذا الموقع
    .description = يحصل هذا الموقع على تفاصيل وهمية عن جهازك.
sadim-shield-fingerprinting-site-off =
    .label = تمويه البصمة الرقمية في هذا الموقع
    .description = متوقف في هذا الموقع حتى تعيد تشغيله.

## نافذة تور تقاوم البصمة بنفسها، فلا ينطبق التمويه فيها
## (SadimShieldFingerprinting.sys.mjs، TOR_PREF): تقول لوحة الموقع ذلك بدل أن
## تقول إن الموقع مشمول، أو تعرض مفتاحًا لا يغيّر شيئًا.

sadim-shield-fingerprinting-tor =
    .label = تمويه البصمة الرقمية في نوافذ تور
    .description = متوقف هنا: نافذة تور تجعل كل النوافذ متشابهة أمام المواقع التي تزورها، فلا ينطبق هذا المفتاح فيها.

# The shield panel's own rows (owner, 2026-12-21).
sadim-shield-advanced =
    .label = خيارات متقدمة
# The last line of the shield panel: what to do when a site breaks with the shield up.
sadim-shield-broken-hint = لو الموقع باين إنه باظ، أوقف { -sshield-brand } عليه. ساعتها الإعلانات والمتتبعات فيه هتتحمّل.
sadim-shield-popup-close =
    .aria-label = إغلاق

# تظهر بدل «متوقف» حين يعمل حاجب آخر: القارئ لم يوقف سديم، وحاجبان في الصفحة
# نفسها يكسر كلٌّ منهما الآخر.
sadim-shield-status-stood-down = متوقف ما دام { $name } مفعّلًا. حاجبان في الصفحة نفسها يكسر كلٌّ منهما الآخر.
