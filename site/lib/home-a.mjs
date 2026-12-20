// The home page's words (owner, 2026-12-20): one sentence, then the browser.
// Written in each language rather than translated: the Arabic sentence is its
// own sentence, not a rendering of the English one.
//
// The first three claims carry the drawings he asked to keep (owner,
// 2026-12-20): the scene is the figure, and its timeline is the motion.
export const HOME_A = {
  "en": {
    "sentence": "Nothing between you and the page.",
    "cta": "Join the waitlist",
    "plateAlt": "The Sadim window: the new tab, the shield in the address bar, the tab strip above it",
    "plateCaption": "The shipping interface, from a test build of 153.9.0.1, 17 December 2026. The commit is not yet stamped.",
    "chapters": [
      {
        "label": "01 / Before the page",
        "title": "Blocking happens before the page, not over it.",
        "body": [
          "Most blockers run inside the page. The request leaves, the ad comes back, and the blocker hides it after the fact. Sadim stops the request where the traffic is routed, so what is stopped never arrives at all.",
          "The shield beside the address names what a site asked for and what Sadim refused, site by site, and turns off on a site you trust."
        ],
        "fig": {
          "shot": "shield",
          "alt": "The shield panel: what a site tried to load, and what Sadim stopped",
          "w": 814,
          "h": 816,
          "caption": "The shield, per site."
        },
        "stats": null,
        "source": null,
        "scene": "sshield"
      },
      {
        "label": "02 / One switch",
        "title": "The interface is arranged by you, and it stays that way.",
        "body": [
          "A vertical strip with spaces and folders, or the strip above the address bar. One switch moves them, one switch brings them back: nothing is converted, nothing is lost.",
          "Spaces hold a set of tabs together, so work stops bleeding into the evening."
        ],
        "fig": {
          "shot": "split",
          "alt": "Two pages side by side in one window",
          "w": 900,
          "h": 760,
          "caption": "Two pages in one window, side by side."
        },
        "stats": null,
        "source": null,
        "scene": "tabs"
      },
      {
        "label": "03 / Through Tor",
        "title": "One window can be another room, without a second browser.",
        "body": [
          "Alt+Shift+N opens a private window whose every request leaves through the Tor network. Close the last one and nothing of it stays.",
          "It is the same browser, not a second product: your other windows keep their session and their sites."
        ],
        "fig": {
          "shot": "tor",
          "alt": "A Tor window beside an ordinary one",
          "w": 1424,
          "h": 712,
          "caption": "A Tor window, marked in the strip."
        },
        "stats": null,
        "source": null,
        "scene": "tor"
      },
      {
        "label": "04 / In Arabic, first",
        "title": "Arabic is the language it was built in.",
        "body": [
          "Not a translation laid over an English interface: 49 Arabic files against 46 English ones, ten patches that exist for Arabic alone, and one rule that holds wherever a direction matters.",
          "The type is a licensed Arabic face at display size, and Arabic pages set their numbers in Arabic-Indic digits."
        ],
        "fig": null,
        "stats": [
          [
            "49",
            "Arabic files against 46 English"
          ],
          [
            "10",
            "patches that exist for Arabic alone"
          ],
          [
            "1",
            "rule: logical properties everywhere"
          ]
        ],
        "source": "49 Arabic files against 46 English, counted in the Firefox source tree on 20 December 2026 (docs/research/2026-12-20-source-audit.md, area 8)."
      }
    ],
    "close": {
      "title": "The first group opens with 1.0.",
      "body": "Sadim is not on a download page yet. The waitlist is the only door, and it is the same door in both languages.",
      "button": "Join the waitlist",
      "promise": "Two emails: one to confirm, one when 1.0 opens."
    }
  },
  "ar": {
    "sentence": "لا شيء بينك وبين الصفحة.",
    "cta": "انضم إلى قائمة الانتظار",
    "plateAlt": "نافذة سديم: التبويب الجديد، والدرع في شريط العنوان، وشريط التبويبات فوقه",
    "plateCaption": "الواجهة التي ستُنشر، من بناء تجريبي 153.9.0.1، ١٧ ديسمبر ٢٠٢٦. البصمة لم تُسجَّل بعد.",
    "chapters": [
      {
        "label": "٠١ / قبل الصفحة",
        "title": "الحظر يقع قبل الصفحة، لا فوقها.",
        "body": [
          "معظم الحاجبات تعمل داخل الصفحة: يخرج الطلب، ويعود الإعلان، ثم تخفيه. أما سديم فيوقف الطلب حيث يمرّ الاتصال، فلا يصل ما أُوقف.",
          "والدرع بجانب العنوان يسمّي ما طلبه الموقع وما رفضه سديم، موقعا بموقع، ويُوقف الحظر في موقع تثق به."
        ],
        "fig": {
          "shot": "shield",
          "alt": "لوحة الدرع: ما حاول الموقع تحميله وما أوقفه سديم",
          "w": 814,
          "h": 816,
          "caption": "الدرع، لكل موقع."
        },
        "stats": null,
        "source": null,
        "scene": "sshield"
      },
      {
        "label": "٠٢ / مفتاح واحد",
        "title": "الواجهة ترتّبها أنت، وتبقى كما تركتها.",
        "body": [
          "شريط جانبي فيه المساحات والمجلدات، أو الشريط فوق شريط العنوان. مفتاح ينقلها ومفتاح يعيدها: لا شيء يُحوَّل ولا شيء يضيع.",
          "والمساحات تحفظ مجموعة تبويبات معا، فلا يتسرّب العمل إلى المساء."
        ],
        "fig": {
          "shot": "split",
          "alt": "صفحتان جنبا إلى جنب في نافذة واحدة",
          "w": 900,
          "h": 760,
          "caption": "صفحتان في نافذة واحدة، جنبا إلى جنب."
        },
        "stats": null,
        "source": null,
        "scene": "tabs"
      },
      {
        "label": "٠٣ / عبر تور",
        "title": "نافذة واحدة تكون غرفة أخرى، دون متصفح ثان.",
        "body": [
          "Alt+Shift+N يفتح نافذة خاصة يخرج كل طلب فيها عبر شبكة تور. أغلق آخر واحدة فلا يبقى منها شيء.",
          "وهو المتصفح نفسه، لا منتج ثان: بقية نوافذك تحتفظ بجلستها وبمواقعها."
        ],
        "fig": {
          "shot": "tor",
          "alt": "نافذة تور إلى جانب نافذة عادية",
          "w": 1424,
          "h": 712,
          "caption": "نافذة تور، معلَّمة في الشريط."
        },
        "stats": null,
        "source": null,
        "scene": "tor"
      },
      {
        "label": "٠٤ / العربية أولا",
        "title": "العربية هي اللغة التي بُني بها.",
        "body": [
          "ليست ترجمة تُلبس واجهة إنجليزية: ٤٩ ملفا عربيا مقابل ٤٦ إنجليزيا، وعشر رقع تخص العربية وحدها، وقاعدة واحدة تسري حيث يكون للاتجاه أثر.",
          "والخط عربي مرخّص بحجم العرض، والصفحات العربية تكتب أرقامها بالأرقام العربية."
        ],
        "fig": null,
        "stats": [
          [
            "٤٩",
            "ملفا عربيا مقابل ٤٦ إنجليزيا"
          ],
          [
            "١٠",
            "رقع تخص العربية وحدها"
          ],
          [
            "١",
            "قاعدة: الخصائص المنطقية في كل موضع"
          ]
        ],
        "source": "٤٩ ملفا عربيا مقابل ٤٦ إنجليزيا، عُدّت في شجرة مصدر Firefox في ٢٠ ديسمبر ٢٠٢٦ (docs/research/2026-12-20-source-audit.md، القسم ٨)."
      }
    ],
    "close": {
      "title": "الدفعة الأولى تُفتح مع ١٫٠.",
      "body": "سديم ليس على صفحة تنزيل بعد. قائمة الانتظار هي الباب الوحيد، وهي الباب نفسه في اللغتين.",
      "button": "انضم إلى قائمة الانتظار",
      "promise": "رسالتان: واحدة للتأكيد، وواحدة عند فتح ١٫٠."
    }
  }
};
