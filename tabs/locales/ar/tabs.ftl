# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## قائمة التبويب

sadim-tabs-context-vertical-on =
    .label = شغّل التبويبات العمودية
    .accesskey = ع
sadim-tabs-context-vertical-off =
    .label = أوقف التبويبات العمودية
    .accesskey = ع

## الإعدادات، تحت «تخطيط المتصفح»؛ تظهر مع التبويبات العمودية فقط

sadim-tabs-setting-address =
    .label = شريط العنوان أعلى الشريط الجانبي
sadim-tabs-setting-compact =
    .label = الوضع المضغوط
    .description = يختفي الشريط الجانبي ويعود حين يصل المؤشر إلى حافة النافذة، أو بالضغط على Ctrl+Alt+C.
sadim-tabs-setting-spaces =
    .label = المساحات
    .description = مجموعات منفصلة من التبويبات، لكل منها اسم ولون وأيقونة، أسفل الشريط الجانبي.

## مبدّل المساحات أسفل الشريط الجانبي

sadim-spaces-toolbar =
    .aria-label = المساحات
sadim-space-main =
    .title = الرئيسية
    .aria-label = الرئيسية
sadim-space-button =
    .title = { $name }
    .aria-label = { $name }
sadim-spaces-add =
    .title = مساحة جديدة
    .aria-label = مساحة جديدة
sadim-space-new-name = مساحة { $number }
sadim-space-menu-edit =
    .label = عدّل المساحة
    .accesskey = ع
sadim-space-menu-remove =
    .label = أزِل المساحة
    .accesskey = ز

## مجموعات التبويبات

# ثلاثة تبويبات أو أكثر من الموقع نفسه
sadim-tabs-context-group-site =
    .label =
        { $tabCount ->
            [few] اجمع { $tabCount } تبويبات من { $site }
            [many] اجمع { $tabCount } تبويبًا من { $site }
           *[other] اجمع { $tabCount } تبويب من { $site }
        }
    .accesskey = ج

## العرض المنقسم: زر أسفل الجانب المختار

sadim-split-close =
    .title = أغلق هذا الجانب
    .aria-label = أغلق هذا الجانب
