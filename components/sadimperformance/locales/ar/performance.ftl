# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# نصوص موفِّر الذاكرة وموفِّر الطاقة وموفِّر البيانات في سديم. الإنجليزية: ../en-US/performance.ftl.
# عربية مكتوبة مباشرة، ويُسمّى «Tab» «تبويبًا» كما في بقية سديم.

## موفِّر الذاكرة

sadim-memory-saver =
    .label = فرِّغ من الذاكرة التبويبات التي لم تستعملها منذ مدة
    .description = يُحرِّر التبويب المُفرَّغ الذاكرة التي يشغلها، ويبقى في مكانه بعنوانه وموضع التمرير فيه. اختره ليُحمَّل من جديد.

sadim-memory-saver-timeout =
    .label = فرِّغ التبويب بعد

sadim-memory-saver-timeout-15 =
    .label = ربع ساعة
sadim-memory-saver-timeout-30 =
    .label = نصف ساعة
sadim-memory-saver-timeout-60 =
    .label = ساعة
sadim-memory-saver-timeout-120 =
    .label = ساعتين
sadim-memory-saver-timeout-240 =
    .label = أربع ساعات
sadim-memory-saver-timeout-360 =
    .label = ست ساعات
sadim-memory-saver-timeout-720 =
    .label = اثنتي عشرة ساعة

# المتغيرات:
#   $count (عدد) - عدد المواقع في القائمة
sadim-memory-saver-exceptions =
    .label = مواقع تبقى نشطة
    .description =
        { $count ->
            [zero] لا مواقع بعد
            [one] موقع واحد
            [two] موقعان
            [few] { $count } مواقع
            [many] { $count } موقعًا
           *[other] { $count } موقع
        }

sadim-memory-saver-exceptions-window =
    .title = مواقع تبقى نشطة
sadim-memory-saver-exceptions-desc = لا تُفرَّغ تبويبات هذه المواقع من الذاكرة أبدًا. وتبقى نشطةً كذلك التبويبات المُثبَّتة، والتي تُشغِّل صوتًا، أو تستعمل الكاميرا أو الميكروفون، أو يُسمح لموقعها بإظهار التنبيهات.

# يسمعها مستعمل قارئ الشاشة على تبويب مُفرَّغ، فرَّغه سديم أو المستعمل.
sadim-tab-unloaded = مُفرَّغ من الذاكرة

## موفِّر الطاقة

sadim-energy-saver =
    .label = وفِّر الطاقة عند العمل على البطارية
    .description = يخفض معدل الإطارات إلى 30 في الثانية، ويُبطئ المؤقِّتات في التبويبات الخلفية، ويوقف حركة النافذة.

sadim-energy-saver-mode =
    .aria-label = متى تُوفَّر الطاقة

# المتغيرات:
#   $percent (عدد) - شحن البطارية من 0 إلى 100
sadim-energy-saver-mode-low-battery =
    .label = عندما يكون شحن البطارية { $percent }٪ أو أقل
sadim-energy-saver-mode-unplugged =
    .label = كلما فُصل الحاسوب عن الكهرباء

# المتغيرات:
#   $percent (عدد) - شحن البطارية من 0 إلى 100
sadim-energy-saver-status-on =
    .label = يوفِّر الطاقة الآن: البطارية عند { $percent }٪ ولا تُشحن.
sadim-energy-saver-status-plugged-in =
    .label = لا يوفِّر الطاقة الآن: الحاسوب موصول بالكهرباء.
# المتغيرات:
#   $percent (عدد) - شحن البطارية من 0 إلى 100
#   $threshold (عدد) - الشحن الذي يبدأ عنده التوفير
sadim-energy-saver-status-waiting =
    .label = لا يوفِّر الطاقة الآن، وسيبدأ عندما يصل شحن البطارية إلى { $threshold }٪.

## موفِّر البيانات

sadim-data-saver =
    .label = استخدم بيانات أقل
    .description = لا تبدأ مقاطع الفيديو والأصوات حتى تشغّلها، وتتحرك الصور المتحركة مرة واحدة، ولا يُنزَّل شيء ولا يُتصل بموقع قبل أن تفتحه. وتُفتح الصفحات وصورها كالمعتاد.
