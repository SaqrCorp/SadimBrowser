
## سديم: كتل الصفحة الرئيسية ولوحة التخصيص (homepage/، internal home-page notes).
## يُلحق scripts/apply.sh هذا الملف بـ browser/newtab/newtab.ftl.

# الاسم بجانب الشعار في أول لوح التبويب الجديد
sadim-home-name = { -brand-short-name }
sadim-home-customise = خصّص التبويب الجديد
# لغة الواجهة، بتتغير من الصفحة (صف خ1)
# أنهي رسمة من التلاتة، لما خلفية سديم هي المختارة (صف ج7)
sadim-home-picture = الرسمة
sadim-home-picture-turn = واحدة مختلفة كل يوم
sadim-home-picture-1 = شبابيك
sadim-home-picture-2 = مدارات
sadim-home-picture-3 = شبكة
sadim-home-language = اللغة
sadim-home-language-en = English
sadim-home-language-ar = العربية
sadim-home-language-note = اللغة الجديدة تظهر لما سديم يفتح تاني.
sadim-home-cards-label = بطاقاتك
# مربع البحث في التبويب الجديد (المالك، 2026-12-20: "مربع بحث حقيقي في التبويب الجديد")
sadim-home-search-placeholder = ابحث مع ⁨{ $engine }⁩
sadim-home-search-placeholder-brand = ابحث مع ⁨{ -brand-short-name }⁩
sadim-home-search-label = ابحث في الويب
sadim-home-search-go = ابحث
sadim-home-today-title = اليوم
# The bar's slot labels (shape 1): the block's name above its one line
sadim-home-slot-ramadan = رمضان
sadim-home-slot-prayer = الصلاة
sadim-home-slot-shield = SShield
sadim-home-slot-resume = من حيث توقّفت
# $author (String) - المصوّر أو الفنان كما تسمّيه ويكيميديا كومنز
sadim-home-credit-by = تصوير ⁨{ $author }⁩
sadim-home-credit-separator = {"، "}
sadim-home-credit-unknown = مصوّر لم يُذكر اسمه
sadim-home-credit-source = ويكيميديا كومنز
# $time (String) - وقت من اليوم، مثل 5:42 م
sadim-home-iftar = الإفطار { $time }
sadim-home-suhoor = ينتهي السحور { $time }
sadim-home-ramadan-city = اختر مدينة لتظهر مواعيد الإفطار والسحور
sadim-home-shield-title = SShield
sadim-home-shield-blocked = الإعلانات والمتتبعات المحظورة هذا الأسبوع
sadim-home-shield-blocked-total = الإعلانات والمتتبعات المحظورة حتى الآن
sadim-home-shield-harmful = الصفحات الخطرة التي أوقفها: { $figure }
sadim-home-shield-open = إعدادات ⁨SShield⁩
sadim-home-resume-title = من حيث توقّفت
sadim-home-resume-later = للقراءة لاحقًا
sadim-home-weather-title = الطقس
sadim-home-weather-clear = صحو
sadim-home-weather-partly = غائم جزئيًا
sadim-home-weather-cloudy = غائم
sadim-home-weather-fog = ضباب
sadim-home-weather-rain = مطر
sadim-home-weather-snow = ثلج
sadim-home-weather-thunder = عواصف رعدية
# $temp (String) - درجة الحرارة، مثل 17°C؛ $condition (String) - حال السماء؛ $place (String) - المدينة
sadim-home-weather-line = { $temp } { $condition }، { $place }
sadim-home-weather-line-noplace = { $temp } { $condition }
sadim-home-choose-city = اختر مدينة
sadim-home-prayer-title = مواقيت الصلاة
sadim-home-prayer-fajr = الفجر
sadim-home-prayer-sunrise = الشروق
sadim-home-prayer-dhuhr = الظهر
sadim-home-prayer-asr = العصر
sadim-home-prayer-maghrib = المغرب
sadim-home-prayer-isha = العشاء
# $degrees (String) - زاوية من الشمال الجغرافي
sadim-home-qibla = القبلة { $degrees }° من الشمال
sadim-home-news-title = عناوين من نور
sadim-home-news-offer = أخبار اليوم بلغتك.
sadim-home-news-show = اعرض العناوين
sadim-home-news-hide = أخفِ هذه البطاقة
# The card with nothing in it (owner, 2026-12-21): one line, and a retry that asks Nour again now.
sadim-home-news-empty = لا يوجد ما يُعرض الآن.
sadim-home-news-retry = حاول مرة أخرى
sadim-home-city-label = المدينة
sadim-home-city-placeholder = ابحث عن مدينة
sadim-home-city-results = المدن
# $city (String) - المدينة المختارة
sadim-home-city-current = { $city }
sadim-home-city-clear = أزِل
sadim-home-city-none = لم تختر مدينة بعد. يُعرض الطقس للمكان الذي تتصل منه كما يراه نور.
sadim-home-city-source = قائمة المدن من GeoNames محفوظة في سديم، والبحث فيها لا يرسل شيئًا.
sadim-home-panel-title = خصّص التبويب الجديد
sadim-home-panel-close = أغلق
sadim-home-layout = التخطيط
sadim-home-layout-focused = البحث فقط
sadim-home-layout-focused-description = البحث في صفحة سادة
sadim-home-layout-inspirational = الصورة
sadim-home-layout-inspirational-description = صورة اليوم والبحث والساعة والطقس وSShield
sadim-home-layout-informational = المزيد
sadim-home-layout-informational-description = يضيف الأخبار
sadim-home-layout-custom = مخصّص: اختياراتك أنت من المفاتيح أدناه.
sadim-home-background = الخلفية
sadim-home-background-daily = صورة اليوم
sadim-home-background-daily-description = من ويكيميديا كومنز، تُجلب مرة في اليوم
sadim-home-background-plain = سادة
sadim-home-background-sadim = سديم
sadim-home-blocks = في هذه الصفحة
sadim-home-mark = شعار سديم
sadim-home-shortcuts = الاختصارات
sadim-home-shortcuts-rows = صفوف الاختصارات
sadim-home-sponsored = اختصار مموّل
sadim-home-clock = الساعة والتاريخ
sadim-home-shield = SShield
sadim-home-shield-description = ما حظره SShield، يُعدّ على هذا الجهاز فقط
sadim-home-shield-period = العدد
sadim-home-shield-period-week = هذا الأسبوع
sadim-home-shield-period-all = منذ البداية
sadim-home-weather = الطقس
sadim-home-weather-description = يطلب التبويب الجديد الطقس من نور. يرى نور عنوان اتصالك كما يراه أي موقع، ولا يحتفظ بشيء. لا يظهر في النوافذ الخاصة.
sadim-home-units = الحرارة
sadim-home-units-c = مئوية
sadim-home-units-f = فهرنهايت
sadim-home-resume = من حيث توقّفت
sadim-home-resume-description = الصفحات المحفوظة للقراءة لاحقًا والتبويبات التي أغلقتها والصفحات التي زرتها في الأيام السبعة الأخيرة، تُقرأ على هذا الجهاز فقط
sadim-home-news = الأخبار
sadim-home-news-description = أخبار اليوم من نور بلغة الواجهة
sadim-home-regional = إقليمي
sadim-home-hijri = التاريخ الهجري
sadim-home-prayer = مواقيت الصلاة والقبلة
sadim-home-prayer-description = تُحسب على هذا الجهاز للمدينة التي تختارها
sadim-home-method = طريقة الحساب
sadim-home-method-auto = الطريقة الرسمية في بلد المدينة
sadim-home-method-UmmAlQura = أم القرى، مكة المكرمة
sadim-home-method-Egyptian = الهيئة المصرية العامة للمساحة
sadim-home-method-MuslimWorldLeague = رابطة العالم الإسلامي
sadim-home-method-NorthAmerica = الجمعية الإسلامية لأمريكا الشمالية (ISNA)
sadim-home-method-Karachi = جامعة العلوم الإسلامية، كراتشي
sadim-home-method-Dubai = دبي (الإمارات)
sadim-home-method-Qatar = قطر
sadim-home-method-Kuwait = الكويت
sadim-home-method-MoonsightingCommittee = لجنة رؤية الهلال
sadim-home-method-Singapore = سنغافورة وماليزيا وإندونيسيا
sadim-home-method-Turkey = رئاسة الشؤون الدينية، تركيا
sadim-home-method-Tehran = جامعة طهران
sadim-home-madhab = وقت العصر
sadim-home-madhab-shafi = الجمهور (الشافعي والمالكي والحنبلي)
sadim-home-madhab-hanafi = الحنفي
sadim-home-ramadan = مواعيد رمضان
sadim-home-ramadan-description = الإفطار والسحور بجانب الساعة في رمضان
sadim-home-digits = الأرقام العربية المشرقية
sadim-home-digits-description = ١٢٣ بدل 123 في هذه الصفحة
sadim-home-more-settings = المزيد من إعدادات التبويب الجديد

## الإعدادات، الصفحة الرئيسية: المفاتيح نفسها التي في لوحة التخصيص.

home-prefs-sadim-background =
    .label = الخلفية
home-prefs-sadim-background-daily =
    .label = صورة اليوم
home-prefs-sadim-background-plain =
    .label = سادة
home-prefs-sadim-background-sadim =
    .label = سديم
home-prefs-sadim-clock =
    .label = الساعة والتاريخ
home-prefs-sadim-shield =
    .label = SShield
    .description = ما حظره SShield، يُعدّ على هذا الجهاز فقط
home-prefs-sadim-shield-period =
    .label = عدد SShield
home-prefs-sadim-shield-period-week =
    .label = هذا الأسبوع
home-prefs-sadim-shield-period-all =
    .label = منذ البداية
home-prefs-sadim-weather =
    .label = الطقس
    .description = يطلب التبويب الجديد الطقس من نور. يرى نور عنوان اتصالك كما يراه أي موقع، ولا يحتفظ بشيء.
home-prefs-sadim-news =
    .label = أخبار من نور
home-prefs-sadim-hijri =
    .label = التاريخ الهجري
home-prefs-sadim-prayer =
    .label = مواقيت الصلاة والقبلة
    .description = تُحسب على هذا الجهاز لمدينة تختارها في التبويب الجديد
home-prefs-sadim-ramadan =
    .label = مواعيد رمضان
home-prefs-sadim-digits =
    .label = الأرقام العربية المشرقية في التبويب الجديد
