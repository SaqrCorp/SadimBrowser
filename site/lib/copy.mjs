// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Every string the website shows, Arabic first. Both languages must have the
// same keys (site/tests/build.test.mjs) and tell the same story in the same
// order: what Sadim is, the download and its new tab, then what it does
// (SShield at work, tabs on top or in a sidebar, the private window through
// Tor). Each language says the same facts and nothing more, except the
// regional ones, which only Arabic names (Regional, below).
//
// One headline (owner, 2026-12-16): heroTitle is the home page's only
// headline, one outcome for the person in place of a mechanism. It never
// lists Saqr Tech's products and never rotates or changes between visits;
// heroAccent is the one word of it drawn in the accent colour. Each product
// stands alone: the home page names no other Saqr Tech product, which go in
// the footer only. No version strings, checksums or limits above the fold;
// they sit on the download page beside the file they describe.
//
// Voice (owner, 2026-12-18, "Write like Karim" in SAQR_AGENT_INSTRUCTIONS.md
// section 1.5, in place of 2026-12-13's where the two differ): direct, plain
// and short, the point first, from the reader's side, in the imperative. No
// hedging ("may", "can help", "it looks like"): when something is true only
// sometimes, say when ("If Windows stops the installer, choose More info").
// Facts carry a line, never adjectives such as "smart" or "simple". None of
// the AI-writing words, phrases and shapes in docs/DESIGN.md, "Phrases we
// never write", in either language; in Arabic an active verb stands in for
// «تم» or «يتم» with a verbal noun, and the verb for «قم بـ». Kept from
// 2026-12-13: one fact a sentence, no exclamation marks, no "free" or
// "independent", no "X, not Y", no firsts, no dashes. The product speaks for
// itself (owner, 2026-12-14, docs/DESIGN.md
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
// Arabic download page's choice of installer language, licence text and code
// names. A line says what Sadim does for the reader instead.
//
// Regional (owner, 2026-12-18): English never names Arabic, an Arabic-only
// feature or a regional one (the Hijri date, prayer and Ramadan times,
// regional shortcuts and news, Franco-Arabic), and never sells Sadim as
// regional, "right to left" included. Arabic may name them. English keeps
// the language switch's «العربية», lang and hreflang, and licence and font
// names. So an English page offers the English installer only (pages.mjs
// offered), and the English installerAr below is never shown.
//
// Every claim names something the browser
// already has, and the picture beside it is a screenshot of that thing in a built
// Sadim (site/assets/shots/README.md): SShield (components/sadimshield,
// docs/SHIELD.md), the tab layouts (tabs/), the new tab (homepage/), the Tor
// window (components/tor), the VPN (vpn/), Retype and the address bar actions
// (features/), the memory and energy savers (components/sadimperformance),
// the importer (arcimport/), the Wasl panel (extensions/wasl), Nour
// (search/), what Sadim sends (docs/NETWORK.md) and Settings. No benchmark
// figures, test machines, vendors or costs: those stay in docs/. The one
// exception (owner, 2026-12-17): a result measured on Sadim itself may stand
// beside the feature it measures on the features page, with a link to how it
// was measured (`proof`, docs/PERFORMANCE.md). No other browser or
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
    // The words people search Sadim by (owner, 2026-12-18): they lead the
    // home page's title and close every inner page's title (pages.mjs
    // titled). Titles stay under about 60 characters.
    searchName: "متصفّح سديم",
    title: "متصفّح سديم من صقر تك، يحظر الإعلانات والمتتبعات",
    titleRelease: "متصفّح سديم من صقر تك، يحظر الإعلانات والمتتبعات",
    // Each indexed page's own description, about 150 to 160 characters, for
    // search results and link previews (og:description, twitter:description).
    // The home page's opens with what Sadim is and who makes it, the sentence
    // search snippets and AI answers quote (owner, 2026-12-18).
    description: "سديم متصفح ويب من صقر تك لويندوز ولينكس، مبني على Firefox ESR. يحظر فيه SShield الإعلانات والمتتبعات قبل تحميل الصفحة، وفيه مساعد وصل ومحرك بحث نور.",
    downloadDescription: "نزّل سديم لويندوز 10 و11 أو للينكس، ٦٤ بت. بجانب كل ملف حجمه وبصمة SHA-256، مع خطوات التثبيت لكل نظام.",
    privacyDescription: "تذكر سياسة الخصوصية في سديم ما يبقى على جهازك، وكل اتصال يجريه المتصفح من تلقاء نفسه ومن يتلقاه ومتى، والإعداد الذي يوقفه. لا يجمع سديم بيانات الاستخدام.",
    logDescription: "يذكر سجل تحديثات سديم كل إصدار وتاريخه، وما أضافه وما أصلحه، وإصلاحات الأمان التي يتضمنها. ولكل إصدار صفحته.",
    waitlistDescription: "سديم ١٫٠ يفتح قريبا. انضم إلى قائمة الانتظار لتصلك رسالة واحدة عند فتحه، وأخبرنا أي الميزات المدفوعة تهمك.",
    // The link preview card (site/scripts/social.mjs draws it from the name,
    // heroLine, channel and shareBy) and its description for screen
    // readers, in og:image:alt and twitter:image:alt.
    shareBy: "من صقر تك",
    shareAlt: "شعار سديم واسمه، وعبارة «متصفح ويب يحظر الإعلانات والمتتبعات.» من صقر تك.",
    // The card with both names, for the addresses that pick a language.
    shareAltBoth: "شعار سديم، والاسمان Sadim وسديم، والعبارتان A web browser that blocks ads and trackers. و«متصفح ويب يحظر الإعلانات والمتتبعات.» من صقر تك.",
    skip: "انتقل إلى المحتوى",
    navFeatures: "الميزات",
    navPrivacy: "الخصوصية",
    navDownload: "تنزيل",
    navUpdateLog: "سجل التحديثات",
    // The phone's menu button (pages.mjs header) and the language menu:
    // a globe and the page's language by its own name, then both languages.
    menu: "القائمة",
    langName: "العربية",
    themeDark: "الوضع الداكن",

    // The hero (site/lib/pages.mjs homePage): one fixed headline, heroTitle,
    // the outcome for the person, with one word in the accent colour
    // (heroAccent, a word of heroTitle); then heroSub, which says what Sadim
    // is; the download that names the reader's system; then Sadim itself.
    // The headline never lists products and never changes (owner,
    // 2026-12-16, docs/DESIGN.md "Website words"). heroLine, what Sadim is,
    // is the title's, the description's and the share card's line.
    channel: "نسخة تجريبية لويندوز ولينكس",
    heroLine: "متصفح ويب يحظر الإعلانات والمتتبعات.",
    heroTitle: "الويب دون إعلانات ولا متتبعات.",
    heroAccent: "دون",
    heroSub: "سديم متصفح ويب من صقر تك.",
    heroPlatforms: "لويندوز ولينكس",
    playRecording: "شغّل التسجيل",
    heroVideoAlt: "التسجيل: مقال ويكيبيديا عن جبل فوجي، ثم تبويب جديد، وبحث ونتائجه، والشريط الجانبي بسجل ما كان مفتوحا.",
    heroVideoLine: "سديم وهو يعمل: صفحة، تبويب جديد، بحث، وسجل التصفّح.",
    heroJoin: "انضم إلى قائمة الانتظار",
    heroPromise: "نرسل إليك رسالة للتأكيد، ثم رسالة واحدة عند فتح ١٫٠. في كل رسالة رابط لمغادرة القائمة.",
    heroEmailHint: "name@example.com",
    dlSoonTitle: "سديم ١٫٠ يفتح قريبا",
    dlSoonPageTitle: "١٫٠ يفتح قريبا",
    proofTitle: "عربي من الأساس.",
    proofLead: "العربية ليست ترجمة في سديم، بل لغة العمل نفسه.",
    proofFacts: [
      ["٤٩", "ملفا عربيا مقابل ٤٦ إنجليزيا"],
      ["١٠", "رقع خاصة بالعربية"],
    ],
    dlSoonLead: "لا توجد ملفات للتنزيل بعد. اترك بريدك ونكتب إليك مرة واحدة عند الفتح.",
    dlSoonDescription: "سديم ١٫٠ لم يتوفر بعد. انضم إلى قائمة الانتظار لتصلك رسالة واحدة عند فتحه.",
    heroAlt: "التبويب الجديد في سديم وفوقه تبويبان: خانة البحث، وبطاقة اليوم بالساعة والطقس، وبطاقة تعدّ الإعلانات والمتتبعات المحظورة هذا الأسبوع، وبطاقة للأخبار.",
    ctaWindows: "نزّل النسخة التجريبية لويندوز",
    ctaWindowsRelease: "نزّل سديم لويندوز",
    ctaLinux: "نزّل النسخة التجريبية للينكس",
    ctaLinuxRelease: "نزّل سديم للينكس",
    // Until the beta's release is published, in place of the buttons.
    pendingTitle: "لم تصدر النسخة التجريبية بعد",
    pendingBody: "عند صدورها تظهر هنا أزرار التنزيل لويندوز ولينكس.",
    pendingPlanned: "ما في النسخة التجريبية",

    // The home page's features (site/lib/pages.mjs featuresSection): each a
    // heading, one or two sentences and a scene of the browser doing what
    // they say (site/scenes, named by the id in pages.mjs SCENE). A scene has
    // no words and is hidden from screen readers, so these carry the
    // meaning. Each title is something the reader does or gets (owner,
    // 2026-12-16), and no line names another Saqr Tech product: the blocker
    // is shown in the browser doing its work. Everything else is on the
    // features page (`everything`).
    featuresTitle: "ما يمكنك فعله في سديم",
    features: [
      {
        id: "blocked",
        title: "اعرف ما حاول كل موقع تحميله",
        body: "انقر الدرع بجانب العنوان لترى الإعلانات والمتتبعات التي أوقفها سديم في الموقع، وأوقف الحظر في موقع تثق به.",
      },
      {
        id: "tor",
        title: "افتح نافذة تمر عبر تور",
        body: "يتصل كل موقع فيها عبر شبكة تور، ولا يبقى منها شيء حين تُغلق آخر نافذة تور.",
      },
    ],
    everythingLink: "كل ما في سديم",

    // The features page (site/lib/pages.mjs featuresPage): every feature
    // with a screenshot from a built Sadim, cut to what its words say.
    // Saqr Tech's other products appear here only where they are built
    // into Sadim (the Wasl panel, Nour as the search engine). No line sells
    // Sadim by its languages (owner, 2026-12-16). A figure is shown only
    // when it was measured on Sadim, with a link to how (`proof`).
    everythingTitle: "كل ما في سديم",
    everythingLead: "ما يفعله سديم، ولكل ميزة صورة من المتصفح نفسه.",
    // The name of the list of the features' headings under the lead.
    jumpLabel: "الميزات في هذه الصفحة",
    everythingDescription: "ميزات سديم كلها، ولكل منها صورة من المتصفح: الحظر، ولوحة الموقع، والتبويب الجديد، والبحث، ووصل، والتبويبات، ونافذة تور، والشبكة الخاصة، والتوفير، والتحديثات.",
    proofLink: "كيف قيس ذلك",
    everything: [
      {
        id: "sshield",
        shot: "count",
        title: `${SSHIELD_AR} يحظر الإعلانات والمتتبعات`,
        body: `يوقف ${SSHIELD_AR} الإعلانات والمتتبعات قبل أن تحمّلها الصفحة. والرقم بجانب العنوان يعدّ ما أوقفه فيها، وبطاقة في التبويب الجديد تعدّ ما أوقفه هذا الأسبوع، على هذا الجهاز وحده.`,
        alt: `لوحة الموقع على ${iso("news.example")}: المحظور في هذه الصفحة ١٢، ثلاثة إعلانات وتسعة متتبعات، وأسماء خوادمها.`,
      },
      {
        id: "site",
        shot: "shield",
        title: "ضع قواعد لموقع واحد",
        body: "انقر الدرع بجانب العنوان لترى ما حاول الموقع تحميله، وأوقف الحظر في موقع تثق به.",
        alt: `لوحة الموقع على ${iso("news.example")}: المحظور في هذه الصفحة ٣، إعلان واحد ومتتبعان، وأسماء الخوادم، ومفتاح الحظر في هذا الموقع.`,
      },
      {
        id: "newtab",
        shot: "homephone",
        title: "اعرف الساعة والطقس في كل تبويب جديد",
        body: "يعرض التبويب الجديد صورة اليوم وخانة البحث، ثم بطاقات للوقت والتاريخ والطقس، وما حظره SShield هذا الأسبوع، ومن حيث توقّفت. وتشغّل عناوين نور أو توقف أي بطاقة من «تخصيص التبويب الجديد».",
        alt: "التبويب الجديد في سديم: خانة البحث، وبطاقة اليوم بالساعة والتاريخ والطقس، وبطاقة الإعلانات والمتتبعات المحظورة هذا الأسبوع.",
      },
      {
        id: "nour",
        shot: "nour",
        title: "ابحث بنور من شريط العنوان",
        body: "اكتب في شريط العنوان لتبحث بنور، محرك بحث صقر تك. ولتبحث بمحرك آخر، اختره من الإعدادات.",
        alt: "شريط العنوان وفيه «قطارات الليل»: «ابحث بـ نور»، ثم صفحة من السجل.",
      },
      {
        id: "wasl",
        shot: "wasl",
        title: "اسأل وصل عن الصفحة التي تقرؤها",
        body: `انقر الصفحة بالزر الأيمن واختر وصل ليلخّصها أو لتسأله عنها. لا يقرأ وصل صفحة إلا حين تطلب، وتدخل إليه بحساب ${iso("Saqr ID")}.`,
        alt: "قائمة الصفحة مفتوحة على خبر، وفيها قائمة وصل: «لخّص هذه الصفحة» و«اسأل عن هذه الصفحة».",
      },
      // The tabs row is out until its picture can be retaken (2026-12-20): the capture it used shows a repository's
      // name in the tab strip, and a repository name on our own site is the claim we removed from the words. It
      // comes back with the 2.5 capture; these are its words, kept so they need not be written again.
      //   id: "tabs", shot: "tabs",
      //   title: "اختر مكان التبويبات",
      //   body: "فوق شريط العنوان، أو في شريط جانبي فيه المساحات والمجلدات. مفتاح واحد ينقلها ويعيدها.",
      //   alt: "التبويبات في شريط جانبي بجانب التبويب الجديد: «سديم - ويكيبيديا»، و«تبويب جديد»، وصفحة أخرى.",
      {
        id: "split",
        shot: "split",
        title: "اقرأ صفحتين جنبًا إلى جنب",
        body: "ضع تبويبين في نافذة واحدة، لكل منهما نصفها، من قائمة التبويب أو من إجراءات شريط العنوان.",
        alt: "صفحتان من موقع أخبار واحد جنبًا إلى جنب في نافذة سديم واحدة.",
      },
      {
        id: "actions",
        shot: "actions",
        title: "نفّذ ما تريد بلوحة المفاتيح",
        body: "اضغط F2 لترى الإجراءات المتاحة الآن، من فتح عرض منقسم إلى حفظ الصفحة للقراءة لاحقًا، وبجانب كل منها اختصاره.",
        alt: "قائمة الإجراءات فوق صفحة: التبويبات، وفيها «ابحث في التبويبات المفتوحة» و«افتح عرضًا منقسمًا»، ثم الصفحة، وفيها «انسخ عنوان هذه الصفحة» و«افتح وضع القراءة أو أغلقه» مع اختصاراتها.",
      },
      {
        id: "reader",
        shot: "reader",
        title: "اقرأ المقال وحده",
        body: "يعرض وضع القراءة المقال دون بقية الصفحة، مع تاريخ نشره ومدة قراءته. وفي الشرق الأوسط وشمال أفريقيا يظهر التاريخ بالتقويمين.",
        alt: "وضع القراءة لمقال: عنوانه، و«قسم السفر»، و«نُشر في ١٧ ديسمبر ٢٠٢٦، الموافق ٨ رجب ١٤٤٨ هـ»، و«نحو دقيقتين».",
      },
      {
        id: "tor",
        shot: "tor",
        title: "افتح نافذة تمر عبر تور",
        body: "يتصل كل موقع فيها عبر شبكة تور، ولا يبقى منها شيء حين تُغلق آخر نافذة تور.",
        alt: "نافذة سديم عبر تور: تقول صفحتها «متصل بشبكة تور»، وتحتها زر «هوية جديدة».",
      },
      {
        id: "vpn",
        shot: "vpn",
        title: `استخدم ${iso("VPN")} أو خادمًا وسيطًا تملكه`,
        body: `أضف ملف ${iso("WireGuard")} أو خادمًا وسيطًا، ثم اختر أين تستخدمه: كل التبويبات أو النوافذ الخاصة أو حاوية واحدة. وإن انقطع الاتصال تنتظر الصفحات ولا تفتح دونه.`,
        alt: `الإعدادات، ${iso("VPN")}: «لا اتصالات بعد»، و«أضف ملف ${iso("WireGuard")}»، و«أضف خادمًا وسيطًا»، ثم «أين يُستخدم» مع اختيار لكل التبويبات والنوافذ الخاصة والحاوية.`,
      },
      {
        id: "savers",
        shot: "savers",
        title: "استخدم ذاكرة وبطارية وبيانات أقل",
        body: "يفرّغ سديم من الذاكرة التبويبات التي لم تستعملها منذ ساعتين، ويبطّئ المؤقتات في التبويبات الخلفية عندما يصل شحن البطارية إلى ٢٠٪. ومع «استخدم بيانات أقل» لا تبدأ مقاطع الفيديو حتى تشغّلها.",
        proof: "في صفحة اختبار فيها فيديو، خفّض «استخدم بيانات أقل» ما نزّلته الصفحة من ٨٫٩ ميغابايت إلى ٠٫١١ ميغابايت.",
        alt: "الإعدادات: «فرّغ من الذاكرة التبويبات التي لم تستعملها منذ مدة» بعد ساعتين، و«وفّر الطاقة عند العمل على البطارية»، و«استخدم بيانات أقل» وهو معطّل.",
      },
      {
        id: "import",
        shot: "arc",
        title: "انقل علاماتك ومساحاتك معك",
        body: "استورد العلامات والسجل وكلمات المرور من متصفح آخر. وتصل المساحات حاويات، مع تبويباتها المثبتة ومجلداتها.",
        alt: "نافذة «استورد بيانات المتصفح» وقد اختير متصفح آخر: العلامات و٥ مساحات (١٤ تبويبًا مثبتًا، ٧ مجلدات).",
      },
      {
        id: "updates",
        shot: "updates",
        title: "تحديثات تصل وحدها",
        body: "يبحث سديم عن التحديثات بنفسه ويثبّتها حين تعيد تشغيله. وبعد التحديث تُفتح صفحة الجديد فيه مرة واحدة.",
        alt: `نافذة «عن سديم»: الإصدار \u2066153.9.0.1b2\u2069، و«سديم محدَّث»، ورابط «ما الجديد».`,
      },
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
    privacyLocal: "يبقى على جهازك سجل التصفح والعلامات وكلمات المرور والتبويبات المفتوحة والتنزيلات والإعدادات. لا حساب لسديم ولا مزامنة: يُبنى المتصفح وحساب فايرفوكس والمزامنة مطفأين (identity.fxaccounts.enabled قيمته false)، فلا شيء من هذا مرتبط بحساب ولا يُرسل إلى أي مكان، وخادم المزامنة في مجلد sync/ غير موصول بأي بناء. وحين تختار ذلك يسجّل الدخول مرة واحدة بحساب Saqr ID للوحة وصل ومواقع صقر تك.",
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
      [`خادم قوائم ${SSHIELD_AR}`, "كل ٣٠ دقيقة لقواعد الطوارئ، وكل ٦ ساعات لقوائم الحظر. ولا يرسل من نافذة تور.", "لا شيء عنك. ينزّل سديم منه قوائم حظر موقعة، دون ملفات تعريف الارتباط.", `من الإعدادات، ${SSHIELD_AR}: أوقف «احظر الإعلانات والمتتبعات والمواقع الضارة». يتوقف الحظر أيضا.`],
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
    privacySite: "تقدم Cloudflare هذا الموقع لصقر تك، ولا يضع الموقع ملفات تعريف الارتباط ولا يحمّل نصوصا برمجية أو خطوطا أو صورا من مواقع أخرى. ويبقى اختيارك للغة وللوضع الفاتح أو الداكن في تخزين متصفحك لهذا الموقع.",
    privacyWaitlist: "تحفظ قائمة انتظار الميزات المدفوعة وقائمة إطلاق سديم ما تذكره صفحتاهما، وهل أكدت اشتراكك، ورمزا عشوائيا للروابط في رسائلهما. ولا تحفظان شيئا غير ذلك. وتعد القناة التي جاء منها كل تسجيل باليوم، ولا تحفظ في صف الشخص.",
    privacyContactTitle: "للتواصل",
    privacyContact: "تنشر صقر تك سديم وهذه السياسة، فراسلها بأي سؤال عنها.",
    privacyContactCompany: "التواصل مع صقر تك",
    privacySecurity: "كيف تبلغ عن مشكلة أمنية",
    privacyIssues: "الإبلاغ عن خلل على GitHub",

    channelBeta: "تجريبي",
    channelRelease: "إصدار",
    autoSecurity: "أحدث إصلاحات الأمان في المحرك \u2066{esr}\u2069.",

    // The download page.
    downloadPageTitle: "نزّل سديم",
    downloadPageLead: "اختر نظامك. بجانب كل ملف حجمه وبصمة SHA-256.",
    detected: "تستخدم {os}.",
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
      "نزّل هذه الحزمة، ثم افتح الطرفية في مجلدها، وشغّل هذه الأوامر لتثبيتها لحسابك، ولا يعمل كل أمر إلا إذا نجح الذي قبله:",
      "يجب أن يكون \u2066~/.local/bin\u2069 ضمن \u2066PATH\u2069، وهو كذلك في أغلب أسطح المكتب.",
    ],
    unsigned: `الملفات غير موقعة بعد. إذا أوقف ويندوز المثبت بنافذة «قام ${iso("Windows")} بحماية جهاز الكمبيوتر الخاص بك»، فاختر «مزيد من المعلومات»، ثم «تشغيل على أي حال».`,
    // The page that explains the warning once, linked wherever the warning is
    // mentioned (/<lang>/why-windows-warns/, pages.mjs whyWindowsPage).
    windowsWarnLink: "لماذا يحذّر ويندوز من الملف",
    windowsWarnTitle: "لماذا يحذّر ويندوز من سديم",
    windowsWarnDescription: "سديم غير موقّع بعد، فيتوقف ويندوز عند ملفه مرة واحدة. هذه الصفحة تشرح التحذير، والخطوات الثلاث التي تتجاوزه.",
    windowsWarnLead: "ويندوز لا يعرف هذا الملف بعد، لأنه غير موقّع. هذا ليس إنذاراً بخطر، بل إنذار بعدم المعرفة.",
    windowsWarnBody: "تظهر النافذة حين تشغّل المثبت، وتقول إن ويندوز لا يعرف من أصدر الملف. ثلاث خطوات تتجاوزها، ثم يثبت سديم ويعمل.",
    windowsWarnSteps: [
      {
        title: "اضغط «مزيد من المعلومات»",
        body: "النافذة تعرض اسم الناشر «ناشر غير معروف»، لأن الملف لم يوقّع بعد. «مزيد من المعلومات» هو الرابط الوحيد فيها الذي يفتح بقية الخيارات.",
      },
      {
        title: "اضغط «تشغيل على أي حال»",
        body: "يظهر هذا الزر بعد الخطوة الأولى، وهو يقول لويندوز إنك تعرف الملف وتريد تشغيله.",
      },
      {
        title: "تأكد أن الملف هو ملفنا",
        body: `بصمة الملف على صفحة التنزيل، وأمر واحد يطابقها ويطبع ${iso("True")}. لا تحتاج أن تقرأ البصمة بنفسك.`,
      },
    ],
    windowsWarnSigningTitle: "لماذا لا نوقّعه الآن",
    windowsWarnSigning: `التوقيع شهادة باسم المشروع. الشهادة التجارية ثمنها سنوي وتطلب شركة مسجلة، أما مؤسسة ${iso("SignPath")} فتوقّع المشاريع مفتوحة المصدر دون ذلك، وسديم في انتظار جوابها. والتوقيع وحده لا يمنع التحذير في أول أيام الملف، لأن ويندوز لا يعرف الملف الجديد بعد. لذلك تبقى هذه الصفحة بعد التوقيع أيضًا.`,
    windowsWarnDownload: "نزّل سديم",
    windowsWarnCheck: "تحقق من بصمة الملف قبل أن تفتحه",
    // What to do once a download finishes, shown under the link that started
    // it (pages.mjs nextStep): {file} is the file's name on the download page
    // and the kind of file in the home page's hero, {commands} links the
    // Linux commands, and {check} is the file's check command: the command
    // under the step on the download page, a link to it from the hero. A
    // file with no published checksum gets noChecksum, then the step without
    // the check.
    nextInstallerCheck: `عندما ينتهي التنزيل، افتح ${iso("PowerShell")} في المجلد الذي فيه {file}، وشغّل {check}. ولا تفتح الملف إلا إذا طبع الأمر ${iso("True")}. وإذا أوقفه ويندوز، فاختر «مزيد من المعلومات»، ثم «تشغيل على أي حال».`,
    nextPortableCheck: `عندما ينتهي التنزيل، افتح ${iso("PowerShell")} في المجلد الذي فيه {file}، وشغّل {check}. ولا تستخرج الملف إلا إذا طبع الأمر ${iso("True")}. وبعد استخراجه، افتح ${iso("sadim.exe")} في مجلد ${iso("sadim")}. وإذا أوقفه ويندوز، فاختر «مزيد من المعلومات»، ثم «تشغيل على أي حال».`,
    nextInstaller: "عندما ينتهي التنزيل، افتح {file}. وإذا أوقفه ويندوز، فاختر «مزيد من المعلومات»، ثم «تشغيل على أي حال».",
    nextPortable: `عندما ينتهي التنزيل، استخرج {file}، ثم افتح ${iso("sadim.exe")} في مجلد ${iso("sadim")}.`,
    nextLinux: "عندما ينتهي التنزيل، افتح الطرفية في المجلد الذي فيه {file}، وشغّل {commands}.",
    nextCheckBelow: "الأمر أدناه",
    nextCheckLink: "أمر التحقق منه",
    nextCommands: "أوامر التثبيت",
    nextFileInstaller: "المثبت",
    nextFilePortable: `ملف ${iso("zip")}`,
    nextFilePackage: "الحزمة",
    // The buttons under a command (pages.mjs copyButton).
    copyCommands: "انسخ الأوامر",
    copyCommand: "انسخ الأمر",
    copied: "نُسخ",
    copyFailed: "تعذّر النسخ. حدد النص وانسخه.",
    needsTitle: "ما يحتاج إليه",
    windowsNeeds: "نحو ٤٠٠ ميغابايت من مساحة القرص.",
    linuxNeeds: "لينكس \u2066x86-64\u2069 مع \u2066GTK 3\u2069، و\u2066glibc 2.18\u2069 أو أحدث، ومكتبة \u2066C++\u2069 من \u2066GCC 9\u2069 أو أحدث (وكلاهما في \u2066Ubuntu 20.04\u2069 و\u2066Debian 11\u2069)، ونحو ٤٠٠ ميغابايت من مساحة القرص.",
    noFiles: "لا توجد ملفات لهذا الجهاز. يعمل سديم على أجهزة الكمبيوتر بنظام ويندوز أو لينكس.",
    // A phone, in place of the home page's download button (pages.mjs
    // phoneSend): what Sadim runs on, and a way to get the link to a computer.
    phoneTitle: "يعمل سديم على أجهزة الكمبيوتر بنظام ويندوز أو لينكس",
    phoneBody: "أرسل الرابط إلى نفسك، ثم افتحه على جهاز الكمبيوتر.",
    phoneSend: "أرسل لي الرابط",
    phoneCopy: "انسخ الرابط",
    phoneCopied: "نُسخ الرابط",
    phoneCopyFailed: "تعذّر النسخ. حاول مرة أخرى، أو أرسل الرابط بالبريد.",
    phoneShareFailed: "تعذّرت المشاركة. انقر مرة أخرى لإرساله بالبريد.",
    phoneMailSubject: "رابط تنزيل سديم",
    checkTitle: "تحقق من الملف",
    checkBody: "كل ملف من صفحة إصدار سديم على GitHub.",
    checkRun: `قبل أن تفتح الملف، شغّل أمره في مجلده، فيطبع ${iso("OK")} أو ${iso("True")} إذا طابق الملف بصمة SHA\u2011256 المنشورة له.`,
    noChecksum: "لم تُنشر بصمة لهذا الملف، فلا يمكن التحقق منه.",
    // Why the command is there, before it is given (Karim, 2026-12-19: the
    // brand brief, «التنزيل: التحقق قبل الثقة»). The reason first, then one
    // copy button, then one button that opens the file it checked.
    checkWhy: "الملف غير موقّع بعد. هذا الأمر يثبت أن الملف الذي وصل إليك هو نفسه الذي أصدرناه، قبل أن تفتحه.",
    checkOpen: "تحققتُ، افتح الملف",
    checkLinux: "لينكس، في الطرفية",
    checkWindows: `ويندوز، في ${iso("PowerShell")}`,
    releasesLink: "كل الإصدارات وملفاتها على GitHub",
    notesTitle: "ملاحظات الإصدار",
    notesBody: "ما يضيفه كل إصدار، وإصلاحات الأمان فيه، في سجل التحديثات.",
    // The update files are signed with Sadim's key and the updater refuses
    // one that does not verify (docs/RELEASING-UPDATES.md).
    techTitle: "التحديثات",
    techRows: [
      "كل تحديث موقع بمفتاح سديم، ولا يثبت سديم تحديثا لا يطابق التوقيع.",
    ],
    // A version's notes, in three lines (Karim, 2026-12-19: the brand brief,
    // «ملاحظات التحديث»): what changed for the reader, what was fixed, and
    // what is still open. The version and the day sit under them, small.
    noteForYou: "ما تغيّر لك",
    noteKnown: "ما نعرفه ونعمل عليه",

    // The footer (site/lib/pages.mjs layout): the endorsement under the name,
    // with {name} and {operator} from launch/hosts.json, then the columns.
    footSadim: "سديم",
    footSource: "الشيفرة المصدرية",
    footLanguage: "اللغة",
    footLicence: "الرخصة",
    footWaitlist: "قائمة الانتظار",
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
    familyWasl: "وصل",
    familyNour: "نور",
    familySShield: "SShield",
    familyIcons: "أيقونات صقر",
    legalCompanyPrivacy: "خصوصية صقر تك",
    legalCompanyTerms: "شروط صقر تك",

    // The paid features waitlist (site/lib/pages.mjs waitlistPage,
    // worker/src/waitlist.js, docs/PRIVACY.md). Nothing is on sale and no price is set,
    // so none is shown. Each feature: its id (waitlist.js FEATURES), icon,
    // name, what it does, and a line beside it ("" for none).
    waitlistTitle: "انضم إلى قائمة الانتظار",
    waitlistLead: "سديم ١٫٠ لم يتوفر بعد. اترك بريدك ونكتب إليك مرة واحدة عند فتحه.",
    waitlistPaidTitle: "ميزات مدفوعة",
    waitlistPaidLead: "هذه الميزات مقابل رسوم. لا تباع بعد، ولم يحدد لها سعر.",
    waitlistPaidButton: "أبلغني عند توفرها",
    waitlistFeatures: [
      ["sync", "bookmark", "المزامنة بين أجهزتك", "العلامات نفسها على كل جهاز تستخدم فيه سديم. تبدأ المزامنة بالعلامات.", ""],
      ["vpn", "server", `شبكة ${iso("VPN")} تديرها صقر تك`, "تمر حركة سديم عبر خوادم تديرها صقر تك. تشغلها من الإعدادات.", `لتستخدم الآن ملف ${iso("WireGuard")} أو خادمًا وسيطًا تملكه، أضفه من الإعدادات.`],
    ],
    waitlistFormTitle: "انضم إلى قائمة الانتظار",
    waitlistEmail: "البريد الإلكتروني",
    waitlistPick: "الميزات",
    waitlistHoneypot: "اترك هذا الحقل فارغا",
    waitlistButton: "انضم إلى قائمة الانتظار",
    waitlistPromise: "نرسل إليك رسالة واحدة للتأكيد، ثم رسالة واحدة عند توفر الميزة. في كل رسالة رابط لمغادرة القائمة.",
    waitlistKept: "تحفظ القائمة عنوانك، والميزات التي اخترتها، ولغة الصفحة، وتواريخ انضمامك والرسالتين.",
    waitlistLeave: "يحذف العنوان إذا لم تؤكده خلال ٧ أيام من رسالة التأكيد، وبعد ١٢ شهرا من رسالة توفر الميزة.",
    waitlistArcTitle: "يؤسفنا أن نسمع بخبر إغلاق Arc",
    waitlistArcBody: "يتوقف Arc عن العمل في ٢٢ ديسمبر. لم يصدر سديم ١٫٠ بعد، فانضم إلى القائمة أدناه لتعرف عند صدوره، واحتفظ بـ Arc مثبتا حتى تثبت سديم: يقرأ الاستيراد مساحاتك وتبويباتك المثبتة ومجلداتك من ملفك الشخصي على حاسبك.",
    waitlistArcTitleAfter: "يؤسفنا أن Arc لم يعد يعمل",
    waitlistArcBodyAfter: "توقف Arc عن العمل في ٢٢ ديسمبر. لم يصدر سديم ١٫٠ بعد، فانضم إلى القائمة أدناه لتعرف عند صدوره، واحتفظ بـ Arc مثبتا حتى تثبت سديم: يقرأ الاستيراد مساحاتك وتبويباتك المثبتة ومجلداتك من ملفك الشخصي على حاسبك.",
    waitlistJoinedTitle: "أكد عنوانك",
    waitlistJoinedBody: "سنرسل إليك رسالة فيها رابط للتأكيد، ولن نرسل إليك شيئا آخر قبل أن تؤكد. إن لم تصل خلال بضع دقائق، فتحقق من مجلد البريد المزعج، ثم أدخل عنوانك مرة أخرى لتصلك رسالة ثانية.",
    waitlistRetryTitle: "لم يضف العنوان",
    waitlistRetryBody: "تحقق من العنوان واختر ميزة واحدة على الأقل. إذا أرسلت النموذج عدة مرات، فأعد المحاولة بعد ساعة.",
    waitlistBack: "العودة إلى قائمة الانتظار",
    waitlistConfirmedTitle: "أنت في قائمة الانتظار",
    waitlistConfirmedBody: "نرسل إليك رسالة واحدة عند توفر الميزة. في الرسالة رابط لمغادرة القائمة.",
    waitlistLeftTitle: "غادرت قائمة الانتظار",
    waitlistLeftBody: "حذف عنوانك من قائمة كل ميزة. لن نرسل إليك شيئا.",
    waitlistExpiredTitle: "هذا الرابط لم يعد يعمل",
    waitlistExpiredBody: "يحذف العنوان إذا لم يؤكد خلال ٧ أيام من رسالة التأكيد. انضم مرة أخرى من صفحة قائمة الانتظار.",
    waitlistLeaveTitle: "مغادرة قائمة الانتظار",
    waitlistLeaveBody: "يحذف عنوانك من قائمة كل ميزة، ولن نرسل إليك شيئا بعد ذلك.",
    waitlistLeaveButton: "غادر قائمة الانتظار",
    waitlistConfirmTitle: "تأكيد العنوان",
    waitlistConfirmBody: "اضغط الزر أدناه لتأكيد عنوانك. تصلك رسالة واحدة عند توفر الميزة.",
    waitlistConfirmButton: "أكّد العنوان",

    logTitle: "سجل التحديثات",
    logIntro: "كل إصدارات سديم، وما تغير في كل منها.",
    logEmpty: "لم يصدر أي إصدار بعد. يبدأ السجل مع ١٫٠.",
    planned: "مخطط",
    draftNotice: "لم يصدر هذا الإصدار بعد. تعرض هذه الصفحة ما هو مخطط له.",
    whatsNew: "الجديد في سديم \u2066{version}\u2069",
    updatedFrom: "حدّث سديم نفسه من الإصدار \u2066{from}\u2069.",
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
    // The home page's last two sections (site/lib/pages.mjs).
    whatsNewTitle: "اقرأ ما تغيّر",
    closingTitle: "نزّل سديم",
    closingBody: "اختر نظامك لترى ملفاته وطريقة تثبيته.",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "لا توجد صفحة على هذا العنوان.",
    home: "الصفحة الرئيسية",
    // The line under the copyright: the notice Mozilla's trademark policy
    // asks for, and the licence.
    footer: "سديم مبني على Firefox ESR، ولا يرتبط رسميا بـ Mozilla. ‏Firefox علامة تجارية لمؤسسة Mozilla. سديم منشور بموجب رخصة Mozilla العامة 2.0.",
  },
  en: {
    name: "Sadim",
    searchName: "Sadim Browser",
    title: "Sadim Browser by Saqr Tech, blocks ads and trackers",
    titleRelease: "Sadim Browser from Saqr Tech, which blocks ads and trackers",
    description: "Sadim is a web browser from Saqr Tech for Windows and Linux, built on Firefox ESR. SShield blocks ads and trackers, and Wasl AI and Nour search are built in.",
    downloadDescription: "Download Sadim for Windows 10 and 11 or Linux, 64-bit. Every file is listed with its size and SHA-256 checksum, with install steps for each system.",
    privacyDescription: "Sadim's privacy policy lists what stays on your device, every connection the browser makes on its own, who receives it and when, and the setting that turns it off.",
    logDescription: "Sadim's update log lists every version with its date, what it added and fixed, and the security fixes it includes. Each version has a page of its own.",
    waitlistDescription: "Sadim 1.0 opens soon. Join the waitlist for one email when it opens, and say which paid features you want to hear about.",
    shareBy: "by Saqr Tech",
    shareAlt: "Sadim's mark and name, with the line A web browser that blocks ads and trackers. By Saqr Tech.",
    shareAltBoth: "Sadim's mark and its two names, Sadim and سديم, with the lines A web browser that blocks ads and trackers. and متصفح ويب يحظر الإعلانات والمتتبعات. By Saqr Tech.",
    skip: "Skip to content",
    navFeatures: "Features",
    navPrivacy: "Privacy",
    navDownload: "Download",
    navUpdateLog: "Update log",
    menu: "Menu",
    langName: "English",
    themeDark: "Dark theme",

    channel: "Beta for Windows and Linux",
    heroLine: "A web browser that blocks ads and trackers.",
    heroTitle: "The web without ads or trackers.",
    heroAccent: "without",
    heroSub: "Sadim is a web browser from Saqr Tech.",
    // The systems, said at the button (competitor comparison, 2026-12-20):
    // every browser site names them beside the call to action, not in a paragraph.
    heroPlatforms: "Windows and Linux",
    playRecording: "Play the recording",
    heroVideoAlt: "The recording: a Wikipedia article on Mount Fuji, then a new tab, a search with its results, and the sidebar with the history of what was open.",
    heroVideoLine: "Sadim at work: a page, a new tab, a search, the history panel.",
    heroJoin: "Join the waitlist",
    heroPromise: "We send one email to confirm, then one when 1.0 opens. Every email has a link to leave.",
    heroEmailHint: "name@example.com",
    dlSoonTitle: "Sadim 1.0 opens soon",
    dlSoonPageTitle: "1.0 opens soon",
    proofTitle: "Stopped before the page loads. A new rule reaches every browser in 30 minutes.",
    proofLead: "The shield runs in the network path, not over the page, so most ads and trackers never reach the browser at all.",
    proofFacts: [
      ["Network path", "blocking happens before the page, not over it"],
      ["SHA-256", "every filter file is named by its own hash"],
    ],
    dlSoonLead: "There are no files to download yet. Leave an email and we write once, when it opens.",
    dlSoonDescription: "Sadim 1.0 is not available yet. Join the waitlist to hear once, when it opens.",
    heroAlt: "Sadim's new tab with two tabs open: the search box, the Today card with the time and the weather, a card counting the ads and trackers blocked this week, and a news card.",
    ctaWindows: "Download the beta for Windows",
    ctaWindowsRelease: "Download Sadim for Windows",
    ctaLinux: "Download the beta for Linux",
    ctaLinuxRelease: "Download Sadim for Linux",
    pendingTitle: "The beta is not released yet",
    pendingBody: "When it is released, download buttons for Windows and Linux appear here.",
    pendingPlanned: "What the beta includes",

    featuresTitle: "What you can do with Sadim",
    features: [
      {
        id: "blocked",
        title: "See what each site tried to load",
        body: "Click the shield beside the address to see the ads and trackers Sadim stopped on that site, and turn blocking off on a site you trust.",
      },
      {
        id: "tor",
        title: "Open a window that goes through Tor",
        body: "Every site in it connects through the Tor network, and nothing stays once you close the last Tor window.",
      },
    ],
    everythingLink: "Everything in Sadim",

    everythingTitle: "Everything in Sadim",
    everythingLead: "What Sadim does, each with a screenshot from the browser itself.",
    jumpLabel: "Features on this page",
    everythingDescription: "Every Sadim feature, each with a screenshot from the browser: blocking, the site panel, the new tab, search, Wasl, tabs, the Tor window, your own VPN, the savers and updates.",
    proofLink: "How it was measured",
    everything: [
      {
        id: "sshield",
        shot: "count",
        title: "SShield blocks ads and trackers",
        body: "SShield stops ads and trackers before the page loads them. The number beside the address counts what it stopped on the page, and a new tab's card counts what it stopped this week, on this device only.",
        alt: "The site panel on news.example: Blocked on this page: 12, 3 ads and 9 trackers, and the servers they came from.",
      },
      {
        id: "site",
        shot: "shield",
        title: "Set rules for one site",
        body: "Click the shield beside the address to see what the site tried to load, and turn blocking off on a site you trust.",
        alt: "The site panel on news.example: 3 blocked on this page, 1 ad and 2 trackers, the servers they came from, and the switch for this site.",
      },
      {
        id: "newtab",
        shot: "homephone",
        title: "Time and weather in every new tab",
        body: "A new tab shows the picture of the day with the search box, then cards for the time, the date and the weather, what SShield blocked this week, and where you left off. Turn on Headlines from Nour, or turn any card off, in Customize new tab.",
        alt: "Sadim's new tab: the search box, the Today card with the time, the date and the weather, and the card of ads and trackers blocked this week.",
      },
      {
        id: "nour",
        shot: "nour",
        title: "Search with Nour from the address bar",
        body: "Type in the address bar to search with Nour, Saqr Tech's search engine. To search with another engine, pick it in Settings.",
        alt: "The address bar with night trains typed: Search with Nour, then a page from your history.",
      },
      {
        id: "wasl",
        shot: "wasl",
        title: "Ask Wasl about the page you read",
        body: "Right-click a page and choose Wasl to summarise it or ask about it. Wasl reads a page only when you ask, and you sign in with your Saqr ID.",
        alt: "The page menu open on a news story, with Wasl's submenu: Summarise this page, Ask about this page.",
      },
      // The tabs row is out until its picture can be retaken (2026-12-20): the capture it used shows a repository's
      // name in the tab strip, and a repository name on our own site is the claim we removed from the words. It
      // comes back with the 2.5 capture; these are its words, kept so they need not be written again.
      //   id: "tabs", shot: "tabs",
      //   title: "Choose where your tabs sit",
      //   body: "Above the address bar, or in a sidebar with spaces and folders. One switch moves them, and back.",
      //   alt: "Tabs in a sidebar beside the new tab: Nebula on Wikipedia, New tab, and another page.",
      {
        id: "split",
        shot: "split",
        title: "Read two pages side by side",
        body: "Put two tabs in one window, each with half of it, from the tab menu or the address bar's actions.",
        alt: "Two pages of the same news site side by side in one Sadim window.",
      },
      {
        id: "actions",
        shot: "actions",
        title: "Do it from the keyboard with F2",
        body: "Press F2 for the actions you can run now, from opening split view to saving the page to read later, each with its shortcut.",
        alt: "The actions list over a page: Tabs, with Search open tabs and Open split view, then Page, with Copy this page's address and Open or close reader view, and their shortcuts.",
      },
      {
        id: "reader",
        shot: "reader",
        title: "Read the article alone",
        body: "Reader view shows the article without the rest of the page, with the date it was published and how long it takes to read.",
        alt: "Reader view of an article: its title, Travel desk, the date it was published, and About 1 minute.",
      },
      {
        id: "tor",
        shot: "tor",
        title: "Open a window that goes through Tor",
        body: "Every site in it connects through the Tor network, and nothing stays once you close the last Tor window.",
        alt: "A Sadim window through Tor: its page says Connected to the Tor network, with a New identity button under it.",
      },
      {
        id: "vpn",
        shot: "vpn",
        title: "Use your own VPN or proxy",
        body: "Add a WireGuard file or a proxy, then choose where it applies: all tabs, private windows or one container. If the connection drops, pages wait instead of opening without it.",
        alt: "Settings, VPN: No connections yet, Add WireGuard file, Add proxy, then Where to use it, with a choice for all tabs, private windows and a container.",
      },
      {
        id: "savers",
        shot: "savers",
        title: "Use less memory, battery and data",
        body: "Sadim unloads tabs you have not used for 2 hours, and slows timers in background tabs when the battery reaches 20%. With Use less data on, videos wait until you play them.",
        proof: "On a test page with a video, Use less data cut what the page downloaded from 8.9 MB to 0.11 MB.",
        alt: "Settings: Unload tabs you have not used for a while, after 2 hours; Save energy on battery; Use less data, off.",
      },
      {
        id: "import",
        shot: "arc",
        title: "Bring your bookmarks and spaces with you",
        body: "Import bookmarks, history and passwords from another browser. Spaces come over as containers, with their pinned tabs and folders.",
        alt: "The Import browser data window with another browser picked: Bookmarks and 5 spaces (14 pinned tabs, 7 folders).",
      },
      {
        id: "updates",
        shot: "updates",
        title: "Stay up to date without asking",
        body: "Sadim checks for updates itself and installs them when you restart it. After an update, its What's new page opens once.",
        alt: "The About Sadim window: Version 153.9.0.1b2, Sadim is up to date, and the What's new link.",
      },
    ],

    privacyNot: "Sadim does not send usage data, ad requests, or search suggestions before you type.",
    privacyMore: "The full list as measured, with every server name",
    privacyPageLink: "The full privacy policy",

    privacyPageTitle: "Privacy policy",
    privacyPageLead: "What Sadim keeps on your device, what it sends and to whom, and the setting that turns each connection off.",
    privacyUpdated: "Last updated {date}.",
    privacyLocalTitle: "What stays on your device",
    privacyLocal: "Your history, bookmarks, passwords, open tabs, downloads and settings stay on your device. Sadim has no account and no sync: the browser is built with Firefox's account and sync switched off (identity.fxaccounts.enabled is false), so none of this is tied to an account or sent anywhere, and the sync server in sync/ is not connected to a build. When you choose to, it signs in once with your Saqr ID, for the Wasl panel and Saqr Tech's sites.",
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
      ["SShield's list server", "Every 30 minutes for the emergency rules, and every 6 hours for the block lists. Never from a Tor window.", "Nothing about you. Sadim downloads signed block lists from it, with no cookies.", "In Settings, SShield, turn off Block ads, trackers and harmful sites. Blocking stops too."],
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
    privacySite: "Cloudflare serves this website for Saqr Tech, and the site sets no cookies and loads no scripts, fonts or pictures from other sites. Your light or dark choice stays in your browser's storage for this site.",
    privacyWaitlist: "The paid features waitlist and the launch list keep what their pages list, whether you confirmed, and a random code for the links in their emails. They keep nothing else. The channel a signup came through is counted by the day and is not stored on the person's row.",
    privacyContactTitle: "Contact",
    privacyContact: "Saqr Tech publishes Sadim and this policy. Write to Saqr Tech with any question about it.",
    privacyContactCompany: "Contact Saqr Tech",
    privacySecurity: "How to report a security problem",
    privacyIssues: "Report a bug on GitHub",

    channelBeta: "Beta",
    channelRelease: "Release",
    autoSecurity: "The latest security fixes for the engine ({esr}).",

    downloadPageTitle: "Download Sadim",
    downloadPageLead: "Choose your system. Every file is listed with its size and SHA-256 checksum.",
    detected: "You use {os}.",
    detectedOther: "There are no files for your system. These systems have files:",
    notReleased: "Not released yet",
    version: "Version {version}",
    betaVersion: "Beta, version {version}",
    windows: "Windows 10 and 11, 64\u2011bit",
    linux: "Linux, 64\u2011bit",
    windowsName: "Windows",
    linuxName: "Linux",
    // Never shown: an English page offers the English installer only
    // (Regional, above; pages.mjs offered). Both installers put the same
    // browser on the computer, and only the installer's own words differ.
    installerAr: "Installer in Arabic",
    installerEn: "Installer",
    portable: "Without an installer (zip)",
    linuxPackage: "tar.xz package",
    size: "{size} MB",
    checksum: "SHA-256 checksum",
    allFiles: "All files and checksums",
    filesTitle: "Files",
    installTitle: "Installing",
    installSteps: [
      "Download the installer.",
      "Run it. Sadim installs for your account, with no administrator rights.",
      "After that, Sadim updates itself and tells you what changed.",
    ],
    linuxSteps: [
      "Download this package, open a terminal in its folder, and run these commands to install it for your account. Each runs only if the one before it worked:",
      "~/.local/bin must be on your PATH, as it is on most desktops.",
    ],
    unsigned: "The files are not signed yet. If Windows stops the installer with a Windows protected your PC window, choose More info, then Run anyway.",
    windowsWarnLink: "Why Windows warns about the file",
    windowsWarnTitle: "Why Windows warns about Sadim",
    windowsWarnDescription: "Sadim isn't signed yet, so Windows stops at its file once. This page explains the warning, and the three steps past it.",
    windowsWarnLead: "Windows hasn't seen this file before, because it isn't signed yet. That isn't a warning of danger; it's a warning of not knowing.",
    windowsWarnBody: "The window appears when you run the installer, and says Windows doesn't know who published the file. Three steps get past it, and then Sadim installs and runs.",
    windowsWarnSteps: [
      {
        title: "Choose More info",
        body: "The window names the publisher as Unknown publisher, because the file isn't signed yet. More info is the only link in it that opens the rest of the options.",
      },
      {
        title: "Choose Run anyway",
        body: "That button appears after the first step. It tells Windows you know the file and mean to run it.",
      },
      {
        title: "Check the file is ours",
        body: "The file's fingerprint is on the download page, and one command compares them and prints True. You don't have to read the fingerprint yourself.",
      },
    ],
    windowsWarnSigningTitle: "Why we don't sign it yet",
    windowsWarnSigning: "Signing needs a certificate in the project's name. A commercial certificate costs every year and asks for a registered company; SignPath Foundation signs projects without a commercial certificate, and Sadim is waiting on its answer. Signing alone doesn't stop the warning in a file's first days either, because Windows hasn't seen the new file yet. So this page stays after we sign too.",
    windowsWarnDownload: "Download Sadim",
    windowsWarnCheck: "Check the file's fingerprint before you open it",
    nextInstallerCheck: "When the download finishes, open PowerShell in the folder that holds {file} and run {check}. Open the file only if the command prints True. If Windows stops it, choose More info, then Run anyway.",
    nextPortableCheck: "When the download finishes, open PowerShell in the folder that holds {file} and run {check}. Extract the file only if the command prints True. Then open sadim.exe in the sadim folder. If Windows stops it, choose More info, then Run anyway.",
    nextInstaller: "When the download finishes, open {file}. If Windows stops it, choose More info, then Run anyway.",
    nextPortable: "When the download finishes, extract {file}, then open sadim.exe in the sadim folder.",
    nextLinux: "When the download finishes, open a terminal in the folder that holds {file} and run {commands}.",
    nextCheckBelow: "the command below",
    nextCheckLink: "its check command",
    nextCommands: "the install commands",
    nextFileInstaller: "the installer",
    nextFilePortable: "the zip file",
    nextFilePackage: "the package",
    copyCommands: "Copy the commands",
    copyCommand: "Copy the command",
    copied: "Copied",
    copyFailed: "Couldn't copy. Select the text and copy it.",
    // What each system needs (docs/INSTALL.md, "What Sadim needs"): the
    // newest glibc and libstdc++ symbols the Linux build's binaries ask for,
    // and the space the extracted files take, about 370 MB on Linux and 411 MB
    // on Windows for 153.9.0.1b1.
    needsTitle: "What it needs",
    windowsNeeds: "About 400 MB of disk space.",
    linuxNeeds: "An x86-64 Linux with GTK 3, glibc 2.18 or newer and the C++ library of GCC 9 or newer (Ubuntu 20.04 and Debian 11 have both), and about 400 MB of disk space.",
    // A computer with no file (a Mac): shown by download.js under the home
    // page's button. A phone gets phoneTitle and the way to send the link.
    noFiles: "There are no files for this device. Sadim runs on Windows and Linux computers.",
    phoneTitle: "Sadim runs on Windows and Linux computers",
    phoneBody: "Send yourself the link, then open it on your computer.",
    phoneSend: "Send me the link",
    phoneCopy: "Copy link",
    phoneCopied: "Link copied",
    phoneCopyFailed: "Couldn't copy. Try again, or send it by email.",
    phoneShareFailed: "Couldn't share. Tap again to send it by email.",
    phoneMailSubject: "Sadim download link",
    checkTitle: "Check your file",
    checkBody: "Every file comes from Sadim's release page on GitHub.",
    checkRun: "Before you open a file, run its command in its folder: it prints OK or True when the file matches its published SHA\u2011256 checksum.",
    noChecksum: "No checksum was published for this file, so it cannot be checked.",
    checkWhy: "This file isn't signed yet. This command proves the file you received is the one we published, before you open it.",
    checkOpen: "I checked it, open the file",
    checkLinux: "Linux, in a terminal",
    checkWindows: "Windows, in PowerShell",
    releasesLink: "Every release and its files on GitHub",
    notesTitle: "Release notes",
    notesBody: "What each version adds, and its security fixes, are in the update log.",
    techTitle: "Updates",
    techRows: [
      "Every update is signed with Sadim's key, and Sadim installs none that fails the check.",
    ],
    noteForYou: "What changed for you",
    noteKnown: "What we know and are working on",

    footSadim: "Sadim",
    footSource: "Source code",
    footLanguage: "Language",
    footLicence: "Licence",
    footWaitlist: "Waitlist",
    footHelp: "Help",
    helpCentre: "Help centre",
    helpCommunity: "Community",
    helpFeedback: "Feedback",
    helpSecurity: "Report a security problem",
    helpEmail: "Email us",
    footCompany: "Company",
    companyAbout: "About Saqr Tech",
    familyWasl: "Wasl",
    familyNour: "Nour",
    familySShield: "SShield",
    familyIcons: "Saqr Icons",
    legalCompanyPrivacy: "Saqr Tech privacy",
    legalCompanyTerms: "Saqr Tech terms",

    waitlistTitle: "Join the waitlist",
    waitlistLead: "Sadim 1.0 is not out yet. Leave an email and we write once, when it opens.",
    waitlistPaidTitle: "Paid features",
    waitlistPaidLead: "These features cost a fee. They are not on sale yet, and no price is set.",
    waitlistPaidButton: "Tell me when these open",
    waitlistFeatures: [
      ["sync", "bookmark", "Sync between your devices", "The same bookmarks on every computer where you use Sadim. Sync starts with bookmarks.", ""],
      ["vpn", "server", "A VPN run by Saqr Tech", "Sadim's traffic goes through servers that Saqr Tech runs. You turn it on in Settings.", "To use your own WireGuard file or proxy now, add it in Settings."],
    ],
    waitlistFormTitle: "Join the waitlist",
    waitlistEmail: "Email address",
    waitlistPick: "Features",
    waitlistHoneypot: "Leave this field empty",
    waitlistButton: "Join the waitlist",
    waitlistPromise: "We send you one email to confirm, then one when it opens. Every email has a link to leave.",
    waitlistKept: "The list keeps your address, the features you picked, the page's language, and the dates you joined and were emailed.",
    waitlistLeave: "Your address is deleted if you do not confirm it within 7 days of the confirm email, and 12 months after the email that a feature is open.",
    waitlistArcTitle: "We are sorry to hear Arc is closing",
    waitlistArcBody: "Arc stops working on 22 December. Sadim 1.0 is not out yet, so join the list below to hear when it opens, and keep Arc installed until you install Sadim: the import reads your spaces, pinned tabs and folders from the profile on your PC.",
    waitlistArcTitleAfter: "We are sorry Arc has closed",
    waitlistArcBodyAfter: "Arc stopped working on 22 December. Sadim 1.0 is not out yet, so join the list below to hear when it opens, and keep Arc installed until you install Sadim: the import reads your spaces, pinned tabs and folders from the profile on your PC.",
    waitlistJoinedTitle: "Confirm your address",
    waitlistJoinedBody: "We will send you an email with a link to confirm, and nothing else until you confirm. If it has not arrived in a few minutes, check your spam folder, then enter your address again to have another sent.",
    waitlistRetryTitle: "The address was not added",
    waitlistRetryBody: "Check the address and pick at least one feature. If you sent the form several times, try again in an hour.",
    waitlistBack: "Back to the waitlist",
    waitlistConfirmedTitle: "You are on the waitlist",
    waitlistConfirmedBody: "We send you one email when the feature opens. It has a link to leave the list.",
    waitlistLeftTitle: "You have left the waitlist",
    waitlistLeftBody: "Your address was deleted from every feature's list. Nothing more is sent to you.",
    waitlistExpiredTitle: "This link no longer works",
    waitlistExpiredBody: "An address is deleted if it is not confirmed within 7 days of the confirm email. Join again from the waitlist page.",
    waitlistLeaveTitle: "Leave the waitlist",
    waitlistLeaveBody: "Your address is deleted from every feature's list, and nothing more is sent to you.",
    waitlistLeaveButton: "Leave the waitlist",
    waitlistConfirmTitle: "Confirm your address",
    waitlistConfirmBody: "Press the button below to confirm your address. You get one email when the feature opens.",
    waitlistConfirmButton: "Confirm my address",

    logTitle: "Update log",
    logIntro: "Every version of Sadim, and what changed in each.",
    logEmpty: "No version is released yet. The log starts at 1.0.",
    planned: "Planned",
    draftNotice: "This version is not released yet. This page shows what is planned for it.",
    whatsNew: "What's new in Sadim {version}",
    updatedFrom: "Sadim updated itself from version {from}.",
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
    // The home page's last two sections (site/lib/pages.mjs).
    whatsNewTitle: "See what changed",
    closingTitle: "Download Sadim",
    closingBody: "Pick your system to see its files and how to install them.",
    notFoundTitle: "Page not found",
    notFoundBody: "There is no page at this address.",
    home: "Home",
    footer: "Sadim is built on Firefox ESR and is not officially associated with Mozilla. Firefox is a trademark of the Mozilla Foundation. Sadim is released under the Mozilla Public License 2.0.",
  },
};

