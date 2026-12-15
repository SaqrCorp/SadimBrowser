# Code signing policy

[العربية](#سياسة-توقيع-الشيفرة)

**DRAFT, 2026-12-13. Not published and not linked from the website.** This is the page SignPath Foundation asks every
project it signs for to publish (https://signpath.org/terms, read 2026-12-13). Sadim has not applied yet. The page
goes on the website, linked as "Code signing policy" from the home page and the download page, only after SignPath
approves Sadim, with the exact wording SignPath gives then; before that, the line below about SignPath would claim
something that does not exist. Items marked `[CONFIRM]` need the owner's decision.

## Signing

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org). `[CONFIRM]` after approval; until then Sadim's Windows files are unsigned,
as the download page says.

## Team roles

| Role | What it means (SignPath's terms) | Members |
| --- | --- | --- |
| Authors | Trusted to change the source code in this repository without another review | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT), the founder `[CONFIRM]` |
| Reviewers | Review every change proposed by someone who is not an author, such as a pull request from a fork | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT), the founder `[CONFIRM]` |
| Approvers | Decide, for each release, whether it may be signed | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT), the founder `[CONFIRM]` |

The founder holds all three roles until others join; `.github/CODEOWNERS` and `.github/GOVERNANCE.md` list the same
maintainer. Every member uses multi-factor authentication on GitHub and on SignPath `[CONFIRM]`.

## How a release is approved

1. A maintainer runs **Release** (`.github/workflows/release.yml`) by hand on `main`, with a channel (`beta` or
   `release`). It refuses to run without dangerous-site protection (`scripts/check-protection.mjs`) and builds both
   platforms from Mozilla's signed Firefox ESR source (`scripts/fetch-source.sh`) and this repository, with no build
   cache.
2. The sign job runs only in the protected `release` environment. On 2026-12-13 that environment has a required
   reviewer and a branch policy; GitHub holds the job until an approver approves it, so no release is signed without a
   person's approval. It runs only when the repository variable `SADIM_RELEASE_ENV_PROTECTED` is `true`.
3. A beta or release is staged as a draft. An approver publishes it, then merges its `release/channels.json` into
   `updates/channels.json` by pull request, which is what offers it to the updater (`docs/RELEASING-UPDATES.md`).

The step that sends the Windows files to SignPath is not built yet. It belongs in the sign job, after the approval
above, with SignPath's own manual approval of each signing request `[CONFIRM]` how the two approvals combine.

`main` has no branch protection on 2026-12-13. Before applying, require a review for pull requests from anyone who is
not an author `[CONFIRM]`.

## What is signed

| File | Signed by |
| --- | --- |
| The English and Arabic Windows installers (`sadim-<version>.<locale>.win64.installer.exe`) | Sadim's SignPath certificate, once approved `[CONFIRM]` |
| Sadim's own Windows programs and libraries inside them and in the zip without an installer (`sadim-<version>.en-US.win64.zip`), built by `release.yml` from Mozilla's source and this repository's patches (`sadim.exe`, `xul.dll` and the rest, the uninstaller `helper.exe`, `updater.exe`) | Sadim's SignPath certificate, once approved `[CONFIRM]` |
| `tor.exe`, from the Tor Project's expert bundle (`components/tor/tor-bundle.txt`, its signature checked by `scripts/fetch-tor.sh`) | Not signed with Sadim's certificate. Shipped as the Tor Project publishes it; SignPath allows unsigned upstream binaries inside a signed installer |
| `sadim-wireproxy.exe`, wireproxy's own release (`vpn/wireproxy.json`, checked by sha256) | Not signed with Sadim's certificate, for the same reason |
| Update files (`.mar`) | Sadim's own MAR keys, in the `release` environment (`docs/RELEASING-UPDATES.md`); not SignPath |
| The Linux package (`.tar.xz`) | Not code-signed; its SHA-256 is in the release's `SHA256SUMS` |

Every signed file carries the product name Sadim and the version from `version.txt` (`branding/sadim/`,
`scripts/sadim-version.py`), which SignPath's metadata restrictions must enforce `[CONFIRM]` once configured.

## Privacy

Sadim's privacy policy: https://sadimbrowser.sqr.workers.dev/en/privacy/ (Arabic:
https://sadimbrowser.sqr.workers.dev/ar/privacy/), from `docs/PRIVACY.md`. It lists every connection Sadim makes on
its own, who receives it, what it receives and the setting that turns it off; `docs/NETWORK.md` lists each one as
measured. Crash summaries are sent only when the user ticks the box. The Windows installer links the policy on its
first screen.

Services from others that users meet: Mozilla's servers (security and blocking lists, translation models, site
notifications), Google (the Widevine module), GitHub (update files and downloads), Wikimedia Commons (the new tab's
picture) and Cloudflare (Sadim's website, Nour and Wasl run on it). Each has its own privacy policy.

SignPath's terms also ask for installation options that turn off data transfers. Today they are settings after
install, not installer options `[CONFIRM]` whether that is enough or the installer needs them.

---

## سياسة توقيع الشيفرة

**مسودة بتاريخ 2026-12-13. غير منشورة، ولا رابط إليها من الموقع.** هذه الصفحة التي تطلب SignPath Foundation من كل مشروع
توقع له أن ينشرها (https://signpath.org/terms، قرئت في 2026-12-13). لم يتقدم سديم بطلب بعد. تنشر الصفحة على الموقع، برابط
«سياسة توقيع الشيفرة» من الصفحة الرئيسية وصفحة التنزيل، بعد موافقة SignPath فقط، وبالصيغة التي تحددها حينها؛ وقبل ذلك
يكون سطر SignPath أدناه ادعاء لشيء غير موجود. البنود المعلّمة `[CONFIRM]` تنتظر قرار المالك.

### التوقيع

توقيع الشيفرة مجانا من [SignPath.io](https://about.signpath.io)، والشهادة من
[SignPath Foundation](https://signpath.org). `[CONFIRM]` بعد الموافقة؛ وحتى ذلك الحين ملفات سديم لويندوز غير موقعة، كما
تقول صفحة التنزيل.

### أدوار الفريق

| الدور | معناه (بحسب شروط SignPath) | الأعضاء |
| --- | --- | --- |
| المؤلفون | موثوقون لتغيير الشيفرة في هذا المستودع دون مراجعة أخرى | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT)، المؤسس `[CONFIRM]` |
| المراجعون | يراجعون كل تغيير يقترحه من ليس مؤلفا، مثل طلب دمج من نسخة أخرى | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT)، المؤسس `[CONFIRM]` |
| الموافقون | يقررون لكل إصدار هل يجوز توقيعه | [@iiGreenFOXYT](https://github.com/iiGreenFOXYT)، المؤسس `[CONFIRM]` |

يتولى المؤسس الأدوار الثلاثة حتى ينضم آخرون؛ ويذكر `.github/CODEOWNERS` و`.github/GOVERNANCE.md` المشرف نفسه. يستخدم كل
عضو التحقق متعدد العوامل على GitHub وعلى SignPath `[CONFIRM]`.

### كيف يوافق على الإصدار

1. يشغّل مشرف سير العمل **Release** (`.github/workflows/release.yml`) يدويا على `main` مع قناة (`beta` أو `release`).
   يرفض العمل دون حماية من المواقع الخطيرة (`scripts/check-protection.mjs`)، ويبني النظامين من شيفرة Firefox ESR الموقعة
   من Mozilla (`scripts/fetch-source.sh`) ومن هذا المستودع، دون ذاكرة بناء مؤقتة.
2. لا تعمل مهمة التوقيع إلا في البيئة المحمية `release`. في 2026-12-13 لهذه البيئة مراجع مطلوب وسياسة فروع؛ يوقف GitHub
   المهمة حتى يوافق عليها موافق، فلا يوقع إصدار دون موافقة شخص. ولا تعمل إلا إذا كان متغير المستودع
   `SADIM_RELEASE_ENV_PROTECTED` يساوي `true`.
3. يجهز الإصدار التجريبي أو النهائي مسودة. ينشرها موافق، ثم يدمج ملفها `release/channels.json` في
   `updates/channels.json` بطلب دمج، وهذا ما يعرضه على المحدّث (`docs/RELEASING-UPDATES.md`).

الخطوة التي ترسل ملفات ويندوز إلى SignPath لم تبن بعد. مكانها مهمة التوقيع، بعد الموافقة أعلاه، مع موافقة SignPath
اليدوية على كل طلب توقيع `[CONFIRM]` كيف تجتمع الموافقتان.

لا حماية على فرع `main` في 2026-12-13. قبل التقديم، اشترط مراجعة طلبات الدمج من غير المؤلفين `[CONFIRM]`.

### ما يوقع

| الملف | يوقعه |
| --- | --- |
| مثبتا ويندوز بالعربية والإنجليزية (`sadim-<version>.<locale>.win64.installer.exe`) | شهادة سديم من SignPath، بعد الموافقة `[CONFIRM]` |
| برامج سديم ومكتباته لويندوز داخلهما وداخل الملف المضغوط دون مثبت (`sadim-<version>.en-US.win64.zip`)، يبنيها `release.yml` من شيفرة Mozilla وتعديلات هذا المستودع (`sadim.exe` و`xul.dll` وغيرهما، والمزيل `helper.exe`، و`updater.exe`) | شهادة سديم من SignPath، بعد الموافقة `[CONFIRM]` |
| `tor.exe` من حزمة مشروع تور (`components/tor/tor-bundle.txt`، ويتحقق `scripts/fetch-tor.sh` من توقيعها) | لا يوقع بشهادة سديم. يشحن كما ينشره مشروع تور؛ وتسمح SignPath بملفات المشاريع الأصلية غير الموقعة داخل مثبت موقع |
| `sadim-wireproxy.exe` من إصدار wireproxy نفسه (`vpn/wireproxy.json`، ويتحقق منه بـ sha256) | لا يوقع بشهادة سديم، للسبب نفسه |
| ملفات التحديث (`.mar`) | مفاتيح MAR الخاصة بسديم، في البيئة `release` (`docs/RELEASING-UPDATES.md`)؛ لا SignPath |
| حزمة لينكس (`.tar.xz`) | لا توقيع شيفرة؛ بصمتها SHA-256 في ملف `SHA256SUMS` في الإصدار |

يحمل كل ملف موقع اسم المنتج سديم والإصدار من `version.txt` (`branding/sadim/` و`scripts/sadim-version.py`)، ويجب أن
تفرضهما قيود البيانات الوصفية في SignPath `[CONFIRM]` بعد إعدادها.

### الخصوصية

سياسة الخصوصية في سديم: https://sadimbrowser.sqr.workers.dev/ar/privacy/ (بالإنجليزية:
https://sadimbrowser.sqr.workers.dev/en/privacy/)، من `docs/PRIVACY.md`. تذكر كل اتصال يجريه سديم من تلقاء نفسه، ومن
يتلقاه، وما يتلقاه، والإعداد الذي يوقفه؛ ويذكر `docs/NETWORK.md` كل اتصال كما قيس. لا ترسل ملخصات الأعطال إلا إذا حدد
المستخدم المربع. ويضع مثبت ويندوز رابطا إلى السياسة في شاشته الأولى.

خدمات من جهات أخرى يتعامل معها المستخدم: خوادم Mozilla (قوائم الأمان والحظر، ونماذج الترجمة، وإشعارات المواقع)، وGoogle
(مكون Widevine)، وGitHub (ملفات التحديث والتنزيلات)، وويكيميديا كومنز (صورة التبويب الجديد)، وCloudflare (يعمل عليها
موقع سديم ونور ووصل). ولكل منها سياسة خصوصية خاصة بها.

تطلب شروط SignPath أيضا خيارات أثناء التثبيت توقف نقل البيانات. هي اليوم إعدادات بعد التثبيت، لا خيارات في المثبت
`[CONFIRM]` هل يكفي ذلك أم يحتاج المثبت إليها.
