// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs). The Arabic is its own copy, written
// for Arabic readers, not a translation of the English.
//
// Voice (owner, 2026-12-12): say what the reader gets, in the second person
// and the active voice, short. Feature titles are 2 to 5 words, bodies one or
// two sentences. No hype words, and every claim names something the browser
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
    title: "سديم: تصفّح أسرع وأنظف بالعربي، النسخة التجريبية لويندوز",
    titleRelease: "سديم: تصفّح أسرع وأنظف بالعربي",
    description: "سديم متصفح سريع يحمي خصوصيتك: يحجب الإعلانات وأدوات التتبع قبل أن تصل إليك، ويتكلم العربية في كل قائمة، ووصل جاهز في الشريط الجانبي متى احتجته.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "المزايا",
    navWhatsNew: "الجديد",
    navDownload: "نزّل سديم",
    navUpdateLog: "سجل التحديثات",
    switchLang: "English",

    channel: "نسخة تجريبية",
    heroTitle: "تصفّح أسرع وأنظف، بالعربي",
    heroLead: "سديم يحجب الإعلانات وأدوات التتبع قبل أن تصل إليك، ويتكلم العربية في كل قائمة، ووصل جاهز في الشريط الجانبي متى احتجته.",
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaWindowsRelease: "نزّل سديم لويندوز",
    ctaOther: "أنظمة أخرى وكل الملفات",
    pendingTitle: "النسخة التجريبية لويندوز في الطريق",
    pendingBody: "زر التنزيل سيظهر هنا يوم صدورها.",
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
    statsLead: "أرقام حقيقية من قوائم الحجب الموقّعة التي يحمّلها كل سديم، تتجدد مع كل نشر لهذا الموقع.",
    statBlockRules: "قاعدة تحجب الإعلانات وأدوات التتبع",
    statDangerous: "موقع ورابط خطِر ينبّهك سديم قبل فتحه",
    statLists: "قائمة، آخر تحديث {date}",

    featuresTitle: "كل ما تحتاجه، جاهز من أول تشغيل",
    features: [
      {
        id: "shield",
        title: "بلا إعلانات ولا تتبّع",
        body: `${SSHIELD_AR} جزء من سديم نفسه، فلا شيء تثبّته. يوقف الإعلانات وأدوات التتبع والمواقع الخطرة قبل أن تُحمَّل، وإن تعطّل موقع فمفتاح واحد يوقفه هناك.`,
        label: `صفحة فيها ثلاثة إعلانات تختفي واحدًا بعد الآخر، وتحتها لوحة الموقع: مفتاح ${SSHIELD_AR} في هذا الموقع مفعّل، وعدد ما حُجب من الإعلانات وأدوات التتبع.`,
      },
      {
        id: "wasl",
        title: "مساعد حين تطلبه",
        body: "افتح الشريط الجانبي واسأل وصل عن الصفحة التي أمامك. لا يرى إلا ما ترفقه أنت، ومحادثاتك مؤقتة.",
        label: "لوحة وصل في الشريط الجانبي: صفحة مرفقة، وسؤال يُكتب في خانة الرسالة.",
      },
      {
        id: "arabic",
        title: "عربي في كل تفصيلة",
        body: "اختر العربية فتنساب النافذة كلها من اليمين إلى اليسار: التبويبات والقوائم والشريط الجانبي والإعدادات. وحتى المثبّت يكلّمك بالعربية.",
        label: "نافذة سديم بالعربية: التبويبات تبدأ من اليمين، وشريط العنوان يبقى من اليسار إلى اليمين، وقائمة عربية يتنقل التحديد بين عناصرها.",
      },
      {
        id: "privacy",
        title: "خصوصيتك مفعّلة من البداية",
        body: "حماية صارمة من التتبع، واتصال HTTPS في كل نافذة، ورفض تلقائي للافتات ملفات تعريف الارتباط. وسجلك وإشاراتك المرجعية وكلمات مرورك تبقى على جهازك.",
        label: "إعدادات الخصوصية في سديم، تُفعَّل واحدًا بعد الآخر.",
      },
      {
        id: "addons",
        title: "إضافات تثق بها",
        body: "أضف الأدوات التي تعرفها من موقع الإضافات. لا تُثبَّت إضافة إلا إن كانت موقّعة، وهذا الفحص لا يُطفأ.",
        label: "صفحة الإضافات في سديم: خانة بحث وثلاث إضافات مثبّتة، تُشغَّل كل منها بمفتاحها.",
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
      ["ابحث بنور", "نور محرك البحث الافتراضي، واقتراحاته تظهر وأنت تكتب. تفضّل غيره؟ اختره من الإعدادات."],
      ["تبويبات على راحتك", "اتركها في الأعلى، أو انقلها بمفتاح واحد إلى شريط جانبي فيه المساحات والمجلدات."],
      ["نافذة عبر تور", "افتح نافذة خاصة لا تصل إلى المواقع إلا عبر شبكة تور."],
      ["شبكتك الخاصة", "أضف ملف WireGuard أو خادمًا وكيلًا، واختر أين يعمل: المتصفح كله أو حاوية أو نافذة واحدة."],
      ["ذاكرة أخف", "التبويبات التي لم تفتحها منذ مدة ترتاح، وتعود فور أن تختارها."],
      ["محدّث دائمًا", "يحدّث سديم نفسه في الخلفية، ويعرض لك الجديد بعد كل تحديث."],
    ],

    newTitle: "الجديد في سديم",
    newAll: "سجل التحديثات كاملًا",
    channelBeta: "تجريبي",
    channelRelease: "إصدار",
    autoSecurity: "يتضمن أحدث إصلاحات الأمان في المحرّك \u2066{esr}\u2069.",

    downloadTitle: "جرّب سديم قبل الجميع",
    downloadTitleRelease: "نزّل سديم",
    downloadLead: "النسخة التجريبية تبدأ على ويندوز.",
    notReleased: "لم يصدر سديم بعد.",
    version: "الإصدار \u2066{version}\u2069",
    betaVersion: "نسخة تجريبية، الإصدار \u2066{version}\u2069",
    windows: "ويندوز 10 و11، 64 بت",
    linux: "لينكس، 64 بت",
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
      "شغّله. يُثبَّت سديم لحسابك وحدك، ولا يطلب صلاحيات المسؤول.",
      "بعدها يحدّث سديم نفسه، ويخبرك بما تغيّر.",
    ],
    unsigned: "الملفات غير موقّعة بعد، لذا قد يحذّرك ويندوز قبل تشغيل المثبّت.",
    otherTitle: "كل الأنظمة",
    techTitle: "تحت الغطاء",
    techRows: [
      "يعمل على محرّك بدعم ممتد، ويصله كل إصلاح أمني فيه.",
      "التحديثات ملفات MAR موقّعة بمفتاح سديم، ولا يثبّت المتصفح تحديثًا لا يطابق التوقيع.",
      "لا قياس عن بُعد في سديم، ولا يُرسل ملخّص عطل إلا إن اخترت إرساله.",
    ],

    logTitle: "سجل التحديثات",
    logIntro: "ما تغيّر في كل إصدار من سديم، أولًا بأول.",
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
    footer: "سديم من صقر تك. مبني على Firefox ESR ولا يرتبط رسميًا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. الشيفرة المصدرية بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    title: "Sadim beta for Windows: fast, private browsing in Arabic and English",
    titleRelease: "Sadim: fast, private browsing in Arabic and English",
    description: "Sadim is a fast, private web browser. Ads and trackers are gone before they load, Arabic runs through every menu, and Wasl waits in the sidebar when you want a hand.",
    skip: "Skip to content",
    navFeatures: "Features",
    navWhatsNew: "What's new",
    navDownload: "Get Sadim",
    navUpdateLog: "Update log",
    switchLang: "العربية",

    channel: "Beta",
    heroTitle: "Browse fast. Stay private.",
    heroLead: "Ads and trackers gone before they load. Arabic in every menu. Wasl in your sidebar whenever you want a hand.",
    ctaWindows: "Download the beta for Windows",
    ctaWindowsRelease: "Download Sadim for Windows",
    ctaOther: "Other systems and all files",
    pendingTitle: "The Windows beta is on its way",
    pendingBody: "The download button lands right here the day it ships.",
    pendingPlanned: "See what's in it",
    shotLabel: "A Sadim window: tabs open one by one, SShield blocks two ads on an article about Arabic calligraphy and its counter goes up, and Wasl in the sidebar writes an Arabic answer about the attached page.",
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
    statsLead: "Live numbers from the signed block lists every copy of Sadim downloads, refreshed each time this site is published.",
    statBlockRules: "rules that block ads and trackers",
    statDangerous: "dangerous sites and links Sadim warns you about",
    statLists: "lists, updated {date}",

    featuresTitle: "Everything you need, ready from day one",
    features: [
      {
        id: "shield",
        title: "Ads gone. Trackers too.",
        body: "SShield is part of Sadim, so there is nothing to install. It stops ads, trackers and dangerous sites before they load, and if a site acts up, one switch turns it off there.",
        label: "A page whose three ads disappear one after another, above the site panel: the switch SShield on this site is on, with counts of the ads and trackers it blocked.",
      },
      {
        id: "wasl",
        title: "Help when you ask",
        body: "Open the sidebar and ask Wasl about the page in front of you. It sees what you attach and nothing else, and your chats are temporary.",
        label: "The Wasl panel in the sidebar: an attached page, and a question being typed in the message box.",
      },
      {
        id: "arabic",
        title: "Arabic, all the way",
        body: "Switch to Arabic and the whole window flows right to left: tabs, menus, the sidebar and Settings. Even the installer speaks Arabic.",
        label: "A Sadim window in Arabic: tabs start on the right, the address bar stays left to right, and the highlight moves through an Arabic menu.",
      },
      {
        id: "privacy",
        title: "Private from the start",
        body: "Strict tracking protection, HTTPS in every window and cookie banners turned down, all switched on for you. Your history, bookmarks and passwords stay on your device.",
        label: "Sadim's privacy settings, switching on one after another.",
      },
      {
        id: "addons",
        title: "Add-ons you can trust",
        body: "Bring the tools you already use from the add-ons site. Every add-on must be signed before it installs, and that check stays on.",
        label: "Sadim's add-ons page: a search box and three installed add-ons, each switched on in turn.",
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

    moreTitle: "And there's more",
    more: [
      ["Search with Nour", "Nour is your default search, with suggestions as you type. Prefer another engine? Pick it in Settings."],
      ["Tabs your way", "Keep tabs on top, or flip them to a sidebar with spaces and folders in one click."],
      ["Tor in a window", "Open a private window that reaches sites through the Tor network."],
      ["Bring your VPN", "Add a WireGuard file or a proxy and choose where it applies: everywhere, one container or one window."],
      ["Lighter on memory", "Tabs you have not touched in a while rest, and wake up the moment you come back."],
      ["Always up to date", "Sadim updates itself in the background and shows you what's new after each update."],
    ],

    newTitle: "What's new in Sadim",
    newAll: "See the full update log",
    channelBeta: "Beta",
    channelRelease: "Release",
    autoSecurity: "Brings the latest security fixes to the engine ({esr}).",

    downloadTitle: "Try Sadim early",
    downloadTitleRelease: "Get Sadim",
    downloadLead: "The beta starts on Windows.",
    notReleased: "Sadim has no release yet.",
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
      "Run it. Sadim installs for your user and does not ask for administrator rights.",
      "From then on Sadim updates itself and tells you what changed.",
    ],
    unsigned: "The files are not signed yet, so Windows may warn you before the installer runs.",
    otherTitle: "Every system",
    techTitle: "Under the hood",
    techRows: [
      "Runs on an extended-support engine and gets each of its security fixes.",
      "Updates are MAR files signed with Sadim's key; the browser installs none that fails the check.",
      "No telemetry, and a crash summary goes out only when you choose to send it.",
    ],

    logTitle: "Update log",
    logIntro: "What changed in each version of Sadim, as it ships.",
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
    footer: "Sadim is made by Saqr Tech. It is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. Source code under the Mozilla Public License 2.0.",
  },
};

// What the pictures of the browser show inside a page: an Arabic article on
// a made-up site (.example, a name reserved for examples) with two ads, and a
// short exchange with Wasl about it. It stays Arabic on both pages because
// Arabic is what the pictures demonstrate; the English page marks it
// lang="ar" dir="rtl" and describes it in English (shotLabel).
export const DEMO = {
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
  // How many of each the hero's site panel counts once its ads are blocked.
  counts: { ads: 6, trackers: 4 },
  // The Arabic window in the Arabic feature's picture.
  arTabs: ["الخط العربي", "تبويب جديد"],
  arMenu: ["تبويب جديد", "نافذة جديدة", "نافذة خاصة جديدة", "الإشارات المرجعية", "الإعدادات"],
};
