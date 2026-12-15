# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's first-run screens on about:welcome (settings/firstrun.json),
# loaded by patches/0025-firstrun-strings.patch. Written in Arabic, not
# translated from ../../../../en-US/browser/browser/sadim/firstrun.ftl. Sadim
# says «تبويب» for tab. SShield stays in Latin letters (owner, 2026-12-11).
# [CONFIRM] native review.

## On every screen

sadim-firstrun-continue = تابِع
sadim-firstrun-skip = تخطَّ
sadim-firstrun-skip-setup = تخطَّ الإعداد
sadim-firstrun-steps =
    .aria-label = الخطوة { $current } من { $total }

## Language

sadim-firstrun-welcome-title = مرحبًا بك في { -brand-short-name }
sadim-firstrun-welcome-subtitle = اختر لغة القوائم والصفحات. يمكنك تغييرها لاحقًا من الإعدادات.

## Import from another browser

sadim-firstrun-import-title = انقل إشاراتك المرجعية وكلمات السر
sadim-firstrun-import-subtitle = اختر المتصفح وما تريد نقله منه. من Arc تنتقل مساحاتك وتبويباتك المثبتة أيضًا.

## Tabs

sadim-firstrun-tabs-title = أين تريد التبويبات؟
sadim-firstrun-tabs-subtitle = يمكنك التبديل في أي وقت من قائمة التبويب أو من الإعدادات.
sadim-firstrun-tabs-top = في الأعلى
sadim-firstrun-tabs-side = في شريط جانبي مع المساحات

## SShield

sadim-firstrun-shield-title = يحظر { -brand-short-name } الإعلانات والمتتبعات بـ SShield
sadim-firstrun-shield-subtitle = ‏SShield مدمج في المتصفح ويعمل الآن، وينبّهك قبل أن يُفتح موقع خطر. اختر مقدار ما يحظره.
sadim-firstrun-shield-standard = قياسي
sadim-firstrun-shield-standard-body = الإعلانات والمتتبعات والمواقع الضارة. موصى به.
sadim-firstrun-shield-strict = صارم
sadim-firstrun-shield-strict-body = وأيضًا إشعارات ملفات تعريف الارتباط والنوافذ المنبثقة. قد تتعطل بعض المواقع.

## Default browser

sadim-firstrun-default-title = أتريد أن يكون { -brand-short-name } متصفحك المبدئي؟
sadim-firstrun-default-subtitle = ستُفتح في { -brand-short-name } الروابط التي تفتحها من التطبيقات الأخرى. لن يسألك { -brand-short-name } مرة أخرى.
sadim-firstrun-default-button = اجعله المتصفح المبدئي
sadim-firstrun-not-now = ليس الآن

## Saqr ID

sadim-firstrun-saqrid-title = سجّل الدخول إلى { -brand-short-name } بحساب Saqr ID
sadim-firstrun-saqrid-subtitle = ستستخدمه لوحة وصل ومواقع صقر تك. يُفتح تبويب في موقع Saqr ID، ويمكنك أيضًا تسجيل الدخول لاحقًا من الإعدادات.
sadim-firstrun-saqrid-button = الدخول باستخدام Saqr ID

## Ready

sadim-firstrun-ready-title = { -brand-short-name } جاهز
sadim-firstrun-ready-subtitle = لا يرسل { -brand-short-name } أي بيانات عن الاستخدام. أربعة أشياء لتجربتها:
sadim-firstrun-ready-wasl = وصل، المساعد، في الشريط الجانبي
sadim-firstrun-ready-wasl-how =
    { PLATFORM() ->
        [macos] اضغط Cmd+Option+W. لا يقرأ الصفحة إلا حين تسمح له.
       *[other] اضغط Ctrl+Alt+W. لا يقرأ الصفحة إلا حين تسمح له.
    }
sadim-firstrun-ready-nour = ابحث بنور
sadim-firstrun-ready-nour-how = اكتب في شريط العنوان. نور هو محرك البحث المبدئي.
sadim-firstrun-ready-tor = نافذة خاصة عبر تور
sadim-firstrun-ready-tor-how =
    { PLATFORM() ->
        [macos] اضغط Cmd+Option+N، أو افتحها من القائمة.
       *[other] اضغط Alt+Shift+N، أو افتحها من القائمة.
    }
sadim-firstrun-ready-actions = الإجراءات
sadim-firstrun-ready-actions-how = اضغط F2 للبحث في التبويبات والإعدادات والأدوات.
sadim-firstrun-start = ابدأ التصفح
sadim-firstrun-open-wasl = افتح وصل
