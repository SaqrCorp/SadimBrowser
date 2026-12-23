// The home page's words (owner, 2026-12-20; rebuilt 2026-12-21).
// Written in each language rather than translated: the Arabic sentence is its
// own sentence, not a rendering of the English one.
//
// 2026-12-21, the owner read the page and said it was still static and still
// generic, and named the bar: "موقع zen و dia". So the page is not a list of
// claims any more. It is one sentence that says what the browser actually does,
// the window itself at real scale under it, one section that reads a real
// capture close up, and the ask. The drawings he had asked for on 2026-12-20 are
// gone from the home page: he has since said the page must show the product, not
// a drawing of it, and the drawings stay on /features/ where they are the
// figures of the features they describe.
//
// The English page carries no claim about Arabic (owner, 2026-12-20, 22:41):
// the product is going international and an English reader should not be told
// which language came first. The Arabic page keeps it: it belongs to the reader
// it is written for.
//
// 2026-12-21, 10:03, the owner read the first screen and said the browser
// looked like it was only about privacy: «متخليش ساديم كانه فقط للخصوصية بس
// لا لكمان السرعة والاداء بتاعه والشغل التقيل والمميزات التانية». So the first
// screen is the browser doing its work, and blocking is one of the things in it
// rather than the only thing: the sentence says the browser carries the work,
// the line under it names the five things that are in the window, and the line
// after that is the one measured number we can put beside them. Blocking is
// still in the first screen, third of the five.
//
// Every number here is a measurement of a named build, with the build inside
// the sentence that carries it, the way the captures carry theirs. `measure`
// is the data saver, re-measured on the build the page shows (owner via main,
// 2026-12-21: a nine-day-old number should not be the stalest thing on the
// page): docs/PERFORMANCE.md section 6, 153.9.0.1b3, a test page served from
// this machine with a video, a prefetch and a preconnect, bytes counted by the
// server, four runs each way, the same every run (8,286,556 to 113,770). The
// 2026-12-15 run on 153.9.0.1b1 is section 5 (8,920,391 to 113,841). No speed
// or memory figure goes on this page: the only ones that exist are from d2236a1
// on 2026-12-11 and Sadim is behind on all of them (docs/PERFORMANCE.md
// section 2).
export const HOME_A = {
  "en": {
    "sentence": "A browser that does the heavy lifting.",
    "accent": "heavy lifting",
    "cta": "Join the waitlist",
    "plateAlt": "A recording of Sadim on a news page: the shield beside the address bar counts what it stopped",
    "plateCaption": "Sadim on news.example, recorded from the running build {build}.",
    "product": {
      "title": "The window is the product, so here it is as markup.",
      "alt": "A Sadim window built in the page: two tabs, the shield with its count beside the address field, the spaces rail, and the page under it.",
      "tab": "New Tab", "tab2": "Slow page", "field": "Search with Nour",
      "pageTitle": "news.example", "pageMeta": "Blocked on this page: 12"
    },
    "firstAlt": "The Sadim window on a new tab: the picture of the day, the search field, and today's weather in Cairo.",
    "firstCaption": "The Sadim window, build {build}, on news.example.",
    "moves": {
      "title": "Built right into the window.",
      "items": [
        { "num": "01", "name": "Blocking", "line": "Requests are refused at the route before a page loads ads or trackers." },
        { "num": "02", "name": "Spaces", "line": "Keep tabs in a sidebar with spaces and folders, or above the address bar. One switch moves them." },
        { "num": "03", "name": "Tor", "line": "Route one window through Tor while every other window keeps its session and its sites." }
      ]
    },
    "bento": {
      "split": {
        "title": "Read two pages side by side.",
        "body": "Put two tabs inside one window, each with half the screen, from the tab menu or address bar actions.",
        "caption": "Split view, build 153.9.0.1b2."
      },
      "actions": {
        "title": "Run browser actions with F2.",
        "body": "Press F2 to search tabs, switch layouts, open a Tor window, or save a page, each with its shortcut beside it.",
        "caption": "Actions palette, build 153.9.0.1b2."
      },
      "vpn": {
        "title": "Your own VPN or proxy.",
        "body": "Add a WireGuard file or proxy for all tabs, private windows, or one container. When it drops, pages wait instead of opening without it.",
        "caption": "Settings, VPN, build 153.9.0.1b2."
      },
      "savers": {
        "title": "Less memory, battery, and data.",
        "body": "Unused tabs unload after 2 hours, background tabs slow down at 20% battery, and Use less data holds videos until you press play.",
        "caption": "Settings, Performance, build 153.9.0.1b2."
      }
    },
    "savers": {
      "title": "Less memory, battery, and data.",
      "body": "Unused tabs unload after 2 hours, background tabs slow down at 20% battery, and Use less data holds videos until you press play.",
      "caption": "Settings, Performance, build 153.9.0.1b2."
    },
    "shield": {
      "title": "This page asked for an ad and a tracker. Neither left.",
      "body": [
        "The shield counts what Sadim stopped, site by site, and names who asked: here an ad network and an analytics network, and neither arrived.",
        "On a site you trust, one switch turns blocking off, and what it stopped comes back."
      ],
      "alt": "The shield panel in Sadim: two blocked on this page, one ad, one tracker, with the two hosts named",
      "caption": "The shield on news.example, from the Sadim window, build 153.9.0.1b3."
    },
    "arabic": null,
    "close": {
      "title": "1.0 opens soon.",
      "body": "Leave your email to hear the day Sadim 1.0 opens for Windows and Linux.",
      "button": "Join the waitlist",
      "promise": "Two emails: one to confirm, one when 1.0 opens. Leave any time."
    }
  },
  "ar": {
    "sentence": "متصفح يحمل عنك العمل الشاق.",
    "accent": "العمل الشاق",
    "cta": "انضم إلى قائمة الانتظار",
    "plateAlt": "تسجيل من سديم على صفحة أخبار: الدرع بجانب شريط العنوان يعدّ ما أوقفه",
    "plateCaption": "سديم على news.example، مسجَّل من البناء {build}.",
        "product": {
      "title": "النافذة هي المنتج، فها هي مكتوبة في الصفحة.",
      "alt": "نافذة سديم مبنية داخل الصفحة: تبويبان، والدرع وعدّاده بجانب حقل العنوان، وشريط المساحات، والصفحة تحته.",
      "tab": "تبويب جديد", "tab2": "صفحة بطيئة", "field": "أبحث مع نور",
      "pageTitle": "news.example", "pageMeta": "المحظور في هذه الصفحة: ١٢"
    },
    "firstAlt": "نافذة سديم على تبويب جديد: صورة اليوم، وحقل البحث، وطقس القاهرة اليوم.",
    "firstCaption": "نافذة سديم، البناء {build}، على news.example.",
    "moves": {
      "title": "ثلاث قدرات داخل النافذة نفسها.",
      "items": [
        { "num": "٠١", "name": "الحجب", "line": "تُرفض الطلبات عند مسار الاتصال قبل أن تحمّل الصفحة إعلانات أو متتبعات." },
        { "num": "٠٢", "name": "المساحات", "line": "ضع تبويباتك في شريط جانبي مع المساحات والمجلدات، أو فوق شريط العنوان. مفتاح واحد ينقلها." },
        { "num": "٠٣", "name": "تور", "line": "وجّه نافذة واحدة عبر تور، بينما تحتفظ بقية النوافذ بجلستها ومواقعها." }
      ]
    },
    "bento": {
      "split": {
        "title": "اقرأ صفحتين جنبًا إلى جنب.",
        "body": "ضع تبويبين داخل نافذة واحدة، لكل منهما نصف الشاشة، من قائمة التبويب أو من إجراءات شريط العنوان.",
        "caption": "العرض المنقسم، البناء 153.9.0.1b2."
      },
      "actions": {
        "title": "نفّذ الإجراءات بضغطة F2.",
        "body": "اضغط F2 للبحث في التبويبات أو تبديل التخطيط أو فتح نافذة تور أو حفظ الصفحة، ومع كل إجراء اختصاره.",
        "caption": "قائمة الإجراءات، البناء 153.9.0.1b2."
      },
      "vpn": {
        "title": "شبكة \u2068VPN\u2069 أو خادم وسيط تملكه.",
        "body": "أضف ملف \u2068WireGuard\u2069 أو خادمًا وسيطًا لكل التبويبات أو النوافذ الخاصة أو حاوية واحدة. وإن انقطع الاتصال تنتظر الصفحات ولا تفتح دونه.",
        "caption": "الإعدادات، \u2068VPN\u2069، البناء 153.9.0.1b2."
      },
      "savers": {
        "title": "ذاكرة أقل، وطاقة أطول، وبيانات أوفر.",
        "body": "تُفرَّغ التبويبات غير المستخدمة بعد ساعتين، وتُبطَّأ التبويبات الخلفية عند ٢٠٪ من البطارية، ومع تفعيل «استخدم بيانات أقل» ينتظر الفيديو حتى تشغّله.",
        "caption": "الإعدادات، الأداء، البناء 153.9.0.1b2."
      }
    },
    "savers": {
      "title": "ذاكرة أقل، وطاقة أطول، وبيانات أوفر.",
      "body": "تُفرَّغ التبويبات غير المستخدمة بعد ساعتين، وتُبطَّأ التبويبات الخلفية عند ٢٠٪ من البطارية، ومع تفعيل «استخدم بيانات أقل» ينتظر الفيديو حتى تشغّله.",
      "caption": "الإعدادات، الأداء، البناء 153.9.0.1b2."
    },
    "shield": {
      "title": "هذه الصفحة طلبت إعلانا ومتتبِّعا. لم يخرجا.",
      "body": [
        "الدرع يعدّ ما أوقفه سديم موقعا بموقع، ويسمّي من طلبه: هنا شبكة إعلانات وشبكة تحليلات، ولم يصل منهما شيء.",
        "وفي موقع تثق به يُوقف الحظر بمفتاح واحد، ويعود ما أوقفه."
      ],
      "alt": "لوحة الدرع في سديم: المحظور في هذه الصفحة اثنان، إعلان ومتتبِّع، والمضيفان مسمّيان",
      "caption": "الدرع على news.example، من نافذة سديم، البناء 153.9.0.1b3."
    },
    "arabic": null,
    "close": {
      "title": "الإصدار ١٫٠ يُفتح قريبًا.",
      "body": "اترك بريدك لتصلك رسالة يوم يتوفر سديم ١٫٠ لويندوز ولينكس.",
      "button": "انضم إلى قائمة الانتظار",
      "promise": "رسالتان: واحدة للتأكيد، وواحدة عند فتح ١٫٠. يمكنك المغادرة في أي وقت."
    }
  }
};
