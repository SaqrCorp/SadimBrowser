# خريطة سديم في صفحة واحدة

سديم ليس نسخة من فايرفوكس: البناء ينزّل فايرفوكس ESR (النسخة في `upstream.txt`)، يطبّق تعديلاتنا، ينسخ ملفاتنا، ثم يبني.

## الطبقات الثلاث

| الطبقة | ما هي | القاعدة |
| --- | --- | --- |
| `patches/` | 104 تعديل على ملفات فايرفوكس، تُطبّق بالاسم | لا ينشئ ملفاً ولا يحذف ملفاً، ولا يُضاف إلا لضرورة |
| ملفاتنا | 19 مجلداً: الكود في `components/` و`features/` و`tabs/` و`vpn/` و`extensions/`، والبقية في الجدول التالي | تُنسخ إلى الشجرة عبر `scripts/apply.sh` |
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
| `homepage/` و`sponsored/` | `browser/extensions/newtab/` (`sadim/` و`lib/`) |
| `extensions/wasl/` | `browser/extensions/wasl/` |
| `theme/` و`international/` | نفس المسار حرفياً |
| `branding/sadim/` و`settings/prefs.js` | `browser/branding/sadim/` (و`prefs.js` إلى `pref/firefox-branding.js`) |
| `l10n/` | `browser/locales/` (استبدال بالنص، لا بالمسار) |

## أين أضع تغييري؟ خمس محاولات بالترتيب

1. **إعداد** في `settings/prefs.js`: فايرفوكس يفعلها أصلاً ويحتاج مفتاحاً.
2. **قفل** في `settings/locked-prefs.js`: يجب ألا يغيّره المستخدم.
3. **إضافة مدمجة** في `extensions/`: ما تستطيعه WebExtension.
4. **مكوّن لنا** في `components/` أو `features/` أو `tabs/`: سلوك جديد، مع سطر تسجيل واحد في تعديل.
5. **تعديل (patch)**: آخر حل، لأن ثمنه يُدفع عند كل ترقية لفايرفوكس.

## الحاجز (SShield): ثلاث لغات، لا تخلط بينها

- **المُطابِق Rust وليس لنا:** `components/sadimshield/rust/core` هو adblock-rust 0.12.1 من نسخة فايرفوكس؛ لا نكتب مُطابِقاً.
- **الاعتراض C++:** `components/sadimshield/SadimShield.cpp` من مصنّف الروابط في Necko، ويوصله `patches/0160`.
- **JavaScript للقواعد والتجميل وقائمة الخطر والعدّ:** `SadimShield*.sys.mjs`؛ والقراءة في الطبقة الخطأ تكلّف يوماً.

## قبل أن تفترض أن شيئاً غير موجود

اقرأ أول تعليق في الملف: حركة الشريط الجانبي في `tabs/SadimPanels.sys.mjs`، والمساحات في `tabs/SadimSpaces.sys.mjs`،
ووضع التركيز في `tabs/SadimFocus.sys.mjs`، والإجراءات السريعة في `features/SadimQuickActions.sys.mjs`.

## كيف تضيف ميزة

- **الكود:** مجلد في `components/<الاسم>/` فيه `moz.build` و`jar.mn` و`locales/{en-US,ar}/`.
- **التسجيل:** تعديل واحد يضيف المجلد إلى `browser/components/moz.build`.
- **السجلّ والاختبار:** سطر في `patches/README.md` وسطر في `docs/MAP.md`، واختبار لما قد ينكسر بصمت.
- **أربعة ملفات تسجيل** يتوقف عندها كل ترقية (`moz.build`، `desktop-jar.inc.mn`، `preferences.js`، `jar.inc.mn`):
  سطر واحد عادةً، والتفصيل في `docs/MAP.md` القسم 3.
