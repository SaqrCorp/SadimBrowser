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
    "firstAlt": "The Sadim window on news.example: the tab strip, the shield beside the address bar counting what it stopped, and the news page in the window.",
    "firstCaption": "The Sadim window, build {build}, on news.example.",
    "moves": {
      "title": "Three things an ordinary window does not do.",
      "items": [
        { "num": "01", "name": "Blocking", "line": "The request is refused at the route, so nothing is hidden after it arrives." },
        { "num": "02", "name": "Spaces", "line": "A side strip with spaces and folders, or the strip above the address: one switch moves it, and it stays." },
        { "num": "03", "name": "Tor", "line": "One window leaves through Tor. Your other windows keep their session and their sites." }
      ]
    },
    "savers": {
      "title": "Use less data, and the page says so in bytes.",
      "body": "With Use less data on, a video waits until you play it, the page's prefetch never runs, and nothing connects ahead of your click.",
      "measure": "On a test page with a video, the download went from 8.3 MB to 0.11 MB.",
      "method": "Measured on build 153.9.0.1b3 on 21 December 2026: a page served from one machine with a 7 MB video, an animated picture, a prefetched file and a preconnect, with the bytes counted by the server, four runs each way.",
      "caption": "Settings, Performance, on build 153.9.0.1b2."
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
      "title": "The first group opens with 1.0.",
      "body": "Sadim is not on a download page yet. The waitlist is the only door.",
      "button": "Join the waitlist",
      "promise": "Two emails: one to confirm, one when 1.0 opens."
    }
  },
  "ar": {
    "sentence": "متصفح يعمل العمل الثقيل.",
    "accent": "العمل الثقيل",
    "cta": "انضم إلى قائمة الانتظار",
    "plateAlt": "تسجيل من سديم على صفحة أخبار عربية: الدرع بجانب شريط العنوان يعدّ ما أوقفه",
    "plateCaption": "سديم على news.example، مسجَّل من البناء {build}.",
    "firstAlt": "نافذة سديم على news.example: شريط التبويبات، والدرع بجانب شريط العنوان يعدّ ما أوقفه، والصفحة بالعربية.",
    "firstCaption": "نافذة سديم، البناء {build}، على news.example.",
    "moves": {
      "title": "ثلاثة أشياء لا تفعلها نافذة عادية.",
      "items": [
        { "num": "٠١", "name": "الحجب", "line": "الطلب يُرفض عند مسار الاتصال، فلا شيء يُخفى بعد أن يصل." },
        { "num": "٠٢", "name": "المساحات", "line": "شريط جانبي فيه المساحات والمجلدات، أو الشريط فوق العنوان: مفتاح واحد ينقلها وتبقى." },
        { "num": "٠٣", "name": "تور", "line": "نافذة واحدة تخرج عبر تور، وبقية نوافذك تحتفظ بجلستها ومواقعها." }
      ]
    },
    "savers": {
      "title": "«استخدم بيانات أقل» يُقرأ في البايتات.",
      "body": "حين يكون مفعّلا ينتظر الفيديو حتى تشغّله، ولا يجري التحميل المسبق للصفحة، ولا يُفتح اتصال قبل ضغطتك.",
      "measure": "في صفحة اختبار فيها فيديو، نزلت الصفحة ٠٫١١ ميغابايت بدل ٨٫٣.",
      "method": "قيس على البناء \u2066153.9.0.1b3\u2069 في ٢١ ديسمبر ٢٠٢٦: صفحة تُقدَّم من جهاز واحد فيها فيديو ٧ ميغابايت وصورة متحركة وملف تحميل مسبق واتصال مسبق، والبايتات يعدّها الخادم، أربع مرات في كل حال.",
      "caption": "الإعدادات، الأداء، على البناء 153.9.0.1b2."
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
    "arabic": {
      "title": "العربية أولا.",
      "body": "ليست ترجمة تُلبس واجهة إنجليزية: ٤٩ ملفا عربيا مقابل ٤٦ إنجليزيا، وعشر رقع تخص العربية وحدها، وقاعدة واحدة تسري حيث يكون للاتجاه أثر.",
      "source": "٤٩ ملفا عربيا مقابل ٤٦ إنجليزيا، عُدّت في شجرة مصدر Firefox في ٢٠ ديسمبر ٢٠٢٦ (docs/research/2026-12-20-source-audit.md، القسم ٨)."
    },
    "close": {
      "title": "الدفعة الأولى تُفتح مع ١٫٠.",
      "body": "سديم ليس على صفحة تنزيل بعد. قائمة الانتظار هي الباب الوحيد، وهي الباب نفسه في اللغتين.",
      "button": "انضم إلى قائمة الانتظار",
      "promise": "رسالتان: واحدة للتأكيد، وواحدة عند فتح ١٫٠."
    }
  }
};
