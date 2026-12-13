// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs) and tell the same story in the same
// order: what Sadim is, what it does (SShield, tabs on top or in a sidebar,
// the private window through Tor, Arabic and English), the screenshots that
// show it, then the download. Each language says the same facts and nothing
// more.
//
// Voice (owner, 2026-12-13): short, flat statements, one fact each. No
// taglines, no hype words, no exclamation marks, no "free" or "independent",
// no "X, not Y", no dashes. Every claim names something the browser already
// has, and the picture beside it is a screenshot of that thing in a built
// Sadim (site/assets/shots/README.md): SShield (components/sadimshield,
// docs/SHIELD.md), the tab layouts (tabs/), the new tab (homepage/), the Tor
// window (components/tor), the VPN (vpn/), Retype and the address bar actions
// (features/), the memory and energy savers (components/sadimperformance),
// the importer (arcimport/), the Wasl panel (extensions/wasl), Nour
// (search/), what Sadim sends (docs/NETWORK.md), the figures of
// docs/PERFORMANCE.md with their method, and Settings. No other browser or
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
    title: "سديم: متصفح يحجب الإعلانات وأدوات التتبع. نسخة تجريبية لويندوز ولينكس",
    titleRelease: "سديم: متصفح يحجب الإعلانات وأدوات التتبع",
    description: "سديم متصفح يحجب الإعلانات وأدوات التتبع، بالعربية والإنجليزية. التبويبات في الأعلى أو في شريط جانبي، والنافذة الخاصة تتصل عبر شبكة تور.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "الميزات",
    navPrivacy: "الخصوصية",
    navWhatsNew: "الجديد",
    navDownload: "تنزيل",
    navUpdateLog: "سجل التحديثات",
    switchLang: "English",
    themeDark: "الوضع الداكن",

    // The hero (site/lib/pages.mjs homePage): what Sadim is, what it does,
    // the download that names the reader's system, then Sadim itself.
    channel: "نسخة تجريبية لويندوز ولينكس",
    heroTitle: "سديم متصفح يحجب الإعلانات وأدوات التتبع",
    heroLead: "يعمل على ويندوز ولينكس، بالعربية والإنجليزية. التبويبات في الأعلى أو في شريط جانبي، والنافذة الخاصة تتصل عبر شبكة تور.",
    heroAlt: "سديم والتبويبات فوق شريط العنوان، على صفحة «سديم» في ويكيبيديا.",
    shotNote: "الصور من نسخة اختبار لسديم على لينكس، ديسمبر 2026.",
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaWindowsRelease: "نزّل سديم لويندوز",
    ctaLinux: "نزّل النسخة التجريبية للينكس",
    ctaLinuxRelease: "نزّل سديم للينكس",
    ctaOther: "أنظمة أخرى وكل الملفات",
    ctaSource: "الشيفرة المصدرية على GitHub",
    // Until the beta's release is published, in place of the buttons.
    pendingTitle: "لم تصدر النسخة التجريبية بعد",
    pendingBody: "عند صدورها تظهر هنا أزرار التنزيل لويندوز ولينكس.",
    pendingPlanned: "ما في النسخة التجريبية",

    // The strip under the hero: one line per feature row, each a link, in
    // the rows' order.
    facts: [
      ["shield", "shieldCheck", `${SSHIELD_AR} يحجب الإعلانات وأدوات التتبع`],
      ["tabs", "panelLeft", "التبويبات في الأعلى أو في شريط جانبي"],
      ["tor", "globeLock", "نافذة خاصة عبر تور"],
      ["languages", "languages", "العربية والإنجليزية في كل الواجهة"],
    ],

    // The feature rows, picture and words side by side. `shot` names the
    // screenshot (site/assets/shots/<shot>-<lang>-<scheme>-<width>.webp);
    // "tabs-other" is the tabs picture in the other language.
    features: [
      {
        id: "shield",
        shot: "shield",
        title: `${SSHIELD_AR} مدمج في سديم`,
        body: `يحجب ${SSHIELD_AR} الإعلانات وأدوات التتبع والمواقع الضارة قبل تحميلها. يعمل بقوائم موقعة تتحدث تلقائيا.`,
        points: [
          "بجانب العنوان رقم يبين عدد الطلبات التي أوقفها في هذه الصفحة.",
          "تعرض لوحة الموقع ما أوقفه حسب النوع، وأسماء الخوادم المحجوبة.",
          `إذا تعطل موقع، يوقف مفتاح واحد ${SSHIELD_AR} فيه لمدة ساعة. بعدها يسألك سديم هل يعمل الموقع.`,
        ],
        alt: `لوحة الموقع على موقع وصفات: ${SSHIELD_AR} يعمل في هذا الموقع، وأوقف 3 إعلانات و5 أدوات تتبع، وتحتها أسماء الخوادم.`,
      },
      {
        id: "tabs",
        shot: "sidebar",
        title: "التبويبات في الأعلى أو في شريط جانبي",
        body: "تبدأ التبويبات فوق شريط العنوان. مفتاح في الإعدادات أو في قائمة التبويب ينقلها إلى شريط جانبي ويعيدها.",
        points: [
          "في الشريط الجانبي يكون حقل العنوان في الأعلى، والتبويبات المثبتة في شبكة.",
          "تظهر مجموعة التبويبات على شكل مجلد تفتحه وتطويه.",
          "المساحات في أسفل الشريط تفصل تبويبات العمل عن تبويبات البيت.",
        ],
        alt: "سديم والتبويبات في شريط جانبي على اليمين، وحقل العنوان في أعلاه، بجانب صفحة «سديم» في ويكيبيديا.",
      },
      {
        id: "tor",
        shot: "tor",
        title: "نافذة خاصة عبر تور",
        body: "يفتح Alt+Shift+N نافذة منفصلة تتصل بكل موقع عبر شبكة تور. يرى الموقع عنوان أحد خوادم تور.",
        points: [
          "لكل موقع مسار اتصال خاص به في تور.",
          "إذا كانت شبكتك تحجب تور، أضف جسرا من الإعدادات أو من صفحة الاتصال.",
          "عند إغلاق كل نوافذ تور لا يحتفظ سديم بشيء منها.",
        ],
        extraTitle: `شبكة ${iso("VPN")} خاصة بك`,
        extra: `أضف ملف ${iso("WireGuard")} أو خادما وسيطا في الإعدادات، واختر ما يمر عبره: نافذة، أو حاوية، أو النوافذ الخاصة، أو كل شيء. سديم لا يقدم خدمة ${iso("VPN")}. وإذا انقطع الاتصال لا تفتح الصفحات خارجه.`,
        alt: "نافذة سديم عبر تور: صفحة الاتصال تقول «متصل بشبكة تور»، وتحتها مستوى الأمان.",
      },
      {
        id: "languages",
        shot: "tabs-other",
        title: "العربية والإنجليزية في كل الواجهة",
        body: "كل قائمة ولوحة وصفحة في سديم متوفرة باللغتين. بالعربية تتجه النافذة كلها من اليمين إلى اليسار، وتبقى عناوين المواقع من اليسار إلى اليمين.",
        points: [
          "إذا كتبت بتخطيط لوحة المفاتيح الآخر، مثل lvpfh، تجد في قائمة الحقل خيارا يعيد كتابتها «مرحبا». يحدث ذلك على جهازك.",
          "اختر اللغة عند إعداد سديم أو من الإعدادات. اللغات الأخرى حزم موقعة تثبتها عند الحاجة.",
        ],
        alt: "سديم بالإنجليزية والتبويبات فوق شريط العنوان، على صفحة Nebula في ويكيبيديا.",
      },
      {
        id: "newtab",
        shot: "newtab",
        title: "تبويب جديد بلا مربعات",
        body: `في التبويب الجديد خانة البحث في نور، والساعة والطقس، وما أوقفه ${SSHIELD_AR} اليوم. لا توجد مربعات مواقع، ولا أخبار إلا إذا شغلتها.`,
        points: [
          "نور هو محرك البحث الافتراضي، ويقترح عليك أثناء الكتابة. يمكنك اختيار غيره من الإعدادات.",
          "الطقس طلب واحد إلى نور، ولا يرسل من نافذة خاصة أو نافذة تور.",
        ],
        alt: `التبويب الجديد في سديم: «صباح الخير»، والساعة والطقس، وحالة ${SSHIELD_AR}، والشعار وخانة البحث في نور.`,
      },
      {
        id: "settings",
        shot: "settings",
        title: "كل الميزات في مكان واحد",
        body: "يبدأ قسم «عام» في الإعدادات بمربعات «مدمج في سديم»: مربع لكل ميزة، يعرض حالتها ويفتحها بنقرة.",
        points: [],
        alt: "إعدادات سديم، قسم «عام»: مربعات «مدمج في سديم» لكل ميزة وحالتها.",
      },
    ],

    statsTitle: `${SSHIELD_AR} اليوم`,
    statsLead: "أرقام من قوائم الحجب الموقعة التي يحمّلها سديم. تتجدد مع كل نشر لهذا الموقع.",
    statBlockRules: "قاعدة تحجب الإعلانات وأدوات التتبع",
    statDangerous: "موقع ورابط خطير يحذرك سديم منه",
    statLists: "قائمة، آخر تحديث {date}",

    // The rest, one icon each (site/lib/icons.mjs).
    moreTitle: "وفي سديم أيضا",
    more: [
      ["newChat", "وصل في الشريط الجانبي", "مساعد صقر تك، يفتح بجانب الصفحة بالاختصار Ctrl+Alt+W. يقرأ الصفحة بعد أن ترفقها."],
      ["search", "البحث في نور", "نور محرك البحث الافتراضي، ويعمل بالعربية والإنجليزية."],
      ["gauge", "موفر الذاكرة", "يفرغ التبويبات التي لم تستخدمها منذ مدة. يبقى كل تبويب في مكانه بعنوانه وموضع القراءة."],
      ["power", "موفر الطاقة", "عند العمل على البطارية يخفض سديم معدل الإطارات ومؤقتات الخلفية."],
      ["arrowLeftRight", "انقل متصفحك إلى سديم", "انقل العلامات والسجل وكلمات المرور من متصفح آخر على جهازك. ومن متصفح بشريط جانبي تصبح المساحات حاويات، والمجلدات مجموعات تبويبات."],
      ["command", "الإجراءات", "اضغط F2 أو اكتب > في شريط العنوان للبحث في التبويبات والإعدادات والأدوات."],
      ["puzzle", "إضافات موقعة", "لا تثبت أي إضافة غير موقعة، ولا يمكن إيقاف هذا الفحص."],
      ["rotateCw", "تحديث تلقائي", "يبحث سديم عن التحديثات كل 6 ساعات ويثبتها في الخلفية، ثم يعرض لك ما تغير."],
    ],

    // What Sadim sends (docs/NETWORK.md).
    privacyTitle: "ما يرسله سديم",
    privacyLead: "هذه الاتصالات التي يجريها سديم من تلقاء نفسه، وما يحمله كل منها. سديم لا يقيس طريقة استخدامك له.",
    privacyHead: ["الاتصال", "متى", "ما يحمله"],
    privacyRows: [
      ["التحقق من التحديثات", "كل 6 ساعات، إلى GitHub", "القناة والإصدار في العنوان، دون أي معرف."],
      [`قوائم ${SSHIELD_AR}`, "كل 30 دقيقة وكل 6 ساعات", "طلبات عادية دون ملفات تعريف الارتباط، ولا شيء عنك."],
      ["قوائم الأمان", "عند التشغيل ثم بانتظام، من خوادم Mozilla", "الشهادات الملغاة، والإضافات المحظورة، وقوائم الحماية من التتبع."],
      ["طقس التبويب الجديد", "مرة كل 30 دقيقة على الأكثر", "عنوان اتصالك كما يراه أي موقع. لا يرسل من نافذة خاصة أو نافذة تور."],
      ["صورة اليوم", "مرة في اليوم، من ويكيميديا", "التاريخ، ولا شيء غيره."],
      ["وصل", "عند تسجيل الدخول أو إرسال رسالة", "رسالتك والصفحات التي ترفقها."],
      ["ملخص العطل", "بعد العطل، عندما تختار إرساله", "الإصدار والنظام ومكدس الاستدعاءات، دون عنوان الصفحة."],
    ],
    privacyNot: "لا يرسل سديم بيانات الاستخدام، ولا طلبات إعلانات، ولا اقتراحات بحث قبل أن تكتب.",
    privacyMore: "القائمة الكاملة كما قيست، مع اسم كل خادم",

    speedTitle: "أرقام مقيسة، مع طريقة القياس",
    speedLead: "قيست هذه الأرقام على جهاز اختبار واحد، وقد تختلف على جهازك.",
    speedRows: [
      ["679", "ملي ثانية", "للتشغيل البارد", "الوسيط من 10 مرات"],
      ["207", "ملي ثانية", "حتى يبدأ رسم التبويب الجديد", "الوسيط من 5 جولات"],
      ["1,107.6", "ميغابايت", "من الذاكرة مع فتح صفحات قائمة الاختبار", "الوسيط من 3 جولات"],
      ["22.7", "", "في \u2066Speedometer 3.1\u2069", "الوسيط من 3 جولات على نواتين"],
    ],
    speedMethod: "أوبونتو 24.04 تحت Xvfb دون معالج رسوميات، على نواتين و4 غيغابايت من الذاكرة، بنسخة لينكس \u2066a5237f7\u2069، في 11 ديسمبر 2026.",
    speedMore: "طريقة القياس وكل الأرقام",

    newTitle: "الجديد في سديم",
    newAll: "سجل التحديثات كاملا",
    channelBeta: "تجريبي",
    channelRelease: "إصدار",
    autoSecurity: "أحدث إصلاحات الأمان في المحرك \u2066{esr}\u2069.",

    // Download: the home page's section and the download page.
    downloadTitle: "جرّب النسخة التجريبية",
    downloadTitleRelease: "نزّل سديم",
    downloadLead: "النسخة التجريبية لويندوز ولينكس. تضاف الأنظمة الأخرى هنا عندما تتوفر ملفاتها.",
    downloadPageTitle: "نزّل سديم",
    downloadPageLead: "اختر نظامك. لكل ملف حجمه وبصمته، ولكل إصدار صفحة في سجل التحديثات.",
    detected: "يبدو أنك تستخدم {os}.",
    detectedOther: "لا توجد ملفات لنظامك بعد. هذه الأنظمة لها ملفات:",
    notReleased: "لم تصدر بعد",
    version: "الإصدار \u2066{version}\u2069",
    betaVersion: "نسخة تجريبية، الإصدار \u2066{version}\u2069",
    windows: "ويندوز 10 و11، 64\u00a0بت",
    linux: "لينكس، 64\u00a0بت",
    macos: "macOS",
    android: "أندرويد",
    windowsName: "ويندوز",
    linuxName: "لينكس",
    platformPlanned: "مخطط له",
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
    unsigned: "الملفات غير موقعة بعد، لذلك قد يعرض ويندوز تحذيرا قبل تشغيل المثبت.",
    checkTitle: "تحقق من الملف",
    checkBody: "كل ملف من صفحة إصدار سديم على GitHub، ومعه بصمة SHA-256. قارنها ببصمة الملف الذي نزّلته قبل تشغيله.",
    notesTitle: "ملاحظات الإصدار",
    notesBody: "ما يضيفه كل إصدار، وإصلاحات الأمان فيه، في سجل التحديثات.",
    otherTitle: "كل الأنظمة",
    techTitle: "التفاصيل التقنية",
    techRows: [
      "محرك بدعم ممتد يتلقى كل إصلاحات الأمان.",
      "التحديثات ملفات MAR موقعة بمفتاح سديم، ولا يثبت سديم تحديثا لا يطابق التوقيع.",
      "لا يجمع سديم بيانات الاستخدام، ولا يرسل ملخص عطل إلا بموافقتك.",
    ],

    footDownload: "التنزيل",
    footSadim: "سديم",
    footSource: "الشيفرة المصدرية",
    footLanguage: "اللغة",
    footLicence: "الرخصة",
    footNetwork: "ما يرسله سديم",

    logTitle: "سجل التحديثات",
    logIntro: "كل إصدارات سديم، وما تغير في كل منها.",
    logEmpty: "لم يصدر أي إصدار بعد.",
    planned: "مخطط",
    draftNotice: "لم يصدر هذا الإصدار بعد. تعرض هذه الصفحة ما هو مخطط له.",
    whatsNew: "الجديد في سديم \u2066{version}\u2069",
    updatedFrom: "تم تحديث سديم من الإصدار \u2066{from}\u2069.",
    released: "صدر في {date}",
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
    footer: "سديم من صقر تك. مبني على Firefox ESR، ولا يرتبط رسميا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. الشيفرة المصدرية متاحة بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    title: "Sadim: a browser that blocks ads and trackers. Beta for Windows and Linux",
    titleRelease: "Sadim: a browser that blocks ads and trackers",
    description: "Sadim is a browser that blocks ads and trackers, in Arabic and English. Tabs go on top or in a sidebar, and the private window connects through the Tor network.",
    skip: "Skip to content",
    navFeatures: "Features",
    navPrivacy: "Privacy",
    navWhatsNew: "What's new",
    navDownload: "Download",
    navUpdateLog: "Update log",
    switchLang: "العربية",
    themeDark: "Dark theme",

    channel: "Beta for Windows and Linux",
    heroTitle: "Sadim is a browser that blocks ads and trackers",
    heroLead: "It runs on Windows and Linux, in Arabic and English. Tabs go on top or in a sidebar, and the private window connects through the Tor network.",
    heroAlt: "Sadim with tabs above the address bar, on the Wikipedia page Nebula.",
    shotNote: "Pictures from a test build of Sadim on Linux, December 2026.",
    ctaWindows: "Download the beta for Windows",
    ctaWindowsRelease: "Download Sadim for Windows",
    ctaLinux: "Download the beta for Linux",
    ctaLinuxRelease: "Download Sadim for Linux",
    ctaOther: "Other systems and all files",
    ctaSource: "Source code on GitHub",
    pendingTitle: "The beta is not released yet",
    pendingBody: "When it is released, download buttons for Windows and Linux appear here.",
    pendingPlanned: "What the beta includes",

    facts: [
      ["shield", "shieldCheck", "SShield blocks ads and trackers"],
      ["tabs", "panelLeft", "Tabs on top or in a sidebar"],
      ["tor", "globeLock", "A private window through Tor"],
      ["languages", "languages", "Arabic and English throughout"],
    ],

    features: [
      {
        id: "shield",
        shot: "shield",
        title: "SShield is built into Sadim",
        body: "SShield blocks ads, trackers and harmful sites before they load. It works from signed lists that update automatically.",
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
          "In the sidebar, the address field is at the top and pinned tabs sit in a grid.",
          "A tab group appears as a folder you open and fold.",
          "Spaces at the bottom of the sidebar keep work tabs apart from home tabs.",
        ],
        alt: "Sadim with tabs in a sidebar on the left and the address field at its top, beside the Wikipedia page Nebula.",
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
        id: "languages",
        shot: "tabs-other",
        title: "Arabic and English throughout",
        body: "Every menu, panel and page in Sadim is in both languages. In Arabic the whole window runs right to left, and web addresses stay left to right.",
        points: [
          "If you type on the other keyboard layout, such as lvpfh, the field's menu offers to retype it as مرحبا. This happens on your device.",
          "Choose the language when you set up Sadim, or in Settings. Other languages are signed language packs you install when you need them.",
        ],
        alt: "Sadim in Arabic with tabs above the address bar, starting on the right, on the Arabic Wikipedia page about nebulae.",
      },
      {
        id: "newtab",
        shot: "newtab",
        title: "A new tab without tiles",
        body: "The new tab has Nour's search box, the time, the weather and what SShield stopped today. It has no site tiles, and no news unless you turn it on.",
        points: [
          "Nour is the default search engine and suggests as you type. You can pick another in Settings.",
          "The weather is one request to Nour, and it is never sent from a private or Tor window.",
        ],
        alt: "Sadim's new tab: Good morning, the time and the weather, SShield's state, the mark and Nour's search box.",
      },
      {
        id: "settings",
        shot: "settings",
        title: "Every feature in one place",
        body: "Settings, General starts with the Built into Sadim tiles: one per feature, showing its state and opening it in one click.",
        points: [],
        alt: "Sadim's Settings, General: the Built into Sadim tiles, one per feature with its state.",
      },
    ],

    statsTitle: "SShield today",
    statsLead: "Figures from the signed block lists Sadim downloads. They refresh each time this site is published.",
    statBlockRules: "rules that block ads and trackers",
    statDangerous: "dangerous sites and links Sadim warns you about",
    statLists: "lists, updated {date}",

    moreTitle: "Also in Sadim",
    more: [
      ["newChat", "Wasl in the sidebar", "Saqr Tech's assistant opens beside the page with Ctrl+Alt+W. It reads a page after you attach it."],
      ["search", "Search with Nour", "Nour is the default search engine, in Arabic and English."],
      ["gauge", "Memory saver", "Unloads tabs you have not used for a while. Each tab keeps its place, title and scroll position."],
      ["power", "Energy saver", "On battery, Sadim lowers the frame rate and background timers."],
      ["arrowLeftRight", "Bring your browser over", "Move bookmarks, history and passwords from another browser on this computer. From a sidebar browser, spaces become containers and folders become tab groups."],
      ["command", "Actions", "Press F2 or type > in the address bar to search tabs, settings and tools."],
      ["puzzle", "Signed add-ons", "Unsigned add-ons do not install, and this check cannot be turned off."],
      ["rotateCw", "Automatic updates", "Sadim checks for updates every 6 hours and installs them in the background, then shows you what changed."],
    ],

    privacyTitle: "What Sadim sends",
    privacyLead: "These are the connections Sadim makes on its own, and what each one carries. Sadim does not measure how you use it.",
    privacyHead: ["Connection", "When", "What it carries"],
    privacyRows: [
      ["Update check", "Every 6 hours, to GitHub", "The channel and version in the address. No identifier."],
      ["SShield's lists", "Every 30 minutes and every 6 hours", "Plain requests with no cookies and nothing about you."],
      ["Security lists", "At start, then regularly, from Mozilla's servers", "Revoked certificates, blocked add-ons and tracking protection lists."],
      ["New tab weather", "At most once every 30 minutes", "Your connection's address, as any site sees it. Never sent from a private or Tor window."],
      ["Picture of the day", "Once a day, from Wikimedia", "The date, nothing else."],
      ["Wasl", "When you sign in or send a message", "Your message and the pages you attach."],
      ["Crash summary", "After a crash, when you choose to send it", "The version, the system and the call stack. No page address."],
    ],
    privacyNot: "Sadim does not send usage data, ad requests, or search suggestions before you type.",
    privacyMore: "The full list as measured, with every server name",

    speedTitle: "Measured figures, with the method",
    speedLead: "These figures were measured on one test machine, and may differ on yours.",
    speedRows: [
      ["679", "ms", "to start cold", "median of 10 starts"],
      ["207", "ms", "until the new tab starts to draw", "median of 5 rounds"],
      ["1,107.6", "MB", "of memory with the test list's pages open", "median of 3 rounds"],
      ["22.7", "", "in Speedometer 3.1", "median of 3 rounds on two cores"],
    ],
    speedMethod: "Ubuntu 24.04 under Xvfb with no GPU, two cores and 4 GB of memory, Linux build a5237f7, 11 December 2026.",
    speedMore: "The method and every figure",

    newTitle: "New in Sadim",
    newAll: "The full update log",
    channelBeta: "Beta",
    channelRelease: "Release",
    autoSecurity: "The latest security fixes for the engine ({esr}).",

    downloadTitle: "Try the beta",
    downloadTitleRelease: "Download Sadim",
    downloadLead: "The beta is for Windows and Linux. Other systems are added here when they have files.",
    downloadPageTitle: "Download Sadim",
    downloadPageLead: "Choose your system. Every file has its size and checksum, and every version has a page in the update log.",
    detected: "It looks like you use {os}.",
    detectedOther: "There are no files for your system yet. These systems have files:",
    notReleased: "Not released yet",
    version: "Version {version}",
    betaVersion: "Beta, version {version}",
    windows: "Windows 10 and 11, 64-bit",
    linux: "Linux, 64-bit",
    macos: "macOS",
    android: "Android",
    windowsName: "Windows",
    linuxName: "Linux",
    platformPlanned: "Planned",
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
    unsigned: "The files are not signed yet, so Windows may show a warning before the installer runs.",
    checkTitle: "Check your file",
    checkBody: "Every file comes from Sadim's release page on GitHub, with its SHA-256 checksum. Compare it with the checksum of your file before you run it.",
    notesTitle: "Release notes",
    notesBody: "What each version adds, and its security fixes, are in the update log.",
    otherTitle: "All systems",
    techTitle: "Technical details",
    techRows: [
      "An extended support engine that receives every security fix.",
      "Updates are MAR files signed with Sadim's key, and Sadim installs no update that fails the check.",
      "Sadim collects no usage data, and sends a crash summary only with your consent.",
    ],

    footDownload: "Download",
    footSadim: "Sadim",
    footSource: "Source code",
    footLanguage: "Language",
    footLicence: "Licence",
    footNetwork: "What Sadim sends",

    logTitle: "Update log",
    logIntro: "Every version of Sadim, and what changed in each.",
    logEmpty: "No version is released yet.",
    planned: "Planned",
    draftNotice: "This version is not released yet. This page shows what is planned for it.",
    whatsNew: "What's new in Sadim {version}",
    updatedFrom: "Sadim was updated from version {from}.",
    released: "Released on {date}",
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
    footer: "Sadim, by Saqr Tech. It is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. The source code is available under the Mozilla Public License 2.0.",
  },
};
