// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs). Claims name only what the browser
// already has in its code (the proof rule): SShield (components/sadimshield,
// docs/SHIELD.md), the Wasl panel (extensions/wasl), the privacy defaults
// (settings/prefs.js, docs/ARCHITECTURE.md section 8), Arabic (section 9) and
// add-on signing (settings/locked-prefs.js). Public copy names no other
// browser or company; Mozilla and Firefox appear only where the licence and
// the add-on source need them.

// Arabic strings put a version inside left-to-right isolates (U+2066, U+2069)
// so "153.9.0-1" does not turn into "1-153.9.0" in a right-to-left line, and
// the Latin name SShield inside first-strong isolates (U+2068, U+2069), as
// components/sadimshield/locales/ar/shield.ftl does.
const SSHIELD_AR = "\u2068SShield\u2069";

export const COPY = {
  ar: {
    name: "سديم",
    title: "سديم: متصفح ويب هادئ، النسخة التجريبية لويندوز",
    description: "سديم متصفح ويب من صقر تك، مبني على Firefox ESR: يحجب الإعلانات وأدوات التتبع، وفيه المساعد وصل في الشريط الجانبي، ولا يجمع بيانات عن استخدامك.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "المزايا",
    navDownload: "التنزيل",
    navUpdateLog: "سجل التحديثات",
    switchLang: "English",

    channel: "نسخة تجريبية",
    heroTitle: "متصفح ويب هادئ",
    heroLead: `يحجب سديم الإعلانات وأدوات التتبع قبل أن تُحمَّل، ولا يفتح وصل في الشريط الجانبي إلا حين تطلبه، ولا يجمع بيانات عن استخدامك. بالعربية والإنجليزية، ومبني على Firefox ESR.`,
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaOther: "أنظمة أخرى وكل الملفات",
    pendingTitle: "لم تصدر النسخة التجريبية لويندوز بعد",
    pendingBody: "لا تنزيل عامًا الآن، والبناءات التجريبية عند الفريق وحده. سيظهر زر التنزيل هنا يوم تصدر.",
    pendingPlanned: "ما ستتضمنه النسخة التجريبية",
    shotLabel: "نافذة سديم: التبويبات فوق شريط العنوان، وصفحة بحث في نور عن الخط العربي، ولوحة SShield للموقع مفتوحة، ووصل في الشريط الجانبي يجيب بالعربية عن الصفحة المرفقة.",
    chrome: {
      newTab: "تبويب جديد",
      wasl: "وصل",
      temporaryChat: "محادثة مؤقتة",
      attached: "صفحة مرفقة",
      preview: "معاينة",
      placeholder: "اكتب رسالة",
      emptyBody: "لا يرى وصل إلا ما تكتبه هنا والصفحات التي ترفقها.",
      shieldSite: `${SSHIELD_AR} في هذا الموقع`,
      shieldBlocks: "يحظر الإعلانات وأدوات التتبع والمواقع الضارة.",
      ads: "الإعلانات",
      trackers: "أدوات التتبع",
      shieldSettings: `إعدادات ${SSHIELD_AR}`,
    },

    featuresTitle: "ما في سديم",
    features: [
      {
        id: "shield",
        title: `${SSHIELD_AR} يحجب الإعلانات وأدوات التتبع قبل أن تُحمَّل`,
        body: `${SSHIELD_AR} جزء من سديم نفسه، فلا شيء تثبّته. يوقف الإعلانات وأدوات التتبع والمواقع الضارة في الشبكة قبل أن يخرج الطلب، ويخفي الفراغات التي تتركها. وقبل أن تُفتح صفحة مدرجة في قوائم المواقع الخطرة ينبّهك سديم، والتحقق يجري على جهازك. وإن تعطّل موقع، فمفتاح واحد في لوحة الموقع يوقف ${SSHIELD_AR} فيه.`,
        label: `لوحة الموقع في سديم: مفتاح ${SSHIELD_AR} في هذا الموقع مفعّل، وتحته ما حُجب في الصفحة: الإعلانات وأدوات التتبع.`,
      },
      {
        id: "wasl",
        title: "وصل في الشريط الجانبي، حين تسأله",
        body: "افتح الشريط الجانبي واسأل وصل، مساعد صقر تك، عن أي صفحة. لا يقرأ وصل صفحة إلا بعد أن ترفقها، وتعرض لك «معاينة» النص نفسه الذي سيُرسل. المحادثات مؤقتة، ولا يفعل وصل شيئًا في متصفحك من دون نقرتك.",
        label: "لوحة وصل في الشريط الجانبي: محادثة مؤقتة، وصفحة مرفقة معها زر معاينة، وخانة الرسالة.",
      },
      {
        id: "arabic",
        title: "العربية من اليمين إلى اليسار، في النافذة كلها",
        body: "اختر العربية فيصير اتجاه النافذة كلها من اليمين إلى اليسار: التبويبات والقوائم والشريط الجانبي والإعدادات. وتبقى العناوين من اليسار إلى اليمين لتُقرأ صحيحة، وتحتفظ كل صفحة باتجاهها. نصوص سديم الخاصة مكتوبة بالعربية أصلًا، والمثبّت نفسه بالعربية.",
        label: "نافذة سديم بالعربية: التبويبات تبدأ من اليمين، وشريط العنوان يبقى من اليسار إلى اليمين، والقائمة بالعربية.",
      },
      {
        id: "privacy",
        title: "الخصوصية مفعّلة قبل أن تغيّر شيئًا",
        body: "الحماية الصارمة من التتبع، ووضع HTTPS فقط في كل نافذة، ورفض لافتات ملفات تعريف الارتباط، وإشارة التحكم العالمي في الخصوصية: كلها مفعّلة منذ أن يبدأ سديم. لا يجمع سديم بيانات عن استخدامك، ولا يُرسل ملخّص عطل إلا إن اخترت إرساله. ويبقى السجل والإشارات المرجعية وكلمات المرور على جهازك.",
        label: "إعدادات الخصوصية في سديم، وكلها مفعّلة.",
      },
      {
        id: "addons",
        title: "إضافات موقّعة من Mozilla",
        body: "يثبّت سديم الإضافات من موقع الإضافات لدى Mozilla. والتوقيع إلزامي ولا يمكن إيقافه، فلا تُثبَّت إضافة لم توقّعها Mozilla.",
        label: "صفحة الإضافات في سديم: خانة بحث وثلاث إضافات مثبّتة، كل منها بمفتاح تشغيل.",
      },
    ],
    privacyCardTitle: "الخصوصية والأمان",
    privacyRows: [
      "الحماية الصارمة من التتبع",
      "وضع HTTPS فقط في كل النوافذ",
      "رفض لافتات ملفات تعريف الارتباط",
      "إرسال إشارة التحكم العالمي في الخصوصية",
    ],
    addonsTitle: "الإضافات",
    addonsSearch: "ابحث عن إضافات أخرى",
    addons: [
      ["مدقق إملائي عربي", "يضع خطًا تحت الكلمات التي يُشك في إملائها."],
      ["قائمة القراءة", "يحفظ المقالات لتقرأها لاحقًا."],
      ["مدير كلمات المرور", "يملأ كلمات المرور التي حفظتها."],
    ],

    moreTitle: "وفي سديم أيضًا",
    more: [
      ["البحث بنور", "نور، محرك البحث من صقر تك، هو المحرك الافتراضي ومنه تأتي اقتراحات البحث. ويمكنك اختيار غيره من الإعدادات."],
      ["تبويبات في الأعلى أو في الجانب", "التبويبات فوق شريط العنوان، وبمفتاح واحد تنتقل إلى شريط جانبي فيه المساحات والمجلدات."],
      ["نافذة خاصة عبر تور", "نافذة خاصة لا تتصل بالمواقع إلا عبر شبكة تور."],
      ["شبكتك الخاصة", "أضف ملف WireGuard أو خادم وكيل، واختر أين يعمل: المتصفح كله أو حاوية أو نافذة."],
      ["توفير الذاكرة", "تُفرَّغ التبويبات التي لم تستخدمها منذ مدة، وتعود حين تختارها."],
    ],
    updatesTitle: "تحديثات موقّعة",
    updatesBody: "يحدّث سديم نفسه في الخلفية من خادمه، ولا يثبّت إلا تحديثًا موقّعًا بمفتاح سديم. وبعد التحديث إلى إصدار جديد يفتح صفحة واحدة تشرح ما تغيّر.",

    downloadTitle: "نزّل النسخة التجريبية من سديم",
    downloadLead: "تبدأ النسخة التجريبية على ويندوز.",
    notReleased: "لم يصدر سديم بعد.",
    version: "الإصدار \u2066{version}\u2069",
    windows: "ويندوز 10 و11، 64 بت",
    linux: "لينكس، 64 بت",
    installerAr: "المثبّت بالعربية",
    installerEn: "المثبّت بالإنجليزية",
    portable: "بلا مثبّت (zip)",
    linuxPackage: "حزمة tar.xz",
    size: "{size} م.ب",
    checksum: "بصمة SHA-256",
    allFiles: "كل الملفات",
    installTitle: "التثبيت",
    installSteps: [
      "نزّل المثبّت بلغتك.",
      "شغّله. يُثبَّت سديم لحسابك وحدك، ولا يطلب صلاحيات المسؤول.",
      "من بعدها يحدّث سديم نفسه، ويخبرك بما تغيّر.",
    ],
    unsigned: "الملفات غير موقّعة بعد، لذا قد يحذّرك ويندوز قبل تشغيل المثبّت.",
    otherTitle: "أنظمة أخرى",
    otherLinux: "تظهر هنا حزمة لينكس حين يتضمنها إصدار.",
    otherLater: "أما macOS وأندرويد فمخطط لهما بعد ويندوز.",

    logTitle: "سجل التحديثات",
    logIntro: "ما تغيّر في كل إصدار من سديم.",
    logEmpty: "لم يصدر أي إصدار بعد.",
    planned: "مخطَّط",
    draftNotice: "لم يصدر هذا الإصدار بعد. تعرض هذه الصفحة ما يُخطَّط أن يتضمنه.",
    whatsNew: "الجديد في سديم \u2066{version}\u2069",
    updatedFrom: "حُدِّث سديم من الإصدار \u2066{from}\u2069.",
    released: "صدر في {date}",
    stepOf: "الخطوة {n} من {total}",
    back: "السابق",
    next: "التالي",
    showAll: "عرض الكل",
    where: "أين تجده: {where}",
    securityTitle: "الأمان",
    securityBody: "يتضمن هذا الإصدار إصلاحات الأمان في Firefox ESR \u2066{esr}\u2069.",
    advisory: "نشرة Mozilla الأمنية",
    allVersions: "كل الإصدارات",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "لا توجد صفحة بهذا العنوان.",
    home: "الصفحة الرئيسية",
    footer: "سديم من صقر تك. مبني على Firefox ESR ولا يرتبط رسميًا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. الشيفرة المصدرية بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    title: "Sadim: a calm web browser, beta for Windows",
    description: "Sadim is Saqr Tech's web browser, built on Firefox ESR: it blocks ads and trackers, keeps the Wasl assistant in the sidebar, and collects no telemetry.",
    skip: "Skip to content",
    navFeatures: "Features",
    navDownload: "Download",
    navUpdateLog: "Update log",
    switchLang: "العربية",

    channel: "Beta",
    heroTitle: "A calm web browser",
    heroLead: "Sadim blocks ads and trackers before they load, opens Wasl in the sidebar only when you ask, and collects no telemetry. In Arabic and English, built on Firefox ESR.",
    ctaWindows: "Download the beta for Windows",
    ctaOther: "Other systems and all files",
    pendingTitle: "The Windows beta is not out yet",
    pendingBody: "There is no public download for now; test builds stay with the team. The download button appears here on the day the beta is published.",
    pendingPlanned: "What the beta will include",
    shotLabel: "A Sadim window: tabs above the address bar, a Nour search page about Arabic calligraphy, the site's SShield panel open, and Wasl in the sidebar answering in Arabic about the attached page.",
    chrome: {
      newTab: "New tab",
      wasl: "Wasl",
      temporaryChat: "Temporary chat",
      attached: "Attached page",
      preview: "Preview",
      placeholder: "Write a message",
      emptyBody: "Wasl sees only what you write here and the pages you attach.",
      shieldSite: "SShield on this site",
      shieldBlocks: "Blocks ads, trackers and harmful sites.",
      ads: "Ads",
      trackers: "Trackers",
      shieldSettings: "SShield settings",
    },

    featuresTitle: "What is in Sadim",
    features: [
      {
        id: "shield",
        title: "SShield blocks ads and trackers before they load",
        body: "SShield is part of Sadim itself, with nothing to install. It stops ads, trackers and harmful sites in the network, before the request goes out, and hides the gaps they leave. Before a page on the dangerous sites lists opens, Sadim warns you, and that check runs on your device. If a site breaks, one switch in the site panel turns SShield off there.",
        label: "Sadim's site panel: the switch SShield on this site is on, and below it what was blocked on the page: ads and trackers.",
      },
      {
        id: "wasl",
        title: "Wasl in the sidebar, when you ask",
        body: "Open the sidebar to ask Wasl, Saqr Tech's assistant, about a page. Wasl reads a page only after you attach it, and Preview shows the exact text it will send. Chats are temporary, and Wasl does nothing in your browser without your click.",
        label: "The Wasl panel in the sidebar: a temporary chat, an attached page with a Preview button, and the message box.",
      },
      {
        id: "arabic",
        title: "Right to left in Arabic, across the whole window",
        body: "Choose Arabic and the whole window reads right to left: tabs, menus, the sidebar and Settings. Addresses stay left to right so they read correctly, and every page keeps its own direction. Sadim's own text is written in Arabic, and the installer comes in Arabic too.",
        label: "A Sadim window in Arabic: tabs start on the right, the address bar stays left to right, and the menu is in Arabic.",
      },
      {
        id: "privacy",
        title: "Privacy is on before you change anything",
        body: "Strict tracking protection, HTTPS-Only mode in every window, cookie banner rejection and the Global Privacy Control signal are on from the moment Sadim starts. Sadim collects no telemetry, and a crash summary is sent only if you choose to send it. History, bookmarks and passwords stay on your device.",
        label: "Sadim's privacy settings, all turned on.",
      },
      {
        id: "addons",
        title: "Add-ons, signed by Mozilla",
        body: "Sadim installs add-ons from Mozilla's add-ons site. Signing is required and cannot be turned off, so an add-on Mozilla has not signed does not install.",
        label: "Sadim's add-ons page: a search box and three installed add-ons, each with an on switch.",
      },
    ],
    privacyCardTitle: "Privacy and Security",
    privacyRows: [
      "Strict tracking protection",
      "HTTPS-Only mode in all windows",
      "Reject cookie banners",
      "Send the Global Privacy Control signal",
    ],
    addonsTitle: "Add-ons",
    addonsSearch: "Find more add-ons",
    addons: [
      ["Arabic spell checker", "Underlines words that may be misspelled."],
      ["Reading list", "Saves articles to read later."],
      ["Password manager", "Fills in the passwords you saved."],
    ],

    moreTitle: "Also in Sadim",
    more: [
      ["Search with Nour", "Nour, Saqr Tech's search engine, is the default and gives the search suggestions. You can choose another in Settings."],
      ["Tabs on top or at the side", "Tabs sit above the address bar. One switch moves them to a sidebar with spaces and folders."],
      ["A private window with Tor", "A private window that reaches sites only through the Tor network."],
      ["Your own VPN", "Add a WireGuard file or a proxy server and choose where it applies: the whole browser, a container or one window."],
      ["Memory saver", "Tabs you have not used for a while are unloaded, and come back when you select them."],
    ],
    updatesTitle: "Signed updates",
    updatesBody: "Sadim updates itself in the background from its own server, and installs only updates signed with Sadim's key. After an update to a new version, it opens one page that says what changed.",

    downloadTitle: "Download the Sadim beta",
    downloadLead: "The beta starts on Windows.",
    notReleased: "Sadim has no release yet.",
    version: "Version {version}",
    windows: "Windows 10 and 11, 64-bit",
    linux: "Linux, 64-bit",
    installerAr: "Installer in Arabic",
    installerEn: "Installer in English",
    portable: "Without an installer (zip)",
    linuxPackage: "tar.xz package",
    size: "{size} MB",
    checksum: "SHA-256 checksum",
    allFiles: "All files",
    installTitle: "Installing",
    installSteps: [
      "Download the installer in your language.",
      "Run it. Sadim installs for your user only and does not ask for administrator rights.",
      "From then on Sadim updates itself and tells you what changed.",
    ],
    unsigned: "The files are not signed yet, so Windows may warn you before the installer runs.",
    otherTitle: "Other systems",
    otherLinux: "A Linux package appears here when a release includes one.",
    otherLater: "macOS and Android are planned after Windows.",

    logTitle: "Update log",
    logIntro: "What changed in each version of Sadim.",
    logEmpty: "No version has been released yet.",
    planned: "Planned",
    draftNotice: "This version is not released yet. This page shows what it is planned to include.",
    whatsNew: "What is new in Sadim {version}",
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
    allVersions: "All versions",
    notFoundTitle: "Page not found",
    notFoundBody: "There is no page at this address.",
    home: "Home",
    footer: "Sadim is made by Saqr Tech. It is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. Source code under the Mozilla Public License 2.0.",
  },
};

// What the pictures of the browser show inside a page: a Nour search in
// Arabic and a short exchange with Wasl about it. It stays Arabic on both
// pages because Arabic is what the pictures demonstrate; the English page
// marks it lang="ar" dir="rtl" and describes it in English (shotLabel).
export const DEMO = {
  query: "الخط العربي",
  host: "search.nourengine.workers.dev",
  path: "/search?q=الخط+العربي",
  results: [
    ["الخط العربي", "ar.wikipedia.org", "فن كتابة الحروف العربية وتجويدها. من أشهر أنواعه النسخ والثلث والرقعة والديواني والكوفي."],
    ["خط الثلث", "ar.wikipedia.org", "من أصعب الخطوط العربية، ويكثر في عناوين الكتب وزخارف المساجد."],
    ["خط الرقعة", "ar.wikipedia.org", "خط سريع الكتابة بسيط الحروف، وهو الأكثر استعمالًا في الكتابة اليومية."],
  ],
  question: "ما أنواع الخط المذكورة في هذه الصفحة؟",
  answer: "تذكر الصفحة خمسة أنواع: النسخ والثلث والرقعة والديواني والكوفي. والرقعة أكثرها استعمالًا في الكتابة اليومية، والثلث أصعبها.",
  // The Arabic window in the Arabic feature's picture.
  arTabs: ["الخط العربي", "تبويب جديد"],
  arMenu: ["تبويب جديد", "نافذة جديدة", "نافذة خاصة جديدة", "الإشارات المرجعية", "الإعدادات"],
};
