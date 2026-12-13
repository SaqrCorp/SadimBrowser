# Sadim privacy policy

[العربية](#سياسة-الخصوصية-في-سديم)

Status: draft, 2026-12-12, pending legal review. It describes the code in this repository; every connection below has
a row in [NETWORK.md](NETWORK.md) with the preference or patch that controls it. A change that adds a connection
updates both files in the same pull request.

## What stays on your device

History, bookmarks, passwords, open tabs, downloads and settings. Sadim has no account and no sync. Telemetry,
studies and Mozilla's sponsored content are off and locked.

## What Sadim sends, and to whom

| Where | When | What it receives | How to turn it off |
| --- | --- | --- | --- |
| Nour (`search.nourengine.workers.dev`), Saqr Tech's search engine | When you search from the address bar, and as you type for suggestions | The words you typed and your connection's address | Settings, Search: pick another engine or turn suggestions off |
| Nour | While a new tab is open, at most every 30 minutes, for the weather | Your connection's address; a city's position if you picked one | New tab, Customise: weather off |
| Wikimedia Commons | Once a day, for the new tab's picture | The date | New tab, Customise: picture off |
| SShield's list server (`sadim-shield.sqr.workers.dev`) | Every 30 minutes and every 6 hours | Nothing about you: it downloads signed block lists | Not needed |
| GitHub (`github.com`), where Sadim's releases live | Every 6 hours, to check for updates | The version, channel and platform in the address | Settings, General, Updates chooses whether updates install on their own; the check stays on |
| Wasl (`wasl.sqr.workers.dev`), Saqr Tech's assistant | Only when you attach a page or selection and send it | Your question and the text you attached | Do not open the Wasl panel; the Wasl service has its own terms |
| Saqr Tech's crash intake (`sadimbrowser.sqr.workers.dev`) | Only after a crash, and only if you tick "send" | The version, platform and the crashing code's location; no page address, no memory contents | Leave the box unticked (the default) |
| Mozilla's services | At start and on Mozilla's schedule | Security and blocking lists, certificate revocations, translation models, site notifications you allowed, the video codec and DRM module (from Google for Widevine) | Mostly needed for security; listed in [NETWORK.md](NETWORK.md) |

Websites you visit receive what any browser sends them. Add-ons you install have their own policies.

Contact: [SECURITY.md](../.github/SECURITY.md) for security reports, the
[issue tracker](https://github.com/SaqrCorp/SadimBrowser/issues) for anything else.

## Uninstalling

Windows: Settings, Apps, Sadim, Uninstall. The uninstaller keeps your profile unless you tick to remove it. Linux:
delete the folder. Details: [INSTALL.md](INSTALL.md).

---

## سياسة الخصوصية في سديم

الحالة: مسودة بتاريخ 2026-12-12 بانتظار المراجعة القانونية. تصف الشيفرة الموجودة في هذا المستودع، ولكل اتصال أدناه سطر
في [NETWORK.md](NETWORK.md) يذكر الإعداد أو التعديل الذي يتحكّم فيه.

### ما يبقى على جهازك

السجلّ والإشارات المرجعية وكلمات المرور والتبويبات المفتوحة والتنزيلات والإعدادات. لا حساب في سديم ولا مزامنة. جمع بيانات
الاستخدام والدراسات ومحتوى موزيلا المموّل مطفأة ومقفلة.

### ما يرسله سديم، وإلى من

| الجهة | متى | ما يصلها | كيف توقفه |
| --- | --- | --- | --- |
| نور، محرّك بحث صقر تك | حين تبحث من شريط العنوان، وأثناء الكتابة للاقتراحات | ما كتبته وعنوان اتصالك | الإعدادات، البحث: اختر محرّكًا آخر أو أوقف الاقتراحات |
| نور | ما دام تبويب جديد مفتوحًا، مرة كل 30 دقيقة على الأكثر، لحالة الطقس | عنوان اتصالك، وموقع المدينة إن اخترت واحدة | التبويب الجديد، التخصيص: أوقف الطقس |
| ويكيميديا كومنز | مرة في اليوم، لصورة التبويب الجديد | التاريخ | التبويب الجديد، التخصيص: أوقف الصورة |
| خادم قوائم SShield | كل 30 دقيقة وكل 6 ساعات | لا شيء عنك: ينزّل قوائم حجب موقّعة | لا حاجة |
| GitHub، حيث تُنشر إصدارات سديم | كل 6 ساعات للتحقق من التحديثات | الإصدار والقناة والنظام في العنوان | الإعدادات، عام، التحديثات: تختار إن كانت التحديثات تُثبَّت وحدها؛ ويبقى التحقق |
| وصل، مساعد صقر تك | فقط حين ترفق صفحة أو تحديدًا وترسله | سؤالك والنص الذي أرفقته | لا تفتح لوحة وصل؛ ولخدمة وصل شروطها |
| خادم تقارير الأعطال في صقر تك | فقط بعد عطل، وفقط إن أشّرت على "إرسال" | الإصدار والنظام وموضع الشيفرة التي تعطّلت؛ لا عنوان صفحة ولا محتوى ذاكرة | اترك المربع فارغًا (الافتراضي) |
| خدمات موزيلا | عند البدء وحسب جدول موزيلا | قوائم الأمان والحجب، وإبطال الشهادات، ونماذج الترجمة، وإشعارات المواقع التي سمحت بها، ومكوّنات تشغيل الفيديو (ومن Google لـ Widevine) | أغلبها لازم للأمان؛ مفصّلة في [NETWORK.md](NETWORK.md) |

المواقع التي تزورها تصلها ما يرسله أي متصفح. والإضافات التي تثبّتها لها سياساتها.

للتواصل:
[SECURITY.md](../.github/SECURITY.md) للبلاغات الأمنية، و[صفحة البلاغات](https://github.com/SaqrCorp/SadimBrowser/issues) لغير ذلك.

### الإزالة

ويندوز: الإعدادات، التطبيقات، سديم، إلغاء التثبيت. يبقي المُزيل ملفّك الشخصي إلا إن اخترت حذفه. لينكس: احذف المجلد.
التفاصيل في [INSTALL.md](INSTALL.md).
