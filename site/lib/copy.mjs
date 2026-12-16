// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs) and tell the same story in the same
// order: what Sadim is, what it does (SShield, tabs on top or in a sidebar,
// the private window through Tor, the new tab), the screenshots that show
// it, then the download. Each language says the same facts and nothing
// more.
//
// Voice (owner, 2026-12-13): short, flat statements, one fact each. No hype
// words, no exclamation marks, no "free" or "independent", no "X, not Y", no
// dashes. The product speaks for itself (owner, 2026-12-14, docs/DESIGN.md
// "Website words"): the home page leads with the name and one short line on
// what Sadim does for the reader (heroLine), in place of the earlier "no
// taglines"; no line about which languages the site or Sadim speaks, about
// how Saqr Tech works or learns, about plans, hosting or publishing, and no
// internal build labels. The phrases the owner banned on 2026-12-14 (no
// "seamless", "designed to", "everything you need", colon-led taglines,
// rhetorical questions, three adjectives in a row, and their Arabic
// counterparts) are listed in docs/DESIGN.md, "Phrases we never write", and
// site/tests/build.test.mjs checks for them. heroLine says what Sadim is, so
// a first-time reader knows at once.
//
// Languages and price (owner, 2026-12-16): no page sells Sadim by its
// languages or by what it costs. Never "bilingual", "in Arabic and English",
// "both languages", "free", "for free", "free to use", "no cost", and never
// «بالعربية والإنجليزية», «بلغتين», «باللغتين», «ثنائي اللغة», «مجاني»,
// «مجانًا», «بلا مقابل», «دون مقابل», «دون تكلفة», in headlines, titles,
// descriptions, share cards, JSON-LD (no Offer with a price of 0), the
// manifest, buttons or help text. The language switch stays, and so do the
// installer's language choice on the download page, licence text and code
// names. A line says what Sadim does for the reader instead.
//
// Every claim names something the browser
// already has, and the picture beside it is a screenshot of that thing in a built
// Sadim (site/assets/shots/README.md): SShield (components/sadimshield,
// docs/SHIELD.md), the tab layouts (tabs/), the new tab (homepage/), the Tor
// window (components/tor), the VPN (vpn/), Retype and the address bar actions
// (features/), the memory and energy savers (components/sadimperformance),
// the importer (arcimport/), the Wasl panel (extensions/wasl), Nour
// (search/), what Sadim sends (docs/NETWORK.md) and Settings. No benchmark
// figures, test machines, vendors or costs: those stay in docs/. No other browser or
// company is named, except Mozilla where it is the actor (the security lists,
// add-on signing, the licence notice).
//
// The Arabic is plain Modern Standard Arabic written for Arabic readers:
// short sentences, «تبويب» for tab, and no case endings or tanween. A
// diacritic stays only where the word would otherwise be misread (نزّل,
// جرّب, شغّله, يحدّث). Every extra mark also raises the line it sits on, and
// site/tests/overlap.mjs measures that.

// Arabic strings put a version inside left-to-right isolates (U+2066, U+2069)
// so "153.9.0-1" does not turn into "1-153.9.0" in a right-to-left line, and
// the Latin names SShield, VPN and WireGuard inside first-strong isolates
// (U+2068, U+2069), as components/sadimshield/locales/ar/shield.ftl does.
const iso = (latin) => `\u2068${latin}\u2069`;
const SSHIELD_AR = iso("SShield");

export const COPY = {
  ar: {
    name: "سديم",
    title: "سديم، متصفح ويب يحظر الإعلانات والمتتبعات. نسخة تجريبية لويندوز ولينكس",
    titleRelease: "سديم، متصفح ويب يحظر الإعلانات والمتتبعات",
    // Each indexed page's own description, about 150 to 160 characters, for
    // search results and link previews (og:description, twitter:description).
    description: "سديم متصفح ويب من صقر تك لويندوز ولينكس. يحظر SShield الإعلانات والمتتبعات قبل تحميل الصفحة، والتبويبات في الأعلى أو في شريط جانبي، ونافذة خاصة عبر تور.",
    downloadDescription: "نزّل سديم لويندوز 10 و11 أو للينكس، ٦٤ بت. بجانب كل ملف حجمه وبصمة SHA-256، مع خطوات التثبيت لكل نظام.",
    privacyDescription: "تذكر سياسة الخصوصية في سديم ما يبقى على جهازك، وكل اتصال يجريه المتصفح من تلقاء نفسه ومن يتلقاه ومتى، والإعداد الذي يوقفه. لا يجمع سديم بيانات الاستخدام.",
    logDescription: "يذكر سجل تحديثات سديم كل إصدار وتاريخه، وما أضافه وما أصلحه، وإصلاحات الأمان التي يتضمنها. ولكل إصدار صفحته.",
    waitlistDescription: "المزامنة بين أجهزتك وشبكة VPN تديرها صقر تك ميزتان مدفوعتان في سديم. لا تباع أي منهما بعد ولا سعر لهما. سجّل بريدك لتصلك رسالة واحدة عند توفرها.",
    // The link preview card (site/scripts/social.mjs draws it from the name,
    // heroLine, channel and shareBy) and its description for screen
    // readers, in og:image:alt and twitter:image:alt.
    shareBy: "من صقر تك",
    shareAlt: "شعار سديم واسمه، وعبارة «متصفح ويب يحظر الإعلانات والمتتبعات.» وتحتها: نسخة تجريبية لويندوز ولينكس. من صقر تك.",
    // The card with both names, for the addresses that pick a language.
    shareAltBoth: "شعار سديم، والاسمان Sadim وسديم، والعبارتان A web browser that blocks ads and trackers. و«متصفح ويب يحظر الإعلانات والمتتبعات.» من صقر تك.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "الميزات",
    navPrivacy: "الخصوصية",
    navWhatsNew: "الجديد",
    navDownload: "تنزيل",
    navUpdateLog: "سجل التحديثات",
    navCompany: "صقر تك",
    switchLang: "English",
    themeDark: "الوضع الداكن",

    // The hero (site/lib/pages.mjs homePage): the name, one line on what it
    // does for the reader (README.md's), the download that names the
    // reader's system, then Sadim itself. The named features follow in the
    // strip under it (facts), so the hero does not say them twice.
    channel: "نسخة تجريبية لويندوز ولينكس",
    heroTitle: "سديم",
    heroLine: "متصفح ويب يحظر الإعلانات والمتتبعات.",
    heroAlt: "سديم والتبويبات فوق شريط العنوان، على صفحة «سديم» في ويكيبيديا.",
    shotNote: "صور سديم على لينكس، ديسمبر ٢٠٢٦.",
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaWindowsRelease: "نزّل سديم لويندوز",
    ctaLinux: "نزّل النسخة التجريبية للينكس",
    ctaLinuxRelease: "نزّل سديم للينكس",
    // Until the beta's release is published, in place of the buttons.
    pendingTitle: "لم تصدر النسخة التجريبية بعد",
    pendingBody: "عند صدورها تظهر هنا أزرار التنزيل لويندوز ولينكس.",
    pendingPlanned: "ما في النسخة التجريبية",

    // The strip under the hero: one line per feature row, each a link, in
    // the rows' order.
    facts: [
      ["shield", "shieldCheck", `${SSHIELD_AR} يحظر الإعلانات والمتتبعات`],
      ["tabs", "panelLeft", "التبويبات في الأعلى أو في شريط جانبي"],
      ["tor", "globeLock", "نافذة خاصة عبر تور"],
      ["newtab", "appWindow", "تبويب جديد بلا مربعات"],
    ],

    // The feature rows, picture and words side by side. `shot` names the
    // screenshot (site/assets/shots/<shot>-<lang>-<scheme>-<width>.webp).
    features: [
      {
        id: "shield",
        shot: "shield",
        title: `${SSHIELD_AR} مدمج في سديم`,
        body: `يحظر ${SSHIELD_AR} الإعلانات والمتتبعات والمواقع الضارة قبل تحميلها. ينزّل قوائم موقعة كل ٦ ساعات، وقواعد عاجلة كل ٣٠ دقيقة.`,
        points: [
          "بجانب العنوان رقم يبين عدد الطلبات التي أوقفها في هذه الصفحة.",
          "تعرض لوحة الموقع ما أوقفه حسب النوع، وأسماء الخوادم المحظورة.",
          `إذا تعطل موقع، يوقف مفتاح واحد ${SSHIELD_AR} فيه لمدة ساعة. بعدها يسألك سديم هل يعمل الموقع.`,
        ],
        alt: `لوحة الموقع على موقع وصفات: ${SSHIELD_AR} يعمل في هذا الموقع، وأوقف ٣ إعلانات و٥ متتبعات، وتحتها أسماء الخوادم.`,
      },
      {
        id: "tabs",
        shot: "sidebar",
        title: "التبويبات في الأعلى أو في شريط جانبي",
        body: "تبدأ التبويبات فوق شريط العنوان. مفتاح في الإعدادات أو في قائمة التبويب ينقلها إلى شريط جانبي ويعيدها.",
        points: [
          "مع التبويبات في الشريط الجانبي يبقى حقل العنوان في شريط الأدوات، والتبويبات المثبتة في شبكة.",
          "تظهر مجموعة التبويبات على شكل مجلد تفتحه وتطويه.",
          "المساحات في أسفل الشريط تفصل تبويبات العمل عن تبويبات البيت.",
        ],
        alt: "سديم والتبويبات في شريط جانبي على اليمين، وحقل العنوان في شريط الأدوات فوق صفحة «سديم» في ويكيبيديا.",
      },
      {
        id: "tor",
        shot: "tor",
        title: "نافذة خاصة عبر تور",
        body: "يفتح Alt+Shift+N نافذة منفصلة تتصل بكل موقع عبر شبكة تور. يرى الموقع عنوان أحد خوادم تور.",
        points: [
          "لكل موقع مسار اتصال خاص به في تور.",
          "إذا كانت شبكتك تحظر تور، أضف جسرا من الإعدادات أو من صفحة الاتصال.",
          "عند إغلاق كل نوافذ تور لا يحتفظ سديم بشيء منها.",
        ],
        extraTitle: `شبكة ${iso("VPN")} خاصة بك`,
        extra: `أضف ملف ${iso("WireGuard")} أو خادما وسيطا في الإعدادات، واختر ما يمر عبره: نافذة، أو حاوية، أو النوافذ الخاصة، أو كل شيء. سديم لا يقدم خدمة ${iso("VPN")}. وإذا انقطع الاتصال لا تفتح الصفحات خارجه.`,
        alt: "نافذة سديم عبر تور: صفحة الاتصال تقول «متصل بشبكة تور»، وتحتها مستوى الأمان.",
      },
      {
        id: "newtab",
        shot: "newtab",
        title: "تبويب جديد بلا مربعات",
        body: `في التبويب الجديد خانة البحث في نور، والساعة والطقس، وما أوقفه ${SSHIELD_AR} اليوم. لا توجد مربعات مواقع، ولا أخبار إلا إذا شغلتها.`,
        points: [
          "الطقس طلب واحد إلى نور، ولا يرسل من نافذة خاصة أو نافذة تور.",
        ],
        alt: `التبويب الجديد في سديم: «صباح الخير»، والساعة والطقس، وحالة ${SSHIELD_AR}، والشعار وخانة البحث في نور.`,
      },
      {
        id: "settings",
        shot: "settings",
        title: "مربع لكل ميزة في الإعدادات",
        body: "يبدأ قسم «عام» في الإعدادات بمربعات «مدمج في سديم»: مربع لكل ميزة، يعرض حالتها ويفتحها بنقرة.",
        points: [],
        alt: "إعدادات سديم، قسم «عام»: مربعات «مدمج في سديم» لكل ميزة وحالتها.",
      },
    ],

    statsTitle: `${SSHIELD_AR} اليوم`,
    statsLead: "من قوائم الحظر الموقعة التي يحمّلها سديم.",
    statBlockRules: "قاعدة تحظر الإعلانات والمتتبعات",
    statDangerous: "موقع ورابط خطير يحذرك سديم منه",
    statLists: "قائمة، آخر تحديث {date}",

    // The rest, one icon each (site/lib/icons.mjs).
    moreTitle: "وفي سديم أيضا",
    more: [
      ["newChat", "وصل في الشريط الجانبي", "مساعد صقر تك، يفتح بجانب الصفحة بالاختصار Ctrl+Alt+W. يقرأ الصفحة بعد أن ترفقها."],
      ["search", "البحث في نور", "نور، محرك بحث صقر تك، هو المحرك الافتراضي. ويمكنك اختيار غيره من الإعدادات."],
      ["languages", "إعادة الكتابة", "إذا كتبت بتخطيط لوحة المفاتيح الآخر، مثل lvpfh، تجد في قائمة الحقل خيارا يعيد كتابتها «مرحبا». يحدث ذلك على جهازك."],
      ["gauge", "موفر الذاكرة", "يفرغ التبويبات التي لم تستخدمها منذ مدة. يبقى كل تبويب في مكانه بعنوانه وموضع القراءة."],
      ["power", "موفر الطاقة", "عند العمل على البطارية يخفض سديم معدل الإطارات ومؤقتات الخلفية."],
      ["arrowLeftRight", "الاستيراد من متصفح آخر", "انقل العلامات والسجل وكلمات المرور من متصفح آخر على جهازك. ومن متصفح بشريط جانبي تصبح المساحات حاويات، والمجلدات مجموعات تبويبات."],
      ["command", "الإجراءات", "اضغط F2 أو اكتب > في شريط العنوان للبحث في التبويبات والإعدادات والأدوات."],
      ["puzzle", "إضافات موقعة", "لا تثبت أي إضافة غير موقعة، ولا يمكن إيقاف هذا الفحص."],
      ["rotateCw", "تحديث تلقائي", "يبحث سديم عن التحديثات كل ٦ ساعات ويثبتها في الخلفية، ثم يعرض لك ما تغير."],
    ],

    // What Sadim sends (docs/NETWORK.md).
    privacyTitle: "ما يرسله سديم",
    privacyLead: "هذه الاتصالات التي يجريها سديم من تلقاء نفسه، وما يحمله كل منها.",
    privacyHead: ["الاتصال", "متى", "ما يحمله"],
    privacyRows: [
      ["التحقق من التحديثات", "كل ٦ ساعات، إلى GitHub", "القناة والإصدار في العنوان، دون أي معرف."],
      [`قوائم ${SSHIELD_AR}`, "كل ٣٠ دقيقة وكل ٦ ساعات", "طلبات عادية دون ملفات تعريف الارتباط، ولا شيء عنك."],
      ["قوائم الأمان", "عند التشغيل ثم بانتظام، من خوادم Mozilla", "الشهادات الملغاة، والإضافات المحظورة، وقوائم حظر المتتبعات."],
      ["طقس التبويب الجديد", "مرة كل ٣٠ دقيقة على الأكثر", "عنوان اتصالك كما يراه أي موقع. لا يرسل من نافذة خاصة أو نافذة تور."],
      ["صورة اليوم", "مرة في اليوم، من ويكيميديا", "التاريخ، وعرض الصورة المناسب لحجم شاشتك، ولا شيء غيرهما."],
      ["Saqr ID", "عند اختيارك تسجيل الدخول", "دخولك في صفحة Saqr ID، ثم رمز لمرة واحدة لسديم. لا يرسل من نافذة خاصة أو نافذة تور."],
      ["وصل", "عند إرسال رسالة أو تسجيل الخروج", "رسالتك والصفحات التي ترفقها."],
      ["ملخص العطل", "بعد العطل، عندما تختار إرساله", "الإصدار والنظام ومكدس الاستدعاءات، دون عنوان الصفحة."],
    ],
    privacyNot: "لا يرسل سديم بيانات الاستخدام، ولا طلبات إعلانات، ولا اقتراحات بحث قبل أن تكتب.",
    privacyMore: "القائمة الكاملة كما قيست، مع اسم كل خادم",
    privacyPageLink: "سياسة الخصوصية كاملة",

    // The privacy page (site/lib/pages.mjs privacyPage), from docs/PRIVACY.md
    // and docs/NETWORK.md. Each connection: who receives it, when, what it
    // receives, and how to turn it off.
    privacyPageTitle: "سياسة الخصوصية",
    privacyPageLead: "ما يحفظه سديم على جهازك، وما يرسله وإلى من، والإعداد الذي يوقف كل اتصال.",
    privacyUpdated: "آخر تحديث: {date}.",
    privacyLocalTitle: "ما يبقى على جهازك",
    privacyLocal: "يبقى على جهازك سجل التصفح والعلامات وكلمات المرور والتبويبات المفتوحة والتنزيلات والإعدادات. لا حساب لسديم نفسه ولا مزامنة، وحين تختار ذلك يسجّل الدخول مرة واحدة بحساب Saqr ID للوحة وصل ومواقع صقر تك.",
    privacySendsTitle: "ما يرسله سديم وإلى من",
    privacySendsLead: "هذه كل الاتصالات التي يجريها سديم من تلقاء نفسه.",
    privacyWhen: "متى",
    privacyWhat: "ما يتلقاه",
    privacyOff: "لإيقافه",
    privacyConnections: [
      ["نور، محرك بحث صقر تك", "عند البحث من شريط العنوان، وأثناء الكتابة لعرض الاقتراحات.", "ما كتبته، وعنوان اتصالك.", "من الإعدادات، البحث: اختر محرك بحث آخر، أو أوقف اقتراحات البحث."],
      ["نور، لطقس التبويب الجديد", "ما دام تبويب جديد مفتوحا، مرة كل ٣٠ دقيقة على الأكثر. لا يرسل من نافذة خاصة أو نافذة تور.", "عنوان اتصالك، وموقع المدينة إذا اخترت مدينة.", "في لوحة «خصّص التبويب الجديد»، أوقف «الطقس»."],
      ["نور، لأخبار التبويب الجديد", "إذا شغلت «الأخبار»، وهي متوقفة في البداية. مرة كل ٣٠ دقيقة على الأكثر، ولا يرسل من نافذة خاصة أو نافذة تور.", "لغة الواجهة وكلمة بحث ثابتة، وعنوان اتصالك.", "في لوحة «خصّص التبويب الجديد»، أوقف «الأخبار»."],
      ["ويكيميديا كومنز", "مرة في اليوم، لصورة التبويب الجديد.", "التاريخ، وعرض الصورة المناسب لحجم شاشتك، ولا شيء غيرهما.", "في لوحة «خصّص التبويب الجديد»، اختر خلفية «سادة» أو «سديم»."],
      [`خادم قوائم ${SSHIELD_AR}`, "كل ٣٠ دقيقة وكل ٦ ساعات.", "لا شيء عنك. ينزّل سديم منه قوائم حظر موقعة، دون ملفات تعريف الارتباط.", `من الإعدادات، ${SSHIELD_AR}: أوقف «احظر الإعلانات والمتتبعات والمواقع الضارة». يتوقف الحظر أيضا.`],
      ["GitHub، حيث تنشر إصدارات سديم", "كل ٦ ساعات، للتحقق من التحديثات.", "الإصدار والقناة والنظام في العنوان، دون أي معرف.", "يبقى التحقق قائما لتصلك إصلاحات الأمان. ومن الإعدادات، عام، التحديثات تختار هل تثبت التحديثات وحدها."],
      ["Saqr ID، حساب منتجات صقر تك", "حين تختار «الدخول باستخدام Saqr ID» في لوحة وصل أو الإعدادات أو شاشات الترحيب. لا يرسل من نافذة خاصة أو نافذة تور.", "دخولك في صفحة Saqr ID داخل تبويب، ثم رمز لمرة واحدة يبادله سديم بجلسة. ويحفظ Saqr ID ملف تعريف ارتباط خاصا به، فتدخلك مواقع صقر تك التي تفتحها في سديم.", "لا تسجل الدخول. وإن سجلته، فاختر «تسجيل الخروج من Saqr ID» في الإعدادات، ثم سجل الخروج من موقع Saqr ID أيضا."],
      ["وصل، مساعد صقر تك", "عند إرسال رسالة إلى وصل، وعند تسجيل الخروج.", "رسالتك والصفحات التي ترفقها، مع جلستك. وعند تسجيل الخروج يطلب سديم من وصل إنهاء الجلسة، وينساها حتى لو تعذر الوصول إلى وصل.", "لا يرسل سديم شيئا إلى وصل قبل أن تسجل الدخول. ولخدمة وصل شروطها الخاصة."],
      ["خادم الأعطال في صقر تك", "بعد العطل فقط، وإذا اخترت إرسال الملخص.", "الإصدار والنظام وموضع العطل في شيفرة سديم. لا عنوان صفحة، ولا شيء من الذاكرة.", "لا يرسل شيء إلا إذا حددت مربع الإرسال، وهو غير محدد في البداية."],
      ["خوادم Mozilla", "عند التشغيل، ثم حسب جدول Mozilla.", `طلبات لقوائم الأمان والحظر، والشهادات الملغاة، ونماذج الترجمة، وإشعارات المواقع التي سمحت لها، ومكونات تشغيل الفيديو. يأتي مكون ${iso("Widevine")} من Google.`, "أغلبها لازم للأمان. القائمة الكاملة تذكر كل اتصال والإعداد الذي يتحكم فيه."],
    ],
    privacyNeverTitle: "ما لا يرسله سديم",
    privacyNever: "لا يجمع سديم بيانات الاستخدام ولا يجري دراسات، ولا يوجد إعداد يشغلها.",
    privacyCrashTitle: "ملخصات الأعطال",
    privacyCrash: "بعد العطل يسألك سديم هل ترسل ملخصا إلى صقر تك. مربع الإرسال غير محدد في البداية، فلا يرسل شيء إلا إذا حددته.",
    privacyCrashKept: "تحتفظ صقر تك بعدد يومي لكل عطل، دون عنوان أو معرف. وخيار «أرسل ملخّصات الانهيار دون أن تسألني» في الإعدادات، الخصوصية والأمان، لا يعمل إلا إذا شغلته.",
    privacyOthersTitle: "المواقع والإضافات",
    privacyOthers: "تتلقى المواقع التي تزورها ما يرسله إليها أي متصفح. وللإضافات التي تثبتها سياساتها الخاصة.",
    privacySiteTitle: "هذا الموقع",
    privacySite: "تقدم Cloudflare هذا الموقع لصقر تك، ولا يضع الموقع ملفات تعريف الارتباط ولا يحمّل نصوصا برمجية أو خطوطا أو صورا من مواقع أخرى. وتطلب الصفحات من وصل، مساعد صقر تك، نص اللوحة التي تحت رأس الصفحة، دون ملف تعريف ارتباط ودون أي شيء عنك أو عن الصفحة التي تقرؤها. ويبقى اختيارك للغة وللوضع الفاتح أو الداكن وإغلاقك للوحة في تخزين متصفحك لهذا الموقع.",
    privacyWaitlist: "تحفظ قائمة انتظار الميزات المدفوعة ما تذكره صفحتها، وهل أكدت اشتراكك، ورمزا عشوائيا للروابط في رسائلها. ولا تحفظ شيئا غير ذلك.",
    privacyContactTitle: "للتواصل",
    privacyContact: "تنشر صقر تك سديم وهذه السياسة، فراسلها بأي سؤال عنها.",
    privacyContactCompany: "التواصل مع صقر تك",
    privacySecurity: "كيف تبلغ عن مشكلة أمنية",
    privacyIssues: "الإبلاغ عن خلل على GitHub",

    newTitle: "الجديد في سديم",
    newAll: "سجل التحديثات كاملا",
    channelBeta: "تجريبي",
    channelRelease: "إصدار",
    autoSecurity: "أحدث إصلاحات الأمان في المحرك \u2066{esr}\u2069.",

    // Download: the home page's section and the download page.
    downloadTitle: "جرّب النسخة التجريبية",
    downloadTitleRelease: "نزّل سديم",
    downloadPageTitle: "نزّل سديم",
    downloadPageLead: "اختر نظامك. بجانب كل ملف حجمه وبصمة SHA-256.",
    detected: "يبدو أنك تستخدم {os}.",
    detectedOther: "لا توجد ملفات لنظامك. هذه الأنظمة لها ملفات:",
    notReleased: "لم تصدر بعد",
    version: "الإصدار \u2066{version}\u2069",
    betaVersion: "نسخة تجريبية، الإصدار \u2066{version}\u2069",
    windows: "ويندوز 10 و11، ٦٤\u00a0بت",
    linux: "لينكس، ٦٤\u00a0بت",
    windowsName: "ويندوز",
    linuxName: "لينكس",
    installerAr: "المثبت بالعربية",
    installerEn: "المثبت بالإنجليزية",
    portable: "دون مثبت (zip)",
    linuxPackage: "حزمة tar.xz",
    size: "{size} ميغابايت",
    checksum: "بصمة SHA-256",
    allFiles: "كل الملفات والبصمات",
    filesTitle: "الملفات",
    installTitle: "التثبيت",
    installSteps: [
      "نزّل المثبت بلغتك.",
      "شغّله. يثبت سديم لحسابك دون صلاحيات المسؤول.",
      "بعد ذلك يحدّث سديم نفسه ويخبرك بما تغير.",
    ],
    linuxSteps: [
      "نزّل الحزمة، ثم استخرجها وأضف مدخل القائمة لحسابك:",
      "يجب أن يكون \u2066~/.local/bin\u2069 ضمن \u2066PATH\u2069، وهو كذلك في أغلب أسطح المكتب.",
    ],
    unsigned: `الملفات غير موقعة بعد، لذلك قد يوقف ويندوز المثبت بنافذة «قام ${iso("Windows")} بحماية جهاز الكمبيوتر الخاص بك». اختر «مزيد من المعلومات»، ثم «تشغيل على أي حال».`,
    needsTitle: "ما يحتاج إليه",
    windowsNeeds: "نحو ٤٠٠ ميغابايت من مساحة القرص.",
    linuxNeeds: "لينكس \u2066x86-64\u2069 مع \u2066GTK 3\u2069، و\u2066glibc 2.18\u2069 أو أحدث، ومكتبة \u2066C++\u2069 من \u2066GCC 9\u2069 أو أحدث (وكلاهما في \u2066Ubuntu 20.04\u2069 و\u2066Debian 11\u2069)، ونحو ٤٠٠ ميغابايت من مساحة القرص.",
    noFiles: "لا توجد ملفات لهذا الجهاز. يعمل سديم على أجهزة الكمبيوتر بنظام ويندوز أو لينكس.",
    checkTitle: "تحقق من الملف",
    checkBody: "كل ملف من صفحة إصدار سديم على GitHub، ومعه بصمة SHA-256. قارنها ببصمة الملف الذي نزّلته قبل تشغيله.",
    checkLinux: "لينكس، في الطرفية",
    checkWindows: `ويندوز، في ${iso("PowerShell")}`,
    releasesLink: "كل الإصدارات وملفاتها على GitHub",
    notesTitle: "ملاحظات الإصدار",
    notesBody: "ما يضيفه كل إصدار، وإصلاحات الأمان فيه، في سجل التحديثات.",
    otherTitle: "كل الأنظمة",
    // The update files are signed with Sadim's key and the updater refuses
    // one that does not verify (docs/RELEASING-UPDATES.md).
    techTitle: "التحديثات",
    techRows: [
      "كل تحديث موقع بمفتاح سديم، ولا يثبت سديم تحديثا لا يطابق التوقيع.",
    ],

    // The footer (site/lib/pages.mjs layout): the endorsement under the name,
    // with {name} and {operator} from launch/hosts.json, then the columns.
    footBy: "{name} من {operator}",
    footDownload: "التنزيل",
    footSadim: "سديم",
    footSource: "الشيفرة المصدرية",
    footLanguage: "اللغة",
    footLicence: "الرخصة",
    footNetwork: "ما يرسله سديم",
    footWaitlist: "قائمة انتظار الميزات المدفوعة",
    // Saqr Tech Community's pages for Sadim in every footer (site/lib/pages.mjs HELP).
    footHelp: "المساعدة",
    helpCentre: "مركز المساعدة",
    helpCommunity: "المجتمع",
    helpFeedback: "اقتراحاتك",
    helpSecurity: "الإبلاغ عن ثغرة",
    helpEmail: "راسلنا",
    // Saqr Tech's pages and products in every footer (site/lib/pages.mjs
    // COMPANY_PAGES, FAMILY, LEGAL), named as the company site names them.
    footCompany: "الشركة",
    companyAbout: "عن صقر تك",
    companyNews: "الأخبار",
    companyContact: "التواصل",
    footFamily: "المنتجات",
    familyWasl: "وصل",
    familyNour: "نور",
    familySShield: "SShield",
    familyIcons: "أيقونات صقر",
    footLegal: "قانوني",
    legalCompanyPrivacy: "خصوصية صقر تك",
    legalCompanyTerms: "شروط صقر تك",

    // The paid features waitlist (site/lib/pages.mjs waitlistPage,
    // worker/src/waitlist.js, docs/PRIVACY.md). Nothing is on sale and no price is set,
    // so none is shown. Each feature: its id (waitlist.js FEATURES), icon,
    // name, what it does, and a line beside it ("" for none).
    waitlistTitle: "ميزات مدفوعة",
    waitlistLead: "هذه الميزات مقابل رسوم. لا تباع بعد، ولم يحدد لها سعر.",
    // The close button of the panel under the header (pages.mjs
    // waitlistPanel); the panel's own words come from Wasl.
    waitlistPanelClose: "إغلاق",
    waitlistFeatures: [
      ["sync", "bookmark", "المزامنة بين أجهزتك", "العلامات نفسها على كل جهاز تستخدم فيه سديم. تبدأ المزامنة بالعلامات.", ""],
      ["vpn", "server", `شبكة ${iso("VPN")} تديرها صقر تك`, "تمر حركة سديم عبر خوادم تديرها صقر تك. تشغلها من الإعدادات.", `يمكنك الآن إضافة ملف ${iso("WireGuard")} أو خادم وسيط خاص بك من الإعدادات.`],
    ],
    waitlistFormTitle: "انضم إلى قائمة الانتظار",
    waitlistEmail: "البريد الإلكتروني",
    waitlistPick: "الميزات",
    waitlistHoneypot: "اترك هذا الحقل فارغا",
    waitlistButton: "انضم إلى قائمة الانتظار",
    waitlistPromise: "نرسل إليك رسالة واحدة للتأكيد، ثم رسالة واحدة عند توفر الميزة. في كل رسالة رابط لمغادرة القائمة.",
    waitlistKept: "تحفظ القائمة عنوانك، والميزات التي اخترتها، ولغة الصفحة، وتواريخ انضمامك والرسالتين.",
    waitlistLeave: "يحذف العنوان إذا لم تؤكده خلال ٧ أيام من رسالة التأكيد، وبعد ١٢ شهرا من رسالة توفر الميزة.",
    waitlistJoinedTitle: "أكد عنوانك",
    waitlistJoinedBody: "سنرسل إليك رسالة فيها رابط للتأكيد. لن نرسل إليك شيئا آخر قبل أن تؤكد.",
    waitlistRetryTitle: "لم يضف العنوان",
    waitlistRetryBody: "تحقق من العنوان واختر ميزة واحدة على الأقل. إذا أرسلت النموذج عدة مرات، فأعد المحاولة بعد ساعة.",
    waitlistBack: "العودة إلى قائمة الانتظار",
    waitlistConfirmedTitle: "أنت في قائمة الانتظار",
    waitlistConfirmedBody: "نرسل إليك رسالة واحدة عند توفر الميزة. في الرسالة رابط لمغادرة القائمة.",
    waitlistLeftTitle: "غادرت قائمة الانتظار",
    waitlistLeftBody: "حذف عنوانك من قائمة كل ميزة. لن نرسل إليك شيئا.",
    waitlistExpiredTitle: "هذا الرابط لم يعد يعمل",
    waitlistExpiredBody: "يحذف العنوان إذا لم يؤكد خلال ٧ أيام من رسالة التأكيد. يمكنك الانضمام مرة أخرى من صفحة قائمة الانتظار.",
    waitlistLeaveTitle: "مغادرة قائمة الانتظار",
    waitlistLeaveBody: "يحذف عنوانك من قائمة كل ميزة، ولن نرسل إليك شيئا بعد ذلك.",
    waitlistLeaveButton: "غادر قائمة الانتظار",

    logTitle: "سجل التحديثات",
    logIntro: "كل إصدارات سديم، وما تغير في كل منها.",
    logEmpty: "لم يصدر أي إصدار بعد.",
    planned: "مخطط",
    draftNotice: "لم يصدر هذا الإصدار بعد. تعرض هذه الصفحة ما هو مخطط له.",
    whatsNew: "الجديد في سديم \u2066{version}\u2069",
    updatedFrom: "تم تحديث سديم من الإصدار \u2066{from}\u2069.",
    released: "صدر في {date}",
    // A version's search description when its notes have no summary (pages.mjs releaseDescription).
    betaDescription: "النسخة التجريبية \u2066{version}\u2069 من سديم، صدرت في {date}.",
    releaseDescription: "الإصدار \u2066{version}\u2069 من سديم، صدر في {date}.",
    stepOf: "الخطوة {n} من {total}",
    back: "السابق",
    next: "التالي",
    showAll: "عرض الكل",
    where: "أين تجده: {where}",
    securityTitle: "الأمان",
    securityBody: "يتضمن هذا الإصدار إصلاحات الأمان في Firefox ESR \u2066{esr}\u2069.",
    advisory: "نشرة Mozilla الأمنية",
    releaseFiles: "صفحة الإصدار وملفاته",
    allVersions: "كل الإصدارات",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "لا توجد صفحة على هذا العنوان.",
    home: "الصفحة الرئيسية",
    // The line under the copyright: the notice Mozilla's trademark policy
    // asks for, and the licence.
    footer: "سديم مبني على Firefox ESR، ولا يرتبط رسميا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. شيفرة سديم المصدرية متاحة بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    title: "Sadim, a web browser that blocks ads and trackers. Beta for Windows and Linux",
    titleRelease: "Sadim, a web browser that blocks ads and trackers",
    description: "A web browser by Saqr Tech for Windows and Linux. SShield blocks ads and trackers before a page loads, tabs sit on top or in a sidebar, and a private window runs through Tor.",
    downloadDescription: "Download Sadim for Windows 10 and 11 or Linux, 64-bit. Every file is listed with its size and SHA-256 checksum, with install steps for each system.",
    privacyDescription: "Sadim's privacy policy lists what stays on your device, every connection the browser makes on its own, who receives it and when, and the setting that turns it off.",
    logDescription: "Sadim's update log lists every version with its date, what it added and fixed, and the security fixes it includes. Each version has a page of its own.",
    waitlistDescription: "Sync between your devices and a VPN run by Saqr Tech are paid features of Sadim. Neither is on sale and no price is set. Leave an email to hear once one opens.",
    shareBy: "by Saqr Tech",
    shareAlt: "Sadim's mark and name, with the line A web browser that blocks ads and trackers. Below it: Beta for Windows and Linux. By Saqr Tech.",
    shareAltBoth: "Sadim's mark and its two names, Sadim and سديم, with the lines A web browser that blocks ads and trackers. and متصفح ويب يحظر الإعلانات والمتتبعات. By Saqr Tech.",
    skip: "Skip to content",
    navFeatures: "Features",
    navPrivacy: "Privacy",
    navWhatsNew: "What's new",
    navDownload: "Download",
    navUpdateLog: "Update log",
    navCompany: "Saqr Tech",
    switchLang: "العربية",
    themeDark: "Dark theme",

    channel: "Beta for Windows and Linux",
    heroTitle: "Sadim",
    heroLine: "A web browser that blocks ads and trackers.",
    heroAlt: "Sadim with tabs above the address bar, on the Wikipedia page Nebula.",
    shotNote: "Screenshots of Sadim on Linux, December 2026.",
    ctaWindows: "Download the beta for Windows",
    ctaWindowsRelease: "Download Sadim for Windows",
    ctaLinux: "Download the beta for Linux",
    ctaLinuxRelease: "Download Sadim for Linux",
    pendingTitle: "The beta is not released yet",
    pendingBody: "When it is released, download buttons for Windows and Linux appear here.",
    pendingPlanned: "What the beta includes",

    facts: [
      ["shield", "shieldCheck", "SShield blocks ads and trackers"],
      ["tabs", "panelLeft", "Tabs on top or in a sidebar"],
      ["tor", "globeLock", "A private window through Tor"],
      ["newtab", "appWindow", "A new tab without tiles"],
    ],

    features: [
      {
        id: "shield",
        shot: "shield",
        title: "SShield is built into Sadim",
        body: "SShield blocks ads, trackers and harmful sites before they load. It downloads signed lists every 6 hours and urgent rules every 30 minutes.",
        points: [
          "A number beside the address shows how many requests it stopped on this page.",
          "The site panel lists what it stopped by type, and the blocked servers.",
          "If a site breaks, one switch turns SShield off there for an hour. Then Sadim asks whether the site works.",
        ],
        alt: "The site panel on a recipe site: SShield is on for this site, 5 ads and 47 trackers stopped, with the servers it blocked.",
      },
      {
        id: "tabs",
        shot: "sidebar",
        title: "Tabs on top or in a sidebar",
        body: "Tabs start above the address bar. A switch in Settings or the tab menu moves them to a sidebar and back.",
        points: [
          "With tabs in the sidebar, the address field stays in the toolbar and pinned tabs sit in a grid.",
          "A tab group appears as a folder you open and fold.",
          "Spaces at the bottom of the sidebar keep work tabs apart from home tabs.",
        ],
        alt: "Sadim with tabs in a sidebar on the left and the address field in the toolbar above the Wikipedia page Nebula.",
      },
      {
        id: "tor",
        shot: "tor",
        title: "A private window through Tor",
        body: "Alt+Shift+N opens a separate window that reaches every site through the Tor network. Sites see the address of a Tor relay.",
        points: [
          "Each site gets its own Tor circuit.",
          "If your network blocks Tor, add a bridge in Settings or on the connection page.",
          "When you close every Tor window, Sadim keeps nothing from them.",
        ],
        extraTitle: "Your own VPN",
        extra: "Add a WireGuard file or a proxy in Settings, and choose what goes through it: one window, a container, private windows or everything. Sadim does not provide a VPN service. If the connection drops, pages do not load outside it.",
        alt: "A Sadim window through Tor: the connection page says Connected to the Tor network, with the security level below.",
      },
      {
        id: "newtab",
        shot: "newtab",
        title: "A new tab without tiles",
        body: "The new tab has Nour's search box, the time, the weather and what SShield stopped today. It has no site tiles, and no news unless you turn it on.",
        points: [
          "The weather is one request to Nour, and it is never sent from a private or Tor window.",
        ],
        alt: "Sadim's new tab: Good morning, the time and the weather, SShield's state, the mark and Nour's search box.",
      },
      {
        id: "settings",
        shot: "settings",
        title: "A tile for each feature in Settings",
        body: "Settings, General starts with the Built into Sadim tiles: one per feature, showing its state and opening it in one click.",
        points: [],
        alt: "Sadim's Settings, General: the Built into Sadim tiles, one per feature with its state.",
      },
    ],

    statsTitle: "SShield today",
    statsLead: "Counted in the signed block lists Sadim downloads.",
    statBlockRules: "rules that block ads and trackers",
    statDangerous: "dangerous sites and links Sadim warns you about",
    statLists: "lists, updated {date}",

    moreTitle: "Also in Sadim",
    more: [
      ["newChat", "Wasl in the sidebar", "Saqr Tech's assistant opens beside the page with Ctrl+Alt+W. It reads a page after you attach it."],
      ["search", "Search with Nour", "Nour, Saqr Tech's search engine, is the default. You can pick another in Settings."],
      ["languages", "Retype", "If you type on the other keyboard layout, such as lvpfh, the field's menu offers to retype it as مرحبا. This happens on your device."],
      ["gauge", "Memory saver", "Unloads tabs you have not used for a while. Each tab keeps its place, title and scroll position."],
      ["power", "Energy saver", "On battery, Sadim lowers the frame rate and background timers."],
      ["arrowLeftRight", "Import from another browser", "Move bookmarks, history and passwords from another browser on this computer. From a sidebar browser, spaces become containers and folders become tab groups."],
      ["command", "Actions", "Press F2 or type > in the address bar to search tabs, settings and tools."],
      ["puzzle", "Signed add-ons", "Unsigned add-ons do not install, and this check cannot be turned off."],
      ["rotateCw", "Automatic updates", "Sadim checks for updates every 6 hours and installs them in the background, then shows you what changed."],
    ],

    privacyTitle: "What Sadim sends",
    privacyLead: "These are the connections Sadim makes on its own, and what each one carries.",
    privacyHead: ["Connection", "When", "What it carries"],
    privacyRows: [
      ["Update check", "Every 6 hours, to GitHub", "The channel and version in the address. No identifier."],
      ["SShield's lists", "Every 30 minutes and every 6 hours", "Plain requests with no cookies and nothing about you."],
      ["Security lists", "At start, then regularly, from Mozilla's servers", "Revoked certificates, blocked add-ons and tracking protection lists."],
      ["New tab weather", "At most once every 30 minutes", "Your connection's address, as any site sees it. Never sent from a private or Tor window."],
      ["Picture of the day", "Once a day, from Wikimedia", "The date and the picture width that suits your screen size, nothing else."],
      ["Saqr ID", "When you choose to sign in", "Your sign-in on the Saqr ID page, then a one-time code for Sadim. Never sent from a private or Tor window."],
      ["Wasl", "When you send a message or sign out", "Your message and the pages you attach."],
      ["Crash summary", "After a crash, when you choose to send it", "The version, the system and the call stack. No page address."],
    ],
    privacyNot: "Sadim does not send usage data, ad requests, or search suggestions before you type.",
    privacyMore: "The full list as measured, with every server name",
    privacyPageLink: "The full privacy policy",

    privacyPageTitle: "Privacy policy",
    privacyPageLead: "What Sadim keeps on your device, what it sends and to whom, and the setting that turns each connection off.",
    privacyUpdated: "Last updated {date}.",
    privacyLocalTitle: "What stays on your device",
    privacyLocal: "Your history, bookmarks, passwords, open tabs, downloads and settings stay on your device. Sadim itself has no account and no sync; when you choose to, it signs in once with your Saqr ID, for the Wasl panel and Saqr Tech's sites.",
    privacySendsTitle: "What Sadim sends, and to whom",
    privacySendsLead: "These are all the connections Sadim makes on its own.",
    privacyWhen: "When",
    privacyWhat: "What it receives",
    privacyOff: "To turn it off",
    privacyConnections: [
      ["Nour, Saqr Tech's search engine", "When you search from the address bar, and as you type, for suggestions.", "The words you typed and your connection's address.", "In Settings, Search, pick another search engine or turn search suggestions off."],
      ["Nour, for the new tab's weather", "While a new tab is open, at most once every 30 minutes. Never from a private or Tor window.", "Your connection's address, and a city's position if you picked one.", "In Customize new tab, turn Weather off."],
      ["Nour, for the new tab's news", "If you turn News on, which starts off. At most once every 30 minutes, never from a private or Tor window.", "The interface language, a fixed search word, and your connection's address.", "In Customize new tab, turn News off."],
      ["Wikimedia Commons", "Once a day, for the new tab's picture.", "The date and the picture width that suits your screen size, nothing else.", "In Customize new tab, pick the Plain or Sadim background."],
      ["SShield's list server", "Every 30 minutes and every 6 hours.", "Nothing about you. Sadim downloads signed block lists from it, with no cookies.", "In Settings, SShield, turn off Block ads, trackers and harmful sites. Blocking stops too."],
      ["GitHub, where Sadim's releases are published", "Every 6 hours, to check for updates.", "The version, channel and system in the address. No identifier.", "The check stays on so security fixes reach you. In Settings, General, Updates, you choose whether updates install on their own."],
      ["Saqr ID, the account for Saqr Tech's products", "When you choose Sign in with Saqr ID in the Wasl panel, in Settings or on the welcome screens. Never from a private or Tor window.", "Your sign-in on the Saqr ID page, in a tab, then a one-time code that Sadim trades for a session. Saqr ID keeps its own cookie, so Saqr Tech's sites you open in Sadim sign you in.", "Do not sign in. Once signed in, choose Sign out of Saqr ID in Settings, then sign out on the Saqr ID site too."],
      ["Wasl, Saqr Tech's assistant", "When you send Wasl a message, and when you sign out.", "Your message and the pages you attach, with your session. Signing out asks Wasl to end the session, and Sadim forgets it even if Wasl cannot be reached.", "Sadim sends nothing to Wasl until you sign in. The Wasl service has its own terms."],
      ["Saqr Tech's crash server", "Only after a crash, and when you choose to send the summary.", "The version, the system and where in Sadim's code it crashed. No page address, nothing from memory.", "Nothing is sent unless you tick the send box, which starts unticked."],
      ["Mozilla's servers", "At start, then on Mozilla's schedule.", "Requests for security and blocking lists, revoked certificates, translation models, notifications from sites you allowed, and the video playback components. Widevine comes from Google.", "Most are needed for security. The full list names each connection and the setting that controls it."],
    ],
    privacyNeverTitle: "What Sadim does not send",
    privacyNever: "Sadim collects no usage data and runs no studies, and no setting turns them on.",
    privacyCrashTitle: "Crash summaries",
    privacyCrash: "After a crash, Sadim asks whether to send a summary to Saqr Tech. The send box starts unticked, so nothing is sent unless you tick it.",
    privacyCrashKept: "Saqr Tech keeps a daily count for each crash, with no address or identifier. Send crash summaries without asking, in Settings, Privacy and Security, is off unless you turn it on.",
    privacyOthersTitle: "Websites and add-ons",
    privacyOthers: "Websites you visit receive what any browser sends them. Add-ons you install have their own policies.",
    privacySiteTitle: "This website",
    privacySite: "Cloudflare serves this website for Saqr Tech, and the site sets no cookies and loads no scripts, fonts or pictures from other sites. The pages ask Wasl, Saqr Tech's assistant, for the current words of the panel under the header, with no cookie and nothing about you or the page you are reading. Your language and light or dark choices, and a panel you closed, stay in your browser's storage for this site.",
    privacyWaitlist: "The paid features waitlist keeps what its page lists, whether you confirmed, and a random code for the links in its emails. It keeps nothing else.",
    privacyContactTitle: "Contact",
    privacyContact: "Saqr Tech publishes Sadim and this policy. Write to Saqr Tech with any question about it.",
    privacyContactCompany: "Contact Saqr Tech",
    privacySecurity: "How to report a security problem",
    privacyIssues: "Report a bug on GitHub",

    newTitle: "New in Sadim",
    newAll: "The full update log",
    channelBeta: "Beta",
    channelRelease: "Release",
    autoSecurity: "The latest security fixes for the engine ({esr}).",

    downloadTitle: "Try the beta",
    downloadTitleRelease: "Download Sadim",
    downloadPageTitle: "Download Sadim",
    downloadPageLead: "Choose your system. Every file is listed with its size and SHA-256 checksum.",
    detected: "It looks like you use {os}.",
    detectedOther: "There are no files for your system. These systems have files:",
    notReleased: "Not released yet",
    version: "Version {version}",
    betaVersion: "Beta, version {version}",
    windows: "Windows 10 and 11, 64\u2011bit",
    linux: "Linux, 64\u2011bit",
    windowsName: "Windows",
    linuxName: "Linux",
    installerAr: "Installer in Arabic",
    installerEn: "Installer in English",
    portable: "Without an installer (zip)",
    linuxPackage: "tar.xz package",
    size: "{size} MB",
    checksum: "SHA-256 checksum",
    allFiles: "All files and checksums",
    filesTitle: "Files",
    installTitle: "Installing",
    installSteps: [
      "Download the installer in your language.",
      "Run it. Sadim installs for your account, with no administrator rights.",
      "After that, Sadim updates itself and tells you what changed.",
    ],
    linuxSteps: [
      "Download the package, then extract it and add the menu entry for your account:",
      "~/.local/bin must be on your PATH, as it is on most desktops.",
    ],
    unsigned: "The files are not signed yet, so Windows may stop the installer with a Windows protected your PC window. Choose More info, then Run anyway.",
    // What each system needs (docs/INSTALL.md, "What Sadim needs"): the
    // newest glibc and libstdc++ symbols the Linux build's binaries ask for,
    // and the space the extracted files take, about 370 MB on Linux and 411 MB
    // on Windows for 153.9.0.1b1.
    needsTitle: "What it needs",
    windowsNeeds: "About 400 MB of disk space.",
    linuxNeeds: "An x86-64 Linux with GTK 3, glibc 2.18 or newer and the C++ library of GCC 9 or newer (Ubuntu 20.04 and Debian 11 have both), and about 400 MB of disk space.",
    // A phone or another system with no file: shown by download.js under the
    // home page's button.
    noFiles: "There are no files for this device. Sadim runs on Windows and Linux computers.",
    checkTitle: "Check your file",
    checkBody: "Every file comes from Sadim's release page on GitHub, with its SHA-256 checksum. Compare it with the checksum of your file before you run it.",
    checkLinux: "Linux, in a terminal",
    checkWindows: "Windows, in PowerShell",
    releasesLink: "Every release and its files on GitHub",
    notesTitle: "Release notes",
    notesBody: "What each version adds, and its security fixes, are in the update log.",
    otherTitle: "All systems",
    techTitle: "Updates",
    techRows: [
      "Every update is signed with Sadim's key, and Sadim installs none that fails the check.",
    ],

    footBy: "{name} by {operator}",
    footDownload: "Download",
    footSadim: "Sadim",
    footSource: "Source code",
    footLanguage: "Language",
    footLicence: "Licence",
    footNetwork: "What Sadim sends",
    footWaitlist: "Paid features waitlist",
    footHelp: "Help",
    helpCentre: "Help centre",
    helpCommunity: "Community",
    helpFeedback: "Feedback",
    helpSecurity: "Report a security problem",
    helpEmail: "Email us",
    footCompany: "Company",
    companyAbout: "About Saqr Tech",
    companyNews: "News",
    companyContact: "Contact",
    footFamily: "Products",
    familyWasl: "Wasl",
    familyNour: "Nour",
    familySShield: "SShield",
    familyIcons: "Saqr Icons",
    footLegal: "Legal",
    legalCompanyPrivacy: "Saqr Tech privacy",
    legalCompanyTerms: "Saqr Tech terms",

    waitlistTitle: "Paid features",
    waitlistLead: "These features cost a fee. They are not on sale yet, and no price is set.",
    waitlistPanelClose: "Close",
    waitlistFeatures: [
      ["sync", "bookmark", "Sync between your devices", "The same bookmarks on every computer where you use Sadim. Sync starts with bookmarks.", ""],
      ["vpn", "server", "A VPN run by Saqr Tech", "Sadim's traffic goes through servers that Saqr Tech runs. You turn it on in Settings.", "You can already add your own WireGuard file or proxy in Settings."],
    ],
    waitlistFormTitle: "Join the waitlist",
    waitlistEmail: "Email address",
    waitlistPick: "Features",
    waitlistHoneypot: "Leave this field empty",
    waitlistButton: "Join the waitlist",
    waitlistPromise: "We send you one email to confirm, then one when it opens. Every email has a link to leave.",
    waitlistKept: "The list keeps your address, the features you picked, the page's language, and the dates you joined and were emailed.",
    waitlistLeave: "Your address is deleted if you do not confirm it within 7 days of the confirm email, and 12 months after the email that a feature is open.",
    waitlistJoinedTitle: "Confirm your address",
    waitlistJoinedBody: "We will send you an email with a link to confirm. Nothing else is sent to you until you confirm.",
    waitlistRetryTitle: "The address was not added",
    waitlistRetryBody: "Check the address and pick at least one feature. If you sent the form several times, try again in an hour.",
    waitlistBack: "Back to the waitlist",
    waitlistConfirmedTitle: "You are on the waitlist",
    waitlistConfirmedBody: "We send you one email when the feature opens. It has a link to leave the list.",
    waitlistLeftTitle: "You have left the waitlist",
    waitlistLeftBody: "Your address was deleted from every feature's list. Nothing more is sent to you.",
    waitlistExpiredTitle: "This link no longer works",
    waitlistExpiredBody: "An address is deleted if it is not confirmed within 7 days of the confirm email. You can join again from the waitlist page.",
    waitlistLeaveTitle: "Leave the waitlist",
    waitlistLeaveBody: "Your address is deleted from every feature's list, and nothing more is sent to you.",
    waitlistLeaveButton: "Leave the waitlist",

    logTitle: "Update log",
    logIntro: "Every version of Sadim, and what changed in each.",
    logEmpty: "No version is released yet.",
    planned: "Planned",
    draftNotice: "This version is not released yet. This page shows what is planned for it.",
    whatsNew: "What's new in Sadim {version}",
    updatedFrom: "Sadim was updated from version {from}.",
    released: "Released on {date}",
    betaDescription: "Sadim {version}, a beta released on {date}.",
    releaseDescription: "Sadim {version}, released on {date}.",
    stepOf: "Step {n} of {total}",
    back: "Back",
    next: "Next",
    showAll: "Show all",
    where: "Where to find it: {where}",
    securityTitle: "Security",
    securityBody: "This version includes the security fixes in Firefox ESR {esr}.",
    advisory: "Mozilla's security advisory",
    releaseFiles: "Release page and files",
    allVersions: "All versions",
    notFoundTitle: "Page not found",
    notFoundBody: "There is no page at this address.",
    home: "Home",
    footer: "Sadim is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. Sadim's source code is available under the Mozilla Public License 2.0.",
  },
};
