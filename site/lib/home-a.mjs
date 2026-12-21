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
export const HOME_A = {
  "en": {
    "sentence": "Sadim stops the request before it leaves.",
    "accent": "before it leaves",
    "lead": "The block happens where the traffic is routed, not inside the page: the request never arrives, so the ad never comes back.",
    "cta": "Join the waitlist",
    "plateAlt": "A recording of Sadim on a news page: the shield beside the address bar counts what it stopped",
    "plateCaption": "Sadim on news.example, recorded from the running build.",
    "firstAlt": "The Sadim window on news.example: the tab strip, the shield beside the address bar counting what it stopped, and the news page in the window.",
    "firstCaption": "The Sadim window, build 153.9.0.1b3, on news.example.",
    "moves": {
      "title": "Three things an ordinary window does not do.",
      "items": [
        { "num": "01", "name": "Blocking", "line": "The request is refused at the route, so nothing is hidden after it arrives." },
        { "num": "02", "name": "Spaces", "line": "A side strip with spaces and folders, or the strip above the address: one switch moves it, and it stays." },
        { "num": "03", "name": "Tor", "line": "One window leaves through Tor. Your other windows keep their session and their sites." }
      ]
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
    "sentence": "سديم يوقف الطلب قبل أن يخرج\u200a.",
    "accent": "قبل أن يخرج",
    "lead": "الحجب يقع حيث يمرّ الاتصال، لا داخل الصفحة: الطلب لا يصل، والإعلان لا يعود.",
    "cta": "انضم إلى قائمة الانتظار",
    "plateAlt": "تسجيل من سديم على صفحة أخبار عربية: الدرع بجانب شريط العنوان يعدّ ما أوقفه",
    "plateCaption": "سديم على news.example، مسجَّل من البناء الذي يعمل.",
    "firstAlt": "نافذة سديم على news.example: شريط التبويبات، والدرع بجانب شريط العنوان يعدّ ما أوقفه، والصفحة بالعربية.",
    "firstCaption": "نافذة سديم، البناء 153.9.0.1b3، على news.example.",
    "moves": {
      "title": "ثلاثة أشياء لا تفعلها نافذة عادية.",
      "items": [
        { "num": "٠١", "name": "الحجب", "line": "الطلب يُرفض عند مسار الاتصال، فلا شيء يُخفى بعد أن يصل." },
        { "num": "٠٢", "name": "المساحات", "line": "شريط جانبي فيه المساحات والمجلدات، أو الشريط فوق العنوان: مفتاح واحد ينقلها وتبقى." },
        { "num": "٠٣", "name": "تور", "line": "نافذة واحدة تخرج عبر تور، وبقية نوافذك تحتفظ بجلستها ومواقعها." }
      ]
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
