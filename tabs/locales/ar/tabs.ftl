# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# No access keys in Arabic: the underline falls on joined letters and breaks them (owner, 2026-12-13). Each
# `.accesskey` the English has stays, empty: the build drops a message whose Arabic lacks one, and the menu then
# shows the English (tests/identity/test_l10n.py).

## قائمة التبويب

sadim-tabs-context-vertical-on =
    .label = شغّل التبويبات العمودية
    .accesskey = { "" }
sadim-tabs-context-vertical-off =
    .label = أوقف التبويبات العمودية
    .accesskey = { "" }

## الإعدادات، تحت «تخطيط المتصفح»

sadim-focus-setting =
    .label = وضع التركيز
    .description = تأخذ الصفحة النافذة كلها: تختفي التبويبات ويصير شريط الأدوات سطرًا واحدًا يبقى فيه العنوان. يشغّله زر التركيز في شريط الأدوات أو Ctrl+Shift+F ويوقفه.
sadim-focus-setting-reveal-line =
    .label = أظهِر شريط الأدوات حين يبلغ المؤشر أعلى النافذة
sadim-focus-setting-reveal-edge =
    .label = أظهِر الشريط الجانبي حين يبلغ المؤشر حافة النافذة
sadim-tabs-setting-spaces-rooms =
    .label = المساحات
    .description = مجموعات منفصلة من التبويبات، لكل منها اسم ولون وأيقونة. يظهر اسم المساحة قبل تبويباتك؛ انقر عليه لتنتقل إلى مساحة أخرى أو تنشئ مساحة جديدة.

## وضع التركيز: الزر وسطر القراءة وقوائمه وتلميح الاستعمال الأول

# زر شريط الأدوات الذي يشغّل وضع التركيز؛ يخفيه وضع التركيز ويُظهر زر الخروج أدناه مكانه.
# $shortcut (String) - المفتاح الذي يشغّل وضع التركيز ويوقفه، كما تكتبه القوائم.
sadim-focus-button =
    .label = وضع التركيز
    .tooltiptext = شغّل وضع التركيز ({ $shortcut })
# $count (Number) - عدد التبويبات في هذه النافذة.
# $label (String) - العدد نفسه كما يظهر على الزر.
sadim-focus-tabs =
    .label = { $label }
    .tooltiptext =
        { $count ->
            [zero] لا تبويبات
            [one] تبويب واحد: اعرضه
            [two] تبويبان: اعرضهما
            [few] { $count } تبويبات: اعرضها
            [many] { $count } تبويبًا: اعرضها
           *[other] { $count } تبويب: اعرضها
        }
    .aria-label =
        { $count ->
            [zero] لا تبويبات
            [one] تبويب واحد: اعرضه
            [two] تبويبان: اعرضهما
            [few] { $count } تبويبات: اعرضها
            [many] { $count } تبويبًا: اعرضها
           *[other] { $count } تبويب: اعرضها
        }
# $shortcut (String) - المفتاح الذي يشغّل وضع التركيز ويوقفه، كما تكتبه القوائم.
sadim-focus-leave =
    .label = الخروج من وضع التركيز
    .tooltiptext = الخروج من وضع التركيز ({ $shortcut })
sadim-focus-menu =
    .label = وضع التركيز
    .accesskey = { "" }
# $shortcut (String) - المفتاح الذي يشغّل وضع التركيز ويوقفه، كما تكتبه القوائم.
# $layout (String) - "sidebar" حين تكون التبويبات في الشريط الجانبي، و"horizontal" حين تكون فوق العنوان.
sadim-focus-hint =
    { $layout ->
        [sidebar] وضع التركيز مُفعَّل. حرّك المؤشر إلى أعلى النافذة لترى أدواتك، أو إلى حافتها لترى تبويباتك. اضغط { $shortcut } للخروج.
       *[horizontal] وضع التركيز مُفعَّل. حرّك المؤشر إلى أعلى النافذة لترى تبويباتك وأدواتك. اضغط { $shortcut } للخروج.
    }
sadim-focus-hint-leave =
    .label = الخروج من وضع التركيز
sadim-focus-hint-close =
    .label = إغلاق
# اسم الموقع على سطر التركيز؛ النقر عليه يُظهر العنوان كاملًا محدّدًا لتحريره.
sadim-focus-host =
    .title = تحرير العنوان

## شارة المساحة: مساحة النافذة في أول صفّ التبويبات أو أعلى الشريط الجانبي

sadim-space-main-name = الرئيسية
sadim-space-chip =
    .title = المساحات
    .aria-label = المساحة: { $name }
sadim-space-chip-main =
    .title = المساحات
    .aria-label = المساحة: { sadim-space-main-name }
sadim-space-menu-main =
    .label = { sadim-space-main-name }
sadim-space-panel-list =
    .aria-label = المساحات

## حافتا اللوحتين الجانبيتين، يسحبهما المؤشر وتحرّكهما مفاتيح الأسهم

sadim-panel-splitter =
    .aria-label = تغيير حجم اللوحة الجانبية
sadim-sidebar-splitter =
    .aria-label = تغيير حجم الشريط الجانبي

sadim-spaces-new =
    .label = مساحة جديدة
    .accesskey = { "" }
sadim-spaces-new-name = مساحة جديدة
sadim-spaces-new-button =
    .aria-label = مساحة جديدة
sadim-spaces-newtab-button =
    .aria-label = تبويب جديد
sadim-spaces-failed = تعذّر على صادم تنفيذ ذلك. أعد المحاولة، أو اضبط المساحات من الحاويات في الإعدادات.
sadim-tabs-move-to-space =
    .label = نقل إلى مساحة
    .accesskey = { "" }
sadim-tabs-move-to-space-item =
    .label = { $name }

## علامات التبويب نفسه: اسم وأيقونة ولون، من القائمة التي يفتحها التبويب بالنقر بالزر الأيمن

sadim-tab-marks =
    .label = التبويب
    .accesskey = { "" }
sadim-tab-rename =
    .label = أعِد تسمية التبويب…
    .accesskey = { "" }
sadim-tab-rename-title = إعادة تسمية التبويب
sadim-tab-rename-text = اسم لهذا التبويب. اتركه فارغا للعودة إلى عنوان الصفحة.
sadim-tab-icon-menu =
    .label = الأيقونة
sadim-tab-icon-none =
    .label = بلا أيقونة
sadim-tab-icon-briefcase =
    .label = العمل
sadim-tab-icon-circle =
    .label = بسيط
sadim-tab-icon-folder =
    .label = مجلد
sadim-tab-icon-gift =
    .label = هدية
sadim-tab-icon-house =
    .label = الرئيسية
sadim-tab-icon-layers =
    .label = طبقات
sadim-tab-icon-paw-print =
    .label = الحيوانات
sadim-tab-icon-plane =
    .label = سفر
sadim-tab-icon-shopping-cart =
    .label = تسوق
sadim-tab-icon-trees =
    .label = الطبيعة
sadim-tab-icon-utensils =
    .label = طعام
sadim-tab-color-menu =
    .label = اللون
sadim-tab-color-none =
    .label = بلا لون
sadim-tab-color-blue =
    .label = أزرق
sadim-tab-color-green =
    .label = أخضر
sadim-tab-color-orange =
    .label = برتقالي
sadim-tab-color-purple =
    .label = بنفسجي
sadim-tab-color-red =
    .label = أحمر
sadim-tab-color-cyan =
    .label = سماوي
sadim-tab-color-yellow =
    .label = أصفر
sadim-tab-color-pink =
    .label = وردي
sadim-tab-color-gray =
    .label = رمادي
sadim-space-new-name = مساحة { $number }
sadim-space-menu-edit =
    .label = عدّل المساحة
    .accesskey = { "" }
sadim-space-menu-remove =
    .label = أزِل المساحة
    .accesskey = { "" }

## مجموعات التبويبات

# ثلاثة تبويبات أو أكثر من الموقع نفسه
sadim-tabs-context-group-site =
    .label =
        { $tabCount ->
            [few] اجمع { $tabCount } تبويبات من { $site }
            [many] اجمع { $tabCount } تبويبًا من { $site }
           *[other] اجمع { $tabCount } تبويب من { $site }
        }
    .accesskey = { "" }

## العرض المنقسم: زر أسفل الجانب المختار

sadim-split-close =
    .title = أغلق هذا الجانب
    .aria-label = أغلق هذا الجانب


## وصل

# زر شريط الأدوات الذي يفتح لوحة وصل إلى جانب الصفحة (SadimWaslPanel.initButton). يظهر مضغوطًا ما دامت اللوحة مفتوحة.
sadim-wasl-button =
    .label = وصل
    .tooltiptext = وصل: رسائلك إلى جانب الصفحة
