# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## النافذة الخاصة عبر تور (components/tor/). الإنجليزية: ../en-US/sadimTor.ftl.
## أسماء النقل (obfs4 وSnowflake وmeek) واللاحقة ‎.onion تبقى بالحروف اللاتينية.

## القوائم

sadim-tor-menu-new-window =
    .label = نافذة خاصة جديدة عبر تور
    .accesskey = ت
# المربع الرابع في القائمة الرئيسية بجانب تبويب جديد ونافذة جديدة ونافذة خاصة.
sadim-tor-appmenu-new-window =
    .label = نافذة تور

## مؤشر نافذة تور قبل شريط العنوان

sadim-tor-indicator =
    .label = تور
    .tooltiptext = تصل هذه النافذة إلى المواقع عبر شبكة تور. اعرض حالة الاتصال ودائرة هذا الموقع.
sadim-tor-indicator-connecting =
    .label = يجري الاتصال
    .tooltiptext = تتصل هذه النافذة بشبكة تور الآن، وتنتظر الصفحات حتى يجهز الاتصال.
sadim-tor-indicator-offline =
    .label = غير متصل
    .tooltiptext = هذه النافذة غير متصلة بشبكة تور، فلا تُحمَّل الصفحات. اعرض ما يمكنك فعله.
sadim-tor-indicator-onion =
    .label = موقع بصلي
    .tooltiptext = هذا الموقع خدمة بصلية، فلا يغادر الاتصال شبكة تور.

## لوحة المؤشر. ‏$site اسم موقع، و‏$bridge نوع الجسر (obfs4 أو Snowflake أو meek).

sadim-tor-panel-connected = متصل بشبكة تور
sadim-tor-panel-connecting = يجري الاتصال بشبكة تور
sadim-tor-panel-offline = غير متصل بشبكة تور
sadim-tor-panel-direct = ترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك.
sadim-tor-panel-via-bridge = عبر جسر { $bridge }. ترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك.
sadim-tor-panel-via-custom = عبر الجسور التي أضفتها. ترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك.
sadim-tor-panel-offline-detail = لا تُحمَّل الصفحات في هذه النافذة حتى يجهز الاتصال.
sadim-tor-circuit-heading = دائرة { $site }
sadim-tor-circuit-heading-page = الدائرة
sadim-tor-circuit-none = هذه الصفحة جزء من سديم ولا تستخدم الشبكة.
sadim-tor-circuit-wait = تظهر الدائرة بعد أن يُحمَّل هذا الموقع عبر تور.
sadim-tor-hop-device = هذا الجهاز
sadim-tor-hop-bridge = الجسر
sadim-tor-hop-entry = مُرحِّل الدخول
sadim-tor-hop-middle = المُرحِّل الأوسط
sadim-tor-hop-exit = مُرحِّل الخروج
sadim-tor-hop-relay = مُرحِّل
sadim-tor-circuit-exit-note = يرى { $site } عنوان مُرحِّل الخروج، ولكل موقع آخر دائرته الخاصة.
sadim-tor-circuit-onion-note = يبقى الاتصال بـ { $site } داخل شبكة تور، وهو معمّى من طرفه إلى طرفه.
sadim-tor-new-circuit =
    .label = دائرة جديدة لهذا الموقع
sadim-tor-open-settings =
    .label = الاتصال والأمان

## زر شريط العنوان حين يكون للموقع عنوان بصلي

sadim-tor-onion-available =
    .value = متاح بعنوان ‎.onion
    .tooltiptext = لهذا الموقع عنوان داخل شبكة تور. افتحه في نافذة خاصة عبر تور.
sadim-tor-onion-available-here =
    .value = متاح بعنوان ‎.onion
    .tooltiptext = لهذا الموقع عنوان داخل شبكة تور. افتحه في هذا التبويب.

## about:sadim-tor

sadim-tor-page-title = نافذة خاصة عبر تور
sadim-tor-heading = نافذة خاصة عبر تور
sadim-tor-intro = تصل الصفحات في هذه النافذة إلى المواقع عبر شبكة تور، فترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك. ولا يُحفظ شيء مما تفعله هنا بعد أن تغلق كل نوافذ تور.
sadim-tor-main-intro = النافذة الخاصة عبر تور نافذة منفصلة، تصل إلى المواقع عبر شبكة تور، ولا تشارك نوافذك الأخرى شيئًا، ولا تحفظ شيئًا بعد إغلاقها.
sadim-tor-error-detail = التفاصيل: { $error }
sadim-tor-waiting-for = يُفتح { $host } حين يجهز الاتصال.

## عنوان بصلي فُتح في نافذة عادية

sadim-tor-onion-page-heading = هذا موقع بصلي
sadim-tor-onion-page-text = المواقع البصلية داخل شبكة تور، ولا تُفتح إلا في نافذة خاصة عبر تور. ولم يُرسَل شيء إلى هذا العنوان.
sadim-tor-onion-page-open =
    .label = افتحه في نافذة خاصة عبر تور

## الاتصال. ‏$progress عدد من 0 إلى 100.

sadim-tor-connect-button =
    .label = اتصل
sadim-tor-try-bridges =
    .label = جرّب جسرًا
sadim-tor-retry =
    .label = أعد المحاولة
sadim-tor-open-advanced =
    .label = اختر جسرًا
sadim-tor-new-identity-button =
    .label = هوية جديدة
sadim-tor-new-identity-confirm = تُغلق الهوية الجديدة كل نوافذ تور وتبويباتها، وتمحو ما حفظته هذه الجلسة: ملفات تعريف الارتباط وبيانات المواقع والذاكرة المؤقتة والتبويبات المغلقة. ثم تصل إلى المواقع عبر دوائر جديدة.
sadim-tor-new-identity-go =
    .label = أغلق التبويبات وابدأ من جديد
sadim-tor-cancel =
    .label = ألغِ
sadim-tor-auto-bridges =
    .label = جرّب الجسور المضمّنة من الآن دون أن تسألني

sadim-tor-state-starting = يجري تشغيل تور
sadim-tor-state-connecting = يجري الاتصال بشبكة تور
sadim-tor-state-trying = تجري تجربة جسر { $bridge }
sadim-tor-state-connected = متصل بشبكة تور
sadim-tor-state-blocked = يبدو أن تور محظور على هذه الشبكة
sadim-tor-state-clock = يبدو أن ساعة جهازك غير مضبوطة
sadim-tor-state-bridges-failed = لم ينجح أي جسر من الجسور المضمّنة
sadim-tor-state-bridge-failed = لم يتصل الجسر
sadim-tor-state-error = تعذّر الاتصال بشبكة تور
sadim-tor-state-stopped = تور لا يعمل
sadim-tor-state-ready = جاهز للاتصال

sadim-tor-step-start = يجري البدء: { $progress }٪
sadim-tor-step-relay = يجري الوصول إلى مُرحِّل تور: { $progress }٪
sadim-tor-step-directory = يجري جلب قائمة المُرحِّلات: { $progress }٪
sadim-tor-step-circuit = يجري بناء دائرة: { $progress }٪

sadim-tor-detail-starting = لا يُحمَّل شيء حتى يجهز الاتصال.
sadim-tor-detail-connected = ترى المواقع عنوان أحد مُرحِّلات تور لا عنوانك.
sadim-tor-detail-connected-found = يبدو أن هذه الشبكة تحظر تور، فاتصل سديم عبر جسر { $bridge }، وستستخدمه نافذة تور التالية أيضًا.
sadim-tor-detail-connected-custom = متصل عبر الجسور التي أضفتها.
sadim-tor-detail-connected-bridge = متصل عبر جسر { $bridge }.
sadim-tor-detail-blocked = لم يتمكن سديم من الوصول إلى مُرحِّل تور خلال ٣٠ ثانية. تحظر بعض الشبكات والبلدان تور. والجسر مُرحِّل غير مُعلن يمكنه أن ينفذ من الحظر.
sadim-tor-detail-clock = يحتاج تور إلى التاريخ والوقت الصحيحين ليتصل. اضبط ساعة جهازك ثم أعد المحاولة.
sadim-tor-detail-bridges-failed = جرّب سديم obfs4 وSnowflake وmeek. يمكنك الحصول على جسور أخرى من bridges.torproject.org وإضافتها في إعدادات الاتصال.
sadim-tor-detail-bridge-failed = لم يصل الجسر الذي اخترته إلى شبكة تور. أعد المحاولة أو اختر جسرًا آخر.
sadim-tor-detail-transport = لم يبدأ الجزء الذي ينقل حركة الجسور في سديم. اختر نوعًا آخر من الجسور.
sadim-tor-detail-error = التفاصيل: { $error }
sadim-tor-detail-status-unavailable = تعذّر الوصول إلى واجهة التحكم في تور. قد تكون نافذة تور قيد التشغيل، أو قد يحتاج اتصالها إلى عناية.
sadim-tor-detail-stopped = أغلق هذه النافذة وافتح نافذة خاصة جديدة عبر تور لتشغيله من جديد.
sadim-tor-detail-ready = يفتح زر الاتصال نافذة خاصة عبر تور ويشغّل تور لها.

## لغة الصفحات، تُسأل مرة واحدة حين لا تكون الواجهة بالإنجليزية

sadim-tor-language-heading = بأي لغة تعرض لك المواقع صفحاتها؟
sadim-tor-language-text = قلّة من مستخدمي تور يطلبون الصفحات بلغتك، فطلبها يخبر الموقع عنك أكثر. وإلى أن تختار، تطلب هذه النافذة من المواقع صفحاتها بالإنجليزية.
sadim-tor-language-english =
    .label = صفحات بالإنجليزية
sadim-tor-language-own =
    .label = صفحات بلغتي

## الأمان

sadim-tor-security-group =
    .label = مستوى الأمان
    .description = تُعطّل المستويات الأعلى أجزاء الويب التي تستغلها معظم الهجمات، وقد لا تعمل بعض المواقع كما ينبغي.
sadim-tor-security-choice =
    .aria-label = مستوى الأمان
sadim-tor-security-standard =
    .label = عادي
    .description = لا يُعطَّل شيء إضافي.
sadim-tor-security-safer =
    .label = أكثر أمانًا
    .description = يُعطّل المُصرِّفات التي تُسرّع النصوص البرمجية وWebAssembly ولغة ترميز الرياضيات وبعض ميزات الخطوط. ولا يبدأ الصوت والفيديو حتى تضغط زر التشغيل. تبقى جافاسكربت مفعّلة على كل المواقع.
sadim-tor-security-safest =
    .label = الأكثر أمانًا
    .description = كل ما في «أكثر أمانًا»، مع تعطيل النصوص البرمجية وصور SVG وخطوط المواقع. ستبدو مواقع كثيرة بسيطة أو تتوقف عن العمل.
sadim-tor-security-note = أعد تحميل الصفحات المفتوحة لتأخذ بالمستوى الجديد. وبعض التغييرات لا يصل إلا إلى نافذة تور التالية.
sadim-tor-security-note-main = تحتفظ نافذة تور المفتوحة بمستواها، وتبدأ النافذة التالية بالمستوى الجديد.

sadim-tor-page-language =
    .label = لغة الصفحات التي تعرضها المواقع
sadim-tor-page-language-english =
    .label = الإنجليزية
sadim-tor-page-language-own =
    .label = لغتي

## إعدادات الاتصال: الجسور

sadim-tor-advanced =
    .heading = إعدادات الاتصال
sadim-tor-bridges-group =
    .label = الجسور
    .description = إن كانت شبكة تور محظورة حيث أنت، فقد يصل إليها جسر نيابةً عنك. وهذا الاختيار مشترك مع الإعدادات.
sadim-tor-bridges-choice =
    .aria-label = الجسور
sadim-tor-bridges-none = تلقائي
sadim-tor-bridges-obfs4 = جسور obfs4 المضمّنة
sadim-tor-bridges-snowflake = Snowflake
sadim-tor-bridges-meek = meek
sadim-tor-bridges-custom = جسور أضيفها بنفسي
sadim-tor-bridges-custom-label = أسطر الجسور، سطر لكل جسر
sadim-tor-bridges-save =
    .label = استخدم هذه الجسور
sadim-tor-bridges-saved = حُفظ الاختيار. يعيد تور الاتصال الآن.
sadim-tor-bridges-saved-main = حُفظ الاختيار. ستعيد نافذة تور المفتوحة الاتصال به.
sadim-tor-bridges-invalid =
    { $count ->
        [zero] كل الأسطر جسور صالحة.
        [one] سطر واحد ليس جسرًا فتُرك.
        [two] سطران ليسا جسرين فتُركا.
        [few] { $count } أسطر ليست جسورًا فتُركت.
        [many] { $count } سطرًا ليست جسورًا فتُركت.
       *[other] { $count } سطر ليست جسورًا فتُركت.
    }

## ما تفعله النافذة وما لا تفعله

sadim-tor-does = ما تفعله هذه النافذة
sadim-tor-does-circuits = لكل موقع دائرة تور خاصة به، فلا يستطيع موقع أن يربط زيارتك له بزيارتك لموقع آخر.
sadim-tor-does-names = تُطلب عناوين المواقع عبر تور، لا عبر شبكتك أبدًا.
sadim-tor-does-https = تُحمَّل الصفحات عبر HTTPS، وتسألك النافذة قبل أن تفتح صفحة غير معمّاة.
sadim-tor-does-size = تلتزم مساحة الصفحة ببضعة مقاسات شائعة، فتكشف شاشتك للمواقع أقل.
sadim-tor-does-forget = تزول ملفات تعريف الارتباط والتاريخ وقائمة التنزيلات حين تُغلق آخر نافذة تور.
sadim-tor-limits-heading = ما لا تفعله هذه النافذة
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
sadim-tor-settings-status-unavailable =
    .message = تعذّر الوصول إلى واجهة التحكم في تور. قد تكون نافذة تور قيد التشغيل، أو قد يحتاج اتصالها إلى عناية.
sadim-tor-settings-status-connecting =
    .message = يجري اتصال نافذة تور: { $progress }٪
sadim-tor-settings-status-connected =
    .message = نافذة تور متصلة بشبكة تور.
sadim-tor-settings-security =
    .label = مستوى الأمان
    .description = تحتفظ نافذة تور المفتوحة بمستواها، وتبدأ النافذة التالية بالمستوى الجديد.
sadim-tor-settings-security-standard =
    .label = { sadim-tor-security-standard.label }
    .description = { sadim-tor-security-standard.description }
sadim-tor-settings-security-safer =
    .label = { sadim-tor-security-safer.label }
    .description = { sadim-tor-security-safer.description }
sadim-tor-settings-security-safest =
    .label = { sadim-tor-security-safest.label }
    .description = { sadim-tor-security-safest.description }
sadim-tor-settings-bridges =
    .label = الجسور
    .description = استخدم جسرًا إن كانت شبكة تور محظورة حيث أنت. يصل التغيير إلى نافذة تور المفتوحة فورًا.
sadim-tor-settings-bridges-none =
    .label = { sadim-tor-bridges-none }
    .description = اتصال مباشر. وإن كانت شبكة تور محظورة، يمكن لسديم أن يجرّب الجسور المضمّنة واحدًا تلو الآخر.
sadim-tor-settings-auto-bridges =
    .label = { sadim-tor-auto-bridges.label }
sadim-tor-settings-bridges-obfs4 =
    .label = { sadim-tor-bridges-obfs4 }
    .description = يجعل حركة تور تبدو بيانات عشوائية.
sadim-tor-settings-bridges-snowflake =
    .label = { sadim-tor-bridges-snowflake }
    .description = يمرّ عبر متصفحات متطوعين، ويبدو كأنه مكالمة فيديو.
sadim-tor-settings-bridges-meek =
    .label = { sadim-tor-bridges-meek }
    .description = يبدو كأنه زيارة لخدمة سحابية كبيرة، وهو أبطأ من غيره.
sadim-tor-settings-bridges-custom =
    .label = { sadim-tor-bridges-custom }
    .description = أسطر جسور من شخص تثق به أو من bridges.torproject.org.
sadim-tor-settings-custom-lines =
    .label = { sadim-tor-bridges-custom-label }
sadim-tor-settings-custom-save =
    .label = احفظ الجسور
sadim-tor-settings-onion-location =
    .label = أظهر متى يكون للموقع عنوان بصلي
    .description = يظهر زر في شريط العنوان، ولا يُفتح شيء حتى تضغطه.
