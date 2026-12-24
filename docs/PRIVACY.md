# Sadim privacy policy

[العربية](#سياسة-الخصوصية-في-سديم)

Status: draft, 2026-12-14, pending legal review. It describes the code in this repository; every connection below has
a row in [NETWORK.md](NETWORK.md) with the preference or patch that controls it. The website publishes it at
`https://sadim.saqrcorp.tech/en/privacy/` and `/ar/privacy/` (`site/lib/copy.mjs`, `privacyConnections`),
and the Windows installer's first screen links that page. A change that adds a connection updates this file,
NETWORK.md and the website's page in the same pull request.

## What stays on your device

History, bookmarks, passwords, open tabs, downloads and settings. Sadim has no account and no sync: the browser is
built with Firefox's account and sync switched off (`identity.fxaccounts.enabled` is false), so none of this is tied
to an account or sent anywhere, and the sync server in `sync/` is not connected to a build. When you choose to, it
signs in once with your Saqr ID, for the Wasl panel and Saqr Tech's sites. Settings, General shows the name and email
it is signed in as; the session stays in the Wasl add-on, on your device. Telemetry, studies and Mozilla's sponsored
content are off and locked.

Pages you save with Read later are kept as their article's text in your profile (the `sadim-read-later` folder),
listed in the Read later bookmarks folder. Saving sends nothing; the page is already open. Removing the bookmark
removes the text. Nothing is saved from a private window.

## What Sadim sends, and to whom

| Where | When | What it receives | How to turn it off |
| --- | --- | --- | --- |
| Nour (`search.nourengine.workers.dev`), Saqr Tech's search engine | When you search from the address bar, and as you type for suggestions | The words you typed and your connection's address | Settings, Search: pick another engine or turn suggestions off |
| Nour | While a new tab is open, at most every 30 minutes, for the weather | Your connection's address; a city's position if you picked one | In Customize new tab, turn Weather off |
| Nour | Only if you turn News on (off by default), at most every 30 minutes, for the news | The interface language, a fixed search word, and your connection's address | In Customize new tab, turn News off |
| Wikimedia Commons | Once a day, for the new tab's picture (on by default) | The date and a picture width that suits your screen | In Customize new tab, pick the Plain or Sadim background |
| SShield's list server (`sadim-shield.sqr.workers.dev`) | Every 30 minutes and every 6 hours | Nothing about you: it downloads signed block lists | Not needed |
| GitHub (`github.com`), where Sadim's releases live | Every 6 hours, to check for updates | The version, channel and platform in the address | Settings, General, Updates chooses whether updates install on their own; the check stays on |
| Saqr ID (`id.saqrcorp.tech`), the account for Saqr Tech's products | When you choose Sign in with Saqr ID in the Wasl panel, Settings or the welcome screens, never from a private or Tor window; and when you open its sign-out page from Settings | Your sign-in on the Saqr ID page in a tab, then a one-time code and its check value, which Sadim trades for a session. Saqr ID keeps its own cookie in your normal profile, so Saqr Tech's sites you open in Sadim sign you in; private and Tor windows have their own cookies | Do not sign in. Once signed in: Settings, General, Sign out of Saqr ID, then sign out on the Saqr ID site too |
| Wasl (`wasl.saqrcorp.tech`), Saqr Tech's assistant | When you send Wasl a message, and when you sign out. The Saqr ID sign-in tab ends on one of Wasl's pages | Sending a message: your message and the pages or selection you attach, with your session. Signing out: your session, so Wasl can end it. Sadim forgets the session either way, even if Wasl cannot be reached to confirm | Do not open the Wasl panel; the Wasl service has its own terms |
| Saqr Tech's crash intake (`sadim.saqrcorp.tech`) | Only after a crash, and only if you tick "send" | The version, platform and the crashing code's location; no page address, no memory contents | Leave the box unticked (the default) |
| Mozilla's services | At start and on Mozilla's schedule | Security and blocking lists, certificate revocations, translation models, site notifications you allowed, the video codec and DRM module (from Google for Widevine) | Mostly needed for security; listed in [NETWORK.md](NETWORK.md) |

Websites you visit receive what any browser sends them. Add-ons you install have their own policies.

Contact: [SECURITY.md](../.github/SECURITY.md) for security reports, the
[issue tracker](https://github.com/SaqrCorp/SadimBrowser/issues) for anything else.

## The paid features waitlist on Sadim's website

Saqr Tech plans paid features for Sadim (sync between devices, a VPN run by Saqr Tech). None is on sale and no price
is set. If you join the waitlist at `https://sadim.saqrcorp.tech/en/waitlist/`, Saqr Tech keeps, in its
Cloudflare D1 database:

- your email address, trimmed and in lower case;
- each feature you picked;
- the language of the page (Arabic or English);
- whether you confirmed, and a random code for the links in your emails;
- when you joined, when the confirm email was sent, when the email that a feature is open was sent, and, if you
  enter your address again to ask for another confirm email, when you asked.

Nothing else is stored: no IP address, no browser details, no cookie. The Worker counts tries from one connection in
memory for an hour (about 5) to stop automated sign-ups, and that count is never written anywhere. The database also
counts the sign-ups it kept each day, a number that says nothing about who, so a flood of made-up addresses stops at
1,000 a day.

We send you one email to confirm, then one when it opens. Every email has a link to leave. Nothing is sent to an address
that has not confirmed, except the confirm email and, if you enter your address again more than ten minutes after it
went out, one more. The emails come from saqrcorp@gmail.com: Wasl, Saqr Tech's assistant
service, reads the list from the website's Worker over a signed connection and sends them through Gmail, and Saqr Tech's
staff see the list on Wasl's admin page.

The leave link opens a page with one button; pressing it, or your mail program's own leave button, deletes your
address from every feature's list at once. An address not confirmed within 7 days of the confirm email is deleted, and each row is deleted 12 months after the email that its feature is open. Code: `worker/src/waitlist.js`,
`worker/schema.sql`, `waitlist/features.json`.

## Uninstalling

Windows: Settings, Apps, Sadim, Uninstall. The uninstaller keeps your profile unless you tick to remove it. Linux:
delete the folder. Details: [INSTALL.md](INSTALL.md).

---

## سياسة الخصوصية في سديم

الحالة: مسودة بتاريخ ١٤ ديسمبر ٢٠٢٦ بانتظار المراجعة القانونية. تصف الشيفرة الموجودة في هذا المستودع، ولكل اتصال أدناه سطر
في [NETWORK.md](NETWORK.md) يذكر الإعداد أو التعديل الذي يتحكّم فيه. ينشرها الموقع في
`https://sadim.saqrcorp.tech/ar/privacy/` و`/en/privacy/`، ويضع مثبّت ويندوز رابطًا إليها في شاشته الأولى.

### ما يبقى على جهازك

السجلّ والإشارات المرجعية وكلمات المرور والتبويبات المفتوحة والتنزيلات والإعدادات. لا حساب لسديم ولا مزامنة: يُبنى
المتصفح وحساب فايرفوكس والمزامنة مطفأين (`identity.fxaccounts.enabled` قيمته false)، فلا شيء من هذا مرتبط بحساب ولا
يُرسل إلى أي مكان، وخادم المزامنة في `sync/` غير موصول بأي بناء. وحين تختار ذلك يسجّل الدخول مرة واحدة بحساب Saqr ID
للوحة وصل ومواقع صقر تك. وتعرض الإعدادات في «عام» الاسم والبريد اللذين سجّل الدخول بهما، وتبقى الجلسة في إضافة وصل على
جهازك. جمع بيانات الاستخدام والدراسات ومحتوى موزيلا المموّل مطفأة ومقفلة.

والصفحات التي تحفظها «للقراءة لاحقًا» يُحفظ نص مقالها في ملف تعريفك (مجلد `sadim-read-later`)، وتُدرج في مجلد الإشارات
المرجعية «للقراءة لاحقًا». لا يرسل الحفظ شيئًا، فالصفحة مفتوحة أصلًا. وإزالة الإشارة المرجعية تزيل النص. ولا يُحفظ شيء من
نافذة خاصة.

### ما يرسله سديم، وإلى من

| الجهة | متى | ما يصلها | كيف توقفه |
| --- | --- | --- | --- |
| نور، محرّك بحث صقر تك | حين تبحث من شريط العنوان، وأثناء الكتابة للاقتراحات | ما كتبته وعنوان اتصالك | الإعدادات، البحث: اختر محرّكًا آخر أو أوقف الاقتراحات |
| نور | ما دام تبويب جديد مفتوحًا، مرة كل ٣٠ دقيقة على الأكثر، لحالة الطقس | عنوان اتصالك، وموقع المدينة إن اخترت واحدة | في لوحة «خصّص التبويب الجديد»، أوقف «الطقس» |
| نور | فقط إن شغّلت الأخبار (متوقفة افتراضيًا)، مرة كل ٣٠ دقيقة على الأكثر، للأخبار | لغة الواجهة وكلمة بحث ثابتة وعنوان اتصالك | في لوحة «خصّص التبويب الجديد»، أوقف «الأخبار» |
| ويكيميديا كومنز | مرة في اليوم، لصورة التبويب الجديد | التاريخ وعرض صورة يناسب شاشتك | في لوحة «خصّص التبويب الجديد»، اختر خلفية «سادة» أو «سديم» |
| خادم قوائم SShield | كل ٣٠ دقيقة وكل ٦ ساعات | لا شيء عنك: ينزّل قوائم حظر موقّعة | لا حاجة |
| GitHub، حيث تُنشر إصدارات سديم | كل ٦ ساعات للتحقق من التحديثات | الإصدار والقناة والنظام في العنوان | الإعدادات، عام، التحديثات: تختار إن كانت التحديثات تُثبَّت وحدها؛ ويبقى التحقق |
| Saqr ID، حساب منتجات صقر تك | حين تختار «الدخول باستخدام Saqr ID» في لوحة وصل أو الإعدادات أو شاشات الترحيب، ولا يحدث ذلك من نافذة خاصة أو نافذة تور؛ وحين تفتح صفحة الخروج منه من الإعدادات | دخولك في صفحة Saqr ID داخل تبويب، ثم رمز لمرة واحدة وقيمة التحقق منه، يبادلهما سديم بجلسة. ويحفظ Saqr ID ملف تعريف ارتباط خاصًا به في ملفك العادي، فتُدخلك مواقع صقر تك التي تفتحها في سديم؛ وللنوافذ الخاصة ونوافذ تور ملفاتها المنفصلة | لا تسجّل الدخول. وإن سجّلته: الإعدادات، عام، «تسجيل الخروج من Saqr ID»، ثم سجّل الخروج من موقع Saqr ID أيضًا |
| وصل، مساعد صقر تك | عند إرسال رسالة إلى وصل، وعند تسجيل الخروج. وينتهي تبويب الدخول إلى Saqr ID بصفحة من صفحات وصل | عند إرسال رسالة: رسالتك والصفحات أو النص الذي ترفقه، مع جلستك. عند الخروج: جلستك، لينهيها وصل. وينسى سديم الجلسة في كل الأحوال، حتى لو تعذّر الوصول إلى وصل لتأكيد إنهائها | لا تفتح لوحة وصل؛ ولخدمة وصل شروطها |
| خادم تقارير الأعطال في صقر تك | فقط بعد عطل، وفقط إن حددت مربع الإرسال | الإصدار والنظام وموضع الشيفرة التي تعطّلت؛ لا عنوان صفحة ولا محتوى ذاكرة | اترك المربع فارغًا (الافتراضي) |
| خدمات موزيلا | عند البدء وحسب جدول موزيلا | قوائم الأمان والحظر، وإبطال الشهادات، ونماذج الترجمة، وإشعارات المواقع التي سمحت بها، ومكوّنات تشغيل الفيديو (ومن Google لـ Widevine) | أغلبها لازم للأمان؛ مفصّلة في [NETWORK.md](NETWORK.md) |

المواقع التي تزورها تصلها ما يرسله أي متصفح. والإضافات التي تثبّتها لها سياساتها.

للتواصل:
[SECURITY.md](../.github/SECURITY.md) للبلاغات الأمنية، و[صفحة البلاغات](https://github.com/SaqrCorp/SadimBrowser/issues) لغير ذلك.

### قائمة انتظار الميزات المدفوعة على موقع سديم

تخطط صقر تك لميزات مدفوعة في سديم (المزامنة بين الأجهزة، وشبكة VPN تديرها صقر تك). لا تباع أي منها بعد، ولم يحدد لها
سعر. إذا انضممت إلى قائمة الانتظار في `https://sadim.saqrcorp.tech/ar/waitlist/`، تحفظ صقر تك في قاعدة
بياناتها على Cloudflare D1:

- بريدك الإلكتروني، دون مسافات وبأحرف صغيرة؛
- كل ميزة اخترتها؛
- لغة الصفحة (العربية أو الإنجليزية)؛
- هل أكدت عنوانك، ورمز عشوائي للروابط في رسائلك؛
- تاريخ انضمامك، وتاريخ إرسال رسالة التأكيد، وتاريخ إرسال رسالة توفر الميزة، وتاريخ طلبك رسالة تأكيد أخرى إن
  أدخلت عنوانك مرة ثانية.

لا يحفظ شيء غير ذلك: لا عنوان IP، ولا بيانات المتصفح، ولا ملفات تعريف الارتباط. يعد الخادم المحاولات من الاتصال
الواحد في الذاكرة لمدة ساعة (نحو ٥) لمنع التسجيل الآلي، ولا يكتب هذا العدد في أي مكان. وتعد قاعدة البيانات أيضا
التسجيلات التي حفظتها كل يوم، رقما لا يدل على أحد، فيتوقف سيل العناوين المختلقة عند ١٬٠٠٠ تسجيل في اليوم.

نرسل إليك رسالة واحدة للتأكيد، ثم رسالة واحدة عند توفر الميزة. في كل رسالة رابط لمغادرة القائمة. لا يرسل إلى عنوان لم
يؤكد شيء غير رسالة التأكيد، ورسالة أخرى إن أدخلت عنوانك مرة ثانية بعد مرور عشر دقائق على الأولى. تأتي الرسائل من saqrcorp@gmail.com: تقرأ خدمة وصل، مساعد صقر تك، القائمة من خادم الموقع
عبر اتصال موقع، وترسلها عبر Gmail، ويرى فريق صقر تك القائمة في صفحة الإدارة في وصل.

يفتح رابط المغادرة صفحة فيها زر واحد؛ الضغط عليه، أو على زر المغادرة في برنامج بريدك، يحذف عنوانك من قائمة كل ميزة فورا.
يحذف العنوان الذي لا يؤكد خلال ٧ أيام من رسالة التأكيد، ويحذف كل صف بعد ١٢ شهرا من
رسالة توفر ميزته. الشيفرة: `worker/src/waitlist.js` و`worker/schema.sql` و`waitlist/features.json`.

### الإزالة

ويندوز: الإعدادات، التطبيقات، سديم، إلغاء التثبيت. يبقي المُزيل ملفّك الشخصي إلا إن اخترت حذفه. لينكس: احذف المجلد.
التفاصيل في [INSTALL.md](INSTALL.md).
