# خريطة سديم في صفحة واحدة

سديم ليس نسخة من فايرفوكس: البناء ينزّل فايرفوكس ESR (النسخة في `upstream.txt`)، يطبّق تعديلاتنا، ينسخ ملفاتنا فوقه،
ثم يبني.

## الطبقات الثلاث

| الطبقة | ما هي | القاعدة |
| --- | --- | --- |
| `patches/` | 100 تعديل على ملفات فايرفوكس، تُطبّق بالاسم | لا ينشئ ملفاً ولا يحذف ملفاً، ولا يُضاف إلا لضرورة |
| ملفاتنا | 17 مجلداً: `components/` `features/` `tabs/` `vpn/` `privacy/` `arcimport/` `homepage/` `sponsored/` `extensions/` `theme/` `brand/` `branding/` `settings/` `l10n/` `international/` `search/` `packaging/` | تُنسخ إلى الشجرة عبر `scripts/apply.sh` |
| فايرفوكس | يُنزَّل وقت البناء | لا يُحفظ هنا أبداً |

## أين تجد كل شيء

| في المستودع | يصل إلى الشجرة |
| --- | --- |
| `components/tor/` | `browser/components/sadimtor/` |
| `components/sadimshield/` وأخواتها | `browser/components/<الاسم>/` |
| `features/` | `browser/components/sadimfeatures/` |
| `tabs/` | `browser/components/sadimtabs/` |
| `vpn/` | `browser/components/sadimvpn/` |
| `arcimport/` | `browser/components/migration/sadim/` |
| `privacy/` | `browser/base/content/sadim/privacy/` |
| `homepage/` | `browser/extensions/newtab/sadim/` |
| `sponsored/` | `browser/extensions/newtab/lib/` |
| `extensions/wasl/` | `browser/extensions/wasl/` |
| `theme/` و`international/` | نفس المسار حرفياً |
| `branding/sadim/` | `browser/branding/sadim/` |
| `settings/prefs.js` | `browser/branding/sadim/pref/firefox-branding.js` |
| `l10n/` | `browser/locales/` (استبدال بالنص، لا بالمسار) |

## أين أضع تغييري؟ خمس محاولات بالترتيب

1. **إعداد** في `settings/prefs.js`: فايرفوكس يفعلها أصلاً ويحتاج مفتاحاً.
2. **قفل** في `settings/locked-prefs.js`: يجب ألا يغيّره المستخدم.
3. **إضافة مدمجة** في `extensions/`: ما تستطيعه WebExtension.
4. **مكوّن لنا** في `components/` أو `features/` أو `tabs/`: سلوك جديد، مع سطر تسجيل واحد في تعديل.
5. **تعديل (patch)**: آخر حل، لأن ثمنه يُدفع عند كل ترقية لفايرفوكس.

## كيف تضيف ميزة

- **الكود:** مجلد في `components/<الاسم>/` فيه `moz.build` و`jar.mn` و`locales/{en-US,ar}/`.
- **التسجيل:** تعديل واحد يضيف المجلد إلى `browser/components/moz.build`.
- **النصوص:** الإنجليزية والعربية معاً دائماً، والعربية مكتوبة لا مترجمة.
- **السجلّ والاختبار:** سطر في `patches/README.md` وسطر في `docs/MAP.md`، واختبار لما قد ينكسر بصمت.

## أربعة ملفات يتوقف عندها كل ترقية

`browser/components/moz.build`، و`toolkit/themes/shared/desktop-jar.inc.mn`، و`browser/components/preferences/preferences.js`،
و`browser/themes/shared/jar.inc.mn`. في كل منها سطر واحد عادةً هو التعديل كله، وخطأ فيه لا يعطي رسالة خطأ بل صفحة لا
تظهر أو ملف لا يُحمَّل. التفصيل: `docs/MAP.md` القسم 3.

الفهرس الكامل: `docs/README.md`.
