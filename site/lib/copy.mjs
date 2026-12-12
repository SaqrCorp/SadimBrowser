// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs). The Arabic is its own copy, written
// for Arabic readers, not a translation of the English.
//
// Voice: presence (owner, 2026-12-12). The product is the argument: show it
// working, a verb, a moment, a result. Short lines, one idea each, stated as
// settled; no firsts, no hedging, no exclamation marks. Each language
// is written from the idea, never from the other. Sadim's meaning (a nebula,
// where stars take shape) is used once, in pendingTitle; Wasl's (it connects)
// in the Wasl feature; Nour's in «ابحث على نور». Feature titles are 2 to 5
// words, bodies one or two sentences. No hype words, and every claim names something the browser
// already has (the proof rule): SShield (components/sadimshield,
// docs/SHIELD.md), the Wasl panel (extensions/wasl), the privacy defaults
// (settings/prefs.js, docs/ARCHITECTURE.md section 8), Arabic (section 9),
// add-on signing (settings/locked-prefs.js), the Tor window (components/tor),
// the VPN (vpn/, patches/0070) and the memory saver (components/sadimperformance).
// The hero and the features name no other browser or company and no internal
// term (ESR, MAR, signing keys, telemetry); technical facts live in the
// download section and the update log, and the Mozilla attribution the
// licence asks for lives in the footer.

// Arabic strings put a version inside left-to-right isolates (U+2066, U+2069)
// so "153.9.0-1" does not turn into "1-153.9.0" in a right-to-left line, and
// the Latin name SShield inside first-strong isolates (U+2068, U+2069), as
// components/sadimshield/locales/ar/shield.ftl does.
const SSHIELD_AR = "\u2068SShield\u2069";

export const COPY = {
  ar: {
    name: "سديم",
    title: "سديم: متصفّح يحجب الإعلانات والتتبّع. النسخة التجريبية لويندوز ولينكس",
    titleRelease: "سديم: متصفّح يحجب الإعلانات والتتبّع",
    description: "سديم متصفّح ويب يحجب الإعلانات وأدوات التتبّع قبل أن تصل، ويُبقي سجلّك على جهازك، ومعه وصل في الشريط الجانبي يجيبك عن الصفحة التي أمامك.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "المزايا",
    navWhatsNew: "الجديد",
    navDownload: "نزّل سديم",
    navUpdateLog: "سجل التحديثات",
    switchLang: "English",
    themeDark: "الوضع الداكن",
    footSite: "الموقع",
    footLanguage: "اللغة",

    channel: "نسخة تجريبية",
    heroTitle: "الصفحة تحضر، والإعلان يُحظر",
    heroLead: "سديم يحجب الإعلانات وأدوات التتبّع قبل أن تُحمَّل. سجلّك يبقى على جهازك، ووصلٌ في الشريط الجانبي حاضرٌ متى سألت.",
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaWindowsRelease: "نزّل سديم لويندوز",
    ctaOther: "كل الأنظمة وكل الملفات",
    ctaSource: "المصدر على GitHub",
    pendingTitle: "نسخة ويندوز التجريبية تتشكّل",
    pendingBody: "وزرّ التنزيل يظهر هنا يوم صدورها.",
    pendingPlanned: "اعرف ما فيها",
    shotLabel: "نافذة سديم: تُفتح التبويبات واحدًا تلو الآخر، ويحجب SShield إعلانين في صفحة مقال عن الخط العربي فيرتفع عدّاده، ويكتب وصل في الشريط الجانبي ردًّا بالعربية عن الصفحة المرفقة.",
    chrome: {
      wasl: "وصل",
      temporaryChat: "محادثة مؤقتة",
      attached: "صفحة مرفقة",
      preview: "معاينة",
      placeholder: "اكتب رسالة",
      emptyBody: "لا يرى وصل إلا ما تكتبه هنا والصفحات التي ترفقها.",
      shieldSite: `${SSHIELD_AR} في هذا الموقع`,
      shieldBlocks: "يحجب الإعلانات وأدوات التتبع والمواقع الضارة.",
      ads: "الإعلانات",
      trackers: "أدوات التتبع",
      shieldSettings: `إعدادات ${SSHIELD_AR}`,
      ad: "إعلان",
      blocked: "محجوب",
      ask: "لخّص لي هذه الصفحة",
    },

    statsTitle: `${SSHIELD_AR} اليوم`,
    statsLead: "أرقام من قوائم الحجب الموقّعة التي يحمّلها كل سديم، تتجدّد مع كل نشرٍ لهذا الموقع.",
    statBlockRules: "قاعدة تحجب الإعلانات وأدوات التتبع",
    statDangerous: "موقع ورابط خطِر ينبّهك سديم قبل فتحه",
    statLists: "قائمة، آخر تحديث {date}",

    featuresTitle: "سديم بين يديك",
    features: [
      {
        id: "shield",
        title: "درعٌ من الداخل",
        body: `${SSHIELD_AR} جزء من سديم نفسه، فلا شيء تثبّته. يوقف الإعلانات وأدوات التتبّع والمواقع الخطرة قبل أن تُحمَّل، ومفتاحٌ واحد يُطفئه في موقع تعطّل.`,
        label: `صفحة فيها ثلاثة إعلانات تختفي واحدًا بعد الآخر، وتحتها لوحة الموقع: مفتاح ${SSHIELD_AR} في هذا الموقع مفعّل، وعدد ما حُجب من الإعلانات وأدوات التتبع.`,
      },
      {
        id: "wasl",
        title: "اسأل الصفحة",
        body: "أرفق الصفحة التي تقرؤها واسأل، فوصلٌ يَصِل سؤالك بها. لا يرى إلا ما ترفقه أنت، ومحادثاتك مؤقتة.",
        label: "لوحة وصل في الشريط الجانبي: صفحة مرفقة، وسؤال يُكتب في خانة الرسالة.",
      },
      {
        id: "privacy",
        title: "خصوصيةٌ بلا إعداد",
        body: "حماية صارمة من التتبّع، واتصال HTTPS في كل نافذة، ورفضٌ تلقائي للافتات ملفات تعريف الارتباط. سجلّك وإشاراتك المرجعية وكلمات مرورك تبقى على جهازك.",
        label: "إعدادات الخصوصية في سديم، تُفعَّل واحدًا بعد الآخر.",
      },
      {
        id: "addons",
        title: "إضافاتك، بتوقيع موثوق",
        body: "ثبّت الإضافات التي تعرفها. لا تُثبَّت إضافة بلا توقيع، وهذا الفحص لا يُطفأ.",
        label: "صفحة الإضافات في سديم: خانة بحث وثلاث إضافات مثبّتة، تُشغَّل كل منها بمفتاحها.",
      },
      {
        id: "arabic",
        title: "من اليمين، كما ينبغي",
        body: "حين تختار العربية تنساب النافذة كلها من اليمين: التبويبات والقوائم والشريط الجانبي والإعدادات، وحتى المثبّت. والإنجليزية كاملةٌ كذلك.",
        label: "نافذة سديم بالعربية: التبويبات تبدأ من اليمين، وشريط العنوان يبقى من اليسار إلى اليمين، وقائمة عربية يتنقل التحديد بين عناصرها.",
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
      ["ابحث على نور", "نور محرّك البحث الافتراضي، يقترح عليك وأنت تكتب. وإن فضّلت غيره فهو في الإعدادات."],
      ["تبويباتك كما تحب", "في الأعلى، أو في شريط جانبي فيه المساحات والمجلدات. مفتاحٌ واحد ينقلها."],
      ["نافذة عبر تور", "نافذة خاصة لا تبلغ المواقع إلا عبر شبكة تور."],
      ["شبكتك الخاصة", "أضف ملف WireGuard أو خادمًا وكيلًا، واختر مداه: المتصفح كله، أو حاوية، أو نافذة واحدة."],
      ["ذاكرة أخف", "التبويب الذي تركته منذ مدة ينام، ويصحو لحظة تعود إليه."],
      ["جديدٌ دائمًا", "يحدّث سديم نفسه في الخلفية، ثم يريك ما تغيّر."],
    ],

    newTitle: "الجديد في سديم",
    newAll: "سجل التحديثات كاملًا",
    channelBeta: "تجريبي",
    channelRelease: "إصدار",
    autoSecurity: "أحدث إصلاحات الأمان في المحرّك \u2066{esr}\u2069.",

    downloadTitle: "جرّب النسخة التجريبية",
    downloadTitleRelease: "نزّل سديم",
    downloadLead: "النسخة التجريبية لويندوز ولينكس، وبقية الأنظمة أدناه.",
    notReleased: "لا إصدار بعد.",
    version: "الإصدار \u2066{version}\u2069",
    betaVersion: "نسخة تجريبية، الإصدار \u2066{version}\u2069",
    windows: "ويندوز 10 و11، 64\u00a0بت",
    linux: "لينكس، 64\u00a0بت",
    macos: "macOS",
    android: "أندرويد",
    platformPlanned: "مخطَّط له",
    platformPending: "لا ملفات له بعد",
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
      "شغّله. يُثبَّت سديم لحسابك وحدك، بلا صلاحيات المسؤول.",
      "ثم يحدّث سديم نفسه، ويخبرك بما تغيّر.",
    ],
    unsigned: "الملفات غير موقّعة بعد، فقد يحذّرك ويندوز قبل تشغيل المثبّت.",
    otherTitle: "كل الأنظمة",
    techTitle: "تحت الغطاء",
    techRows: [
      "محرّك بدعم ممتد، يصلك كل إصلاح أمني فيه.",
      "التحديثات ملفات MAR موقّعة بمفتاح سديم، وما لا يطابق التوقيع لا يُثبَّت.",
      "لا قياس عن بُعد، ولا يخرج ملخّص عطل إلا إن أرسلته أنت.",
    ],

    logTitle: "سجل التحديثات",
    logIntro: "كل إصدار من سديم، وما جاء به.",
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
    releaseFiles: "صفحة الإصدار وملفاته",
    allVersions: "كل الإصدارات",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "لا توجد صفحة بهذا العنوان.",
    home: "الصفحة الرئيسية",
    footer: "سديم، من صقر تك. مبني على Firefox ESR ولا يرتبط رسميًا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. الشيفرة المصدرية بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    title: "Sadim: a web browser where ads don't load. Beta for Windows and Linux",
    titleRelease: "Sadim: a web browser where ads don't load",
    description: "Sadim is a web browser. Ads and trackers stop before they load, your history stays on your device, and Wasl answers in the sidebar.",
    skip: "Skip to content",
    navFeatures: "Features",
    navWhatsNew: "What's new",
    navDownload: "Get Sadim",
    navUpdateLog: "Update log",
    switchLang: "العربية",
    themeDark: "Dark theme",
    footSite: "Site",
    footLanguage: "Language",

    channel: "Beta",
    heroTitle: "Pages load. Ads don't.",
    heroLead: "Ads and trackers stop before they load. Your history stays on your device. Wasl waits in the sidebar, ready when you are.",
    ctaWindows: "Download the beta for Windows",
    ctaWindowsRelease: "Download Sadim for Windows",
    ctaOther: "Every system, every file",
    ctaSource: "Source on GitHub",
    pendingTitle: "The Windows beta is taking shape",
    pendingBody: "The download button lands here the day it ships.",
    pendingPlanned: "See what's in it",
    shotLabel: "A Sadim window: tabs open one by one, SShield blocks two ads on an article about seeing the Milky Way and its counter goes up, and Wasl in the sidebar answers a question about the attached page.",
    chrome: {
      wasl: "Wasl",
      temporaryChat: "Temporary chat",
      attached: "Attached page",
      preview: "Preview",
      placeholder: "Write a message",
      emptyBody: "Wasl sees what you write here and the pages you attach.",
      shieldSite: "SShield on this site",
      shieldBlocks: "Blocks ads, trackers and harmful sites.",
      ads: "Ads",
      trackers: "Trackers",
      shieldSettings: "SShield settings",
      ad: "Ad",
      blocked: "Blocked",
      ask: "Sum up this page for me",
    },

    statsTitle: "SShield today",
    statsLead: "Counted from the signed block lists every copy of Sadim downloads. Refreshed each time this site is published.",
    statBlockRules: "rules that block ads and trackers",
    statDangerous: "dangerous sites and links Sadim warns you about",
    statLists: "lists, updated {date}",

    featuresTitle: "Sadim at work",
    features: [
      {
        id: "shield",
        title: "Blocking, built in",
        body: "SShield is part of Sadim, so there is nothing to install. It stops ads, trackers and dangerous sites before they load, and one switch turns it off for a site that breaks.",
        label: "A page whose three ads disappear one after another, above the site panel: the switch SShield on this site is on, with counts of the ads and trackers it blocked.",
      },
      {
        id: "wasl",
        title: "Ask the page",
        body: "Attach the page you are reading and ask: Wasl connects your question to it. It sees what you attach and nothing else, and chats are temporary by default.",
        label: "The Wasl panel in the sidebar: an attached page, and a question being typed in the message box.",
      },
      {
        id: "privacy",
        title: "Private from the start",
        body: "Strict tracking protection, HTTPS in every window, cookie banners declined for you. Your history, bookmarks and passwords stay on your device.",
        label: "Sadim's privacy settings, switching on one after another.",
      },
      {
        id: "addons",
        title: "Add-ons, signed and checked",
        body: "Bring the extensions you already use. Each one must be signed to install, and that check stays on.",
        label: "Sadim's add-ons page: a search box and three installed add-ons, each switched on in turn.",
      },
      {
        id: "arabic",
        title: "Right to left, throughout",
        body: "Switch to Arabic and the whole window follows: tabs, menus, the sidebar, Settings, even the installer. Switch back, and English is just as complete.",
        label: "A Sadim window in Arabic: tabs start on the right, the address bar stays left to right, and the highlight moves through an Arabic menu.",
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

    moreTitle: "Also inside",
    more: [
      ["Search, lit by Nour", "Nour is the default engine and suggests as you type. Another engine is one setting away."],
      ["Tabs your way", "On top, or in a sidebar with spaces and folders. One click flips them."],
      ["Tor in a window", "A private window that reaches every site through the Tor network."],
      ["Bring your VPN", "Add a WireGuard file or a proxy. Run it everywhere, in one container or in one window."],
      ["Lighter on memory", "Tabs you have not touched in a while sleep, and wake the moment you return."],
      ["Always current", "Sadim updates itself in the background, then shows you what changed."],
    ],

    newTitle: "New in Sadim",
    newAll: "The full update log",
    channelBeta: "Beta",
    channelRelease: "Release",
    autoSecurity: "The latest security fixes for the engine ({esr}).",

    downloadTitle: "Try the beta",
    downloadTitleRelease: "Get Sadim",
    downloadLead: "The beta runs on Windows and Linux. The other systems are listed below.",
    notReleased: "No release yet.",
    version: "Version {version}",
    betaVersion: "Beta, version {version}",
    windows: "Windows 10 and 11, 64-bit",
    linux: "Linux, 64-bit",
    macos: "macOS",
    android: "Android",
    platformPlanned: "Planned",
    platformPending: "No files yet",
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
      "Run it. Sadim installs for your user, no administrator rights needed.",
      "From then on, Sadim updates itself and tells you what changed.",
    ],
    unsigned: "The files are not signed yet, so Windows may warn you before the installer runs.",
    otherTitle: "Every system",
    techTitle: "Under the hood",
    techRows: [
      "An extended-support engine. Every security fix in it reaches you.",
      "Updates are MAR files signed with Sadim's key. One that fails the check never installs.",
      "No telemetry. A crash summary leaves your device when you choose to send it, and never otherwise.",
    ],

    logTitle: "Update log",
    logIntro: "Every version of Sadim, and what it changed.",
    logEmpty: "No version has been released yet.",
    planned: "Planned",
    draftNotice: "This version is not released yet. This page shows what it is planned to include.",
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
    footer: "Sadim, by Saqr Tech. It is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. Source code under the Mozilla Public License 2.0.",
  },
};

// What the pictures of the browser show inside a page: an article on a
// made-up site (.example, a name reserved for examples) with two ads, and a
// short exchange with Wasl about it, in the page's language. The Arabic
// feature's picture stays Arabic on both pages, since Arabic is what it shows.
export const DEMO = {
  ar: {
    query: "الخط العربي",
    host: "majalla.example",
    path: "/khatt-arabi",
    articleTitle: "الخط العربي: فن الحرف",
    byline: "مجلة الفنون · 6 دقائق قراءة",
    paragraphs: [
      "الخط العربي فن كتابة الحروف العربية وتجويدها، ومن أشهر أنواعه النسخ والثلث والرقعة والديواني والكوفي.",
      "الثلث من أصعب الخطوط العربية، ويكثر في عناوين الكتب وزخارف المساجد.",
      "أما الرقعة فخط سريع الكتابة بسيط الحروف، وهو الأكثر استعمالًا في الكتابة اليومية.",
    ],
    question: "ما أنواع الخط المذكورة في هذه الصفحة؟",
    answer: "تذكر الصفحة خمسة أنواع: النسخ والثلث والرقعة والديواني والكوفي. والرقعة أكثرها استعمالًا في الكتابة اليومية، والثلث أصعبها.",
  },
  en: {
    query: "Seeing the Milky Way",
    host: "skyguide.example",
    path: "/milky-way",
    articleTitle: "How to see the Milky Way",
    byline: "Sky Guide · 5 min read",
    paragraphs: [
      "The Milky Way is easiest to see on a moonless night, far from city lights, between spring and early autumn.",
      "Give your eyes about twenty minutes in the dark, and look for a faint band of light running across the sky.",
      "A phone on a small stand with an exposure of a few seconds can show more than your eyes do.",
    ],
    question: "When is the best time to look?",
    answer: "On a moonless night between spring and early autumn, away from city lights. The page also says to give your eyes about twenty minutes to adjust.",
  },
  // How many of each the hero's site panel counts once its ads are blocked.
  counts: { ads: 6, trackers: 4 },
  // The Arabic window in the Arabic feature's picture.
  arTabs: ["الخط العربي", "تبويب جديد"],
  arMenu: ["تبويب جديد", "نافذة جديدة", "نافذة خاصة جديدة", "الإشارات المرجعية", "الإعدادات"],
};
