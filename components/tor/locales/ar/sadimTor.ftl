# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## النافذة الخاصة عبر تور (components/tor/). الإنجليزية: ../en-US/sadimTor.ftl.
## أسماء النقل (obfs4 وSnowflake وmeek) واللاحقة ‎.onion تبقى بالحروف اللاتينية.

## القوائم

sadim-tor-menu-new-window =
    .label = نافذة خاصة جديدة عبر تور
    .accesskey = ت
sadim-tor-appmenu-new-window =
    .label = نافذة خاصة جديدة عبر تور

## شريط أدوات نافذة تور

sadim-tor-indicator =
    .label = تور
    .tooltiptext = تصل هذه النافذة إلى المواقع عبر شبكة تور. افتح صفحة الاتصال.
sadim-tor-indicator-onion =
    .label = موقع بصلي
    .tooltiptext = هذا الموقع خدمة بصلية، فلا يغادر الاتصال شبكة تور.

## زر شريط العنوان حين يكون للموقع عنوان بصلي

sadim-tor-onion-available =
    .value = متاح بعنوان ‎.onion
    .tooltiptext = لهذا الموقع عنوان داخل شبكة تور. افتحه في نافذة خاصة عبر تور.
sadim-tor-onion-available-here =
    .value = متاح بعنوان ‎.onion
    .tooltiptext = لهذا الموقع عنوان داخل شبكة تور. افتحه في هذا التبويب.

## تنبيه حين يُفتح عنوان بصلي في نافذة عادية

sadim-tor-onion-blocked = لا تُفتح المواقع البصلية إلا في نافذة خاصة عبر تور.
sadim-tor-onion-open =
    .label = افتحه في نافذة تور
    .accesskey = ف

## about:sadim-tor

sadim-tor-page-title = نافذة خاصة عبر تور
sadim-tor-heading = نافذة خاصة عبر تور
sadim-tor-intro = تصل الصفحات في هذه النافذة إلى المواقع عبر شبكة تور، فترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك. ولا يُحفظ شيء مما تفعله هنا بعد أن تغلق كل نوافذ تور.
sadim-tor-status-starting = يجري تشغيل تور
sadim-tor-status-connecting = يجري الاتصال بشبكة تور: { $progress }٪
sadim-tor-status-connected = متصل بشبكة تور
sadim-tor-status-error = تعذّر الاتصال بشبكة تور
sadim-tor-status-stopped = تور لا يعمل
sadim-tor-warning = أبلغ تور عن مشكلة: { $warning }
sadim-tor-error-detail = التفاصيل: { $error }
sadim-tor-open-button =
    .label = افتح نافذة خاصة عبر تور
sadim-tor-main-intro = النافذة الخاصة عبر تور نافذة منفصلة، تصل إلى المواقع عبر شبكة تور، ولا تشارك نوافذك الأخرى شيئًا، ولا تحفظ شيئًا بعد إغلاقها.
sadim-tor-retry =
    .label = أعد المحاولة
sadim-tor-waiting-for = يُفتح { $host } حين يجهز الاتصال.
sadim-tor-ready = يمكنك كتابة عنوان أو البحث في شريط العنوان.

sadim-tor-bridges-group =
    .label = الجسور
    .description = إن كانت شبكة تور محجوبة حيث أنت، فقد يصل إليها جسر نيابةً عنك. وهذا الاختيار مشترك مع الإعدادات.
sadim-tor-bridges-choice =
    .aria-label = الجسور
sadim-tor-bridges-none = الاتصال المباشر
sadim-tor-bridges-obfs4 = جسور obfs4 المضمّنة
sadim-tor-bridges-snowflake = Snowflake
sadim-tor-bridges-meek = meek عبر مزوّد سحابي
sadim-tor-bridges-custom = جسور أضيفها بنفسي
sadim-tor-bridges-custom-label = أسطر الجسور، سطر لكل جسر
sadim-tor-bridges-save =
    .label = استخدم هذه الجسور
sadim-tor-bridges-saved = حُفظ الاختيار. يعيد تور الاتصال الآن.
sadim-tor-bridges-invalid =
    { $count ->
        [zero] كل الأسطر جسور صالحة.
        [one] سطر واحد ليس جسرًا فتُرك.
        [two] سطران ليسا جسرين فتُركا.
        [few] { $count } أسطر ليست جسورًا فتُركت.
        [many] { $count } سطرًا ليست جسورًا فتُركت.
       *[other] { $count } سطر ليست جسورًا فتُركت.
    }

sadim-tor-limits =
    .label = ما لا تفعله هذه النافذة
sadim-tor-limits-network = لا تُخفي عن مزوّد الشبكة أنك تستخدم تور.
sadim-tor-limits-signin = لا تمنع موقعًا من معرفة هويتك بعد أن تسجّل الدخول إليه أو تخبره بها.
sadim-tor-limits-fingerprint = تبدو مثل غيرها من نوافذ هذا النوع، لكنها لا تبدو مثل كل مستخدمي تور. ولأقوى حماية استخدم متصفحًا مبنيًا لتور وحده.
sadim-tor-limits-addons = الإضافات والمساعد في نوافذك الأخرى غير موجودة هنا.

## الإعدادات، الخصوصية والأمان

sadim-tor-settings-group =
    .label = نافذة خاصة عبر تور
    .description = نافذة منفصلة تصل إلى المواقع عبر شبكة تور ولا تحفظ شيئًا بعد إغلاقها.
sadim-tor-settings-open =
    .label = افتح نافذة خاصة عبر تور
sadim-tor-settings-missing =
    .message = لا يتضمّن هذا الإصدار تور.
sadim-tor-settings-status-off =
    .message = لا توجد نافذة تور مفتوحة.
sadim-tor-settings-status-connecting =
    .message = يجري اتصال نافذة تور: { $progress }٪
sadim-tor-settings-status-connected =
    .message = نافذة تور متصلة بشبكة تور.
sadim-tor-settings-bridges =
    .label = الجسور
    .description = استخدم جسرًا إن كانت شبكة تور محجوبة حيث أنت. يصل التغيير إلى نافذة تور المفتوحة فورًا.
sadim-tor-settings-bridges-none =
    .label = { sadim-tor-bridges-none }
sadim-tor-settings-bridges-obfs4 =
    .label = { sadim-tor-bridges-obfs4 }
sadim-tor-settings-bridges-snowflake =
    .label = { sadim-tor-bridges-snowflake }
sadim-tor-settings-bridges-meek =
    .label = { sadim-tor-bridges-meek }
sadim-tor-settings-bridges-custom =
    .label = { sadim-tor-bridges-custom }
sadim-tor-settings-custom-lines =
    .label = { sadim-tor-bridges-custom-label }
sadim-tor-settings-custom-save =
    .label = احفظ الجسور
sadim-tor-settings-onion-location =
    .label = أظهر متى يكون للموقع عنوان بصلي
    .description = يظهر زر في شريط العنوان، ولا يُفتح شيء حتى تضغطه.
