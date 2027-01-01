<p align="center">
  <a href="https://sadim.saqrcorp.tech/">
    <img src="branding/sadim/default128.png" alt="" width="96" height="96">
  </a>
</p>

<h1 align="center">Sadim · سديم</h1>

<p align="center">
  A web browser that blocks ads and trackers.<br>
  <bdi>متصفح ويب يحظر الإعلانات والمتتبعات.</bdi>
</p>

<p align="center">
  <a href="https://sadim.saqrcorp.tech/en/"><strong>Website and download</strong></a> ·
  <a href="https://sadim.saqrcorp.tech/ar/"><strong>الموقع والتنزيل</strong></a> ·
  <a href="https://sadim.saqrcorp.tech/en/update-log/">Update log</a> ·
  <a href="LICENSE">MPL-2.0</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-en-dark-1400.webp">
    <img src="docs/images/home-en-light-1400.webp" alt="Sadim's new tab: Good morning, the time and the weather, the blocking card that says Blocked 3 this week, and the search box" width="800">
  </picture>
</p>

[العربية](#بالعربية)

## What it is

Sadim is a web browser by Saqr Tech, built on Firefox ESR.

- **SShield** stops ads and trackers before a page loads. Built in, nothing to install
  ([docs/SHIELD.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/SHIELD.md)).
- **Wasl** opens in the sidebar with Ctrl+Alt+W. It reads a page only after you attach it.
- **Saqr ID** signs you in once, from the welcome screens or Settings, for the Wasl panel and Saqr Tech's sites.
  Private and Tor windows never sign in on their own.
- **Nour** is the default search, with suggestions as you type.
- **A private window through Tor** opens with Alt+Shift+N. Sites see the address of a Tor relay.
- **Tabs** start above the address bar. One switch moves them to a sidebar and back.
- History, bookmarks and settings stay on your device. Telemetry is off.

Sadim is in beta. Builds are not signed yet, so Windows SmartScreen warns once before the installer runs:
[why Windows warns, and the three steps past it](https://sadim.saqrcorp.tech/en/why-windows-warns/).

## Download

Get it from the [website](https://sadim.saqrcorp.tech/en/#download): an installer for Windows 10 and 11
(64-bit, per user, no administrator rights) and an archive for Linux x64. Every file is listed with its size and
SHA-256. Installing, silent options and uninstalling: [docs/INSTALL.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/INSTALL.md). Sadim updates itself
from this repository's [releases](https://github.com/SaqrCorp/SadimBrowser/releases).

## Build from source

Sadim is Firefox ESR (the version in [`upstream.txt`](upstream.txt)) plus the patches, branding, settings,
strings and components in this repository. A build needs Linux, about 40 GB of free disk and a few hours:

```sh
scripts/fetch-source.sh engine          # Mozilla's source, signature and checksum checked
scripts/fetch-l10n.sh engine ar
scripts/apply.sh engine linux-x86_64    # or windows-x86_64 (cross-compiled from Linux)
cd engine && ./mach configure && ./mach build && ./mach package-multi-locale --locales en-US ar
```

What each step does, and how to add a preference, a patch, a string or an icon:
[docs/ENGINEERING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/ENGINEERING.md). How a release ships: [docs/RELEASING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/RELEASING.md) and
[docs/RELEASING-UPDATES.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/RELEASING-UPDATES.md). The website and its Worker:
[docs/DEPLOYMENT.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/DEPLOYMENT.md).
Why these documents are not in this repository, and where the map and the change
log are: [AGENTS.md](AGENTS.md).

## Test

Most checks need no browser build. CI runs them on every pull request that touches their folder:

```sh
python3 -m unittest discover -s tests/security        # static security checks (also tests/identity, tests/rebase)
scripts/check-patches.py                               # every patch has a reason in patches/README.md
(cd extensions/wasl && node --test tests/*.test.mjs)   # the Wasl panel
node --test homepage/tests/*.test.mjs                  # the new tab
node --test tests/shield/*.test.mjs                    # SShield (and cargo test in components/sadimshield/rust/core)
node site/build.mjs && node --test site/tests/*.test.mjs   # the website
```

The full list, by workflow, is in [docs/ENGINEERING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/ENGINEERING.md). Checks that drive a built
browser (`tests/shield/smoke.py`, `tests/performance/`, `tests/bench/`) run by hand.

## Repository layout

| Path | What it holds |
| --- | --- |
| `patches/` | Changes to Firefox's source, each with its reason in `patches/README.md` |
| `branding/`, `brand/`, `theme/` | Sadim's name, artwork, icons and styles |
| `settings/`, `l10n/`, `international/` | Default preferences and the interface strings |
| `components/`, `features/`, `tabs/`, `privacy/`, `vpn/`, `sponsored/`, `homepage/`, `newtab/`, `search/` | Sadim's own parts of the browser |
| `extensions/wasl/` | The Wasl panel, a built-in add-on |
| `shield/` | SShield's lists, crawler and signing tools |
| `updates/` | The update channels and certificates |
| `site/`, `worker/` | The website and the Cloudflare Worker that serves it and receives opt-in crash summaries |
| `scripts/`, `mozconfigs/`, `packaging/` | Build scripts and settings |
| `launch/` | `hosts.json`: every public host, the contact address and the operator's name, in one place |
| `tests/`, `docs/` | Tests and documentation |

## Code signing policy

Windows signing is to come from [SignPath Foundation](https://signpath.org), which signs open-source projects at no
cost, once it accepts Sadim. Until then, installers are unsigned. Once it is, every Windows file is signed under these rules:

- Every signed file is built by GitHub Actions from this repository's `main` branch
  ([`release.yml`](.github/workflows/release.yml)); nothing built elsewhere is signed.
- Each release is approved by hand before it is signed.
- Roles: committers and reviewers are the [maintainers](.github/GOVERNANCE.md#maintainers); approvers are the
  maintainers listed there with release rights (the owner, who is the sole maintainer). Every member
  uses two-factor authentication.
- Privacy: [docs/PRIVACY.md](docs/PRIVACY.md) lists everything Sadim sends and how to turn it off.

## Contributing

Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a pull request. Report security problems privately
as described in [SECURITY.md](.github/SECURITY.md), never in a public issue. Questions: [SUPPORT.md](.github/SUPPORT.md).
Everyone taking part follows the [Code of Conduct](.github/CODE_OF_CONDUCT.md); decisions are made as described in
[GOVERNANCE.md](.github/GOVERNANCE.md).

## Licence

Sadim's code is under the [Mozilla Public License 2.0](LICENSE), the same licence as Firefox. Third-party parts
keep their own licences: the full list ships with the browser and is in
[licenses/sadim-licenses.html](licenses/sadim-licenses.html); icon notices are in
[docs/ICON-LICENSES.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/ICON-LICENSES.md) and dependencies in [docs/DEPENDENCIES.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/DEPENDENCIES.md).

Firefox and Mozilla are trademarks of the Mozilla Foundation. Sadim is not officially associated with Mozilla and
does not use its names or logos. The names Sadim, Saqr Tech, Wasl and Nour and their marks are Saqr Tech's and are
not licensed under the MPL.

---

## بالعربية

سديم متصفّح ويب من صقر تك، مبني على Firefox ESR.

- **SShield** يحظر الإعلانات والمتتبعات قبل أن تُحمَّل الصفحة. جزء من المتصفح نفسه، فلا شيء تثبّته.
- **وصل** يفتح في الشريط الجانبي بالاختصار Ctrl+Alt+W، ولا يقرأ صفحة إلا بعد أن ترفقها.
- **حساب Saqr ID** تسجّل به الدخول مرة واحدة، من شاشات الترحيب أو الإعدادات، فتستخدمه لوحة وصل ومواقع صقر تك. ولا تسجّل
  النوافذ الخاصة ونوافذ تور الدخول من تلقاء نفسها.
- **نور** محرّك البحث الافتراضي، يقترح عليك وأنت تكتب.
- **نافذة خاصة عبر تور** تفتح بالاختصار Alt+Shift+N، فيرى كل موقع عنوان أحد خوادم تور.
- **التبويبات** فوق شريط العنوان في البداية، ومفتاح واحد ينقلها إلى شريط جانبي ويعيدها.
- سجلّك وإشاراتك المرجعية وإعداداتك على جهازك، وجمع بيانات الاستخدام مطفأ.

سديم في مرحلته التجريبية. الملفات غير موقّعة بعد، لذا يحذّرك ويندوز مرة واحدة قبل تشغيل المثبّت.

### التنزيل

من [الموقع](https://sadim.saqrcorp.tech/ar/#download): مثبّت لويندوز 10 و11 (64&nbsp;بت، للمستخدم الحالي
بلا صلاحيات المدير)، وأرشيف للينكس. بجانب كل ملف حجمه وبصمته SHA-256. خطوات التثبيت والإزالة في
[docs/INSTALL.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/INSTALL.md). ويحدّث سديم نفسه من [إصدارات هذا المستودع](https://github.com/SaqrCorp/SadimBrowser/releases).

### البناء من المصدر

يحتاج البناء إلى لينكس وقرابة ٤٠ غيغابايت فارغة وبضع ساعات. الأوامر في قسم "Build from source" أعلاه، وشرح كل خطوة في
[docs/ENGINEERING.md](https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/ENGINEERING.md).

### سياسة توقيع الشيفرة

سيأتي توقيع ملفات ويندوز من [SignPath Foundation](https://signpath.org)، وهي توقّع المشاريع مفتوحة المصدر بلا مقابل،
حين تقبل سديم. وحتى ذلك الحين تبقى المثبّتات غير موقّعة. وبعد قبوله يُوقَّع كل ملف لويندوز بهذه القواعد:

- يُبنى كل ملف موقَّع في GitHub Actions من فرع `main` في هذا المستودع ([`release.yml`](.github/workflows/release.yml))، ولا يُوقَّع ما بُني في مكان آخر.
- يُوافَق على كل إصدار يدويًا قبل توقيعه.
- الأدوار: المساهمون والمراجعون هم [المشرفون](.github/GOVERNANCE.md#maintainers)، والموافقون هم المشرفون المخوّلون بالإصدار
  (المالك، وهو المشرف الوحيد). ويستخدم كل عضو التحقق بخطوتين.
- الخصوصية: [docs/PRIVACY.md](docs/PRIVACY.md) يذكر كل ما يرسله سديم وكيف توقفه.

### المساهمة

اقرأ [CONTRIBUTING.md](.github/CONTRIBUTING.md) قبل فتح طلب دمج. أبلغ عن الثغرات الأمنية سرًّا كما في
[SECURITY.md](.github/SECURITY.md)، لا في بلاغ عام. وللأسئلة [SUPPORT.md](.github/SUPPORT.md). ويلتزم كل مشارك
[بقواعد السلوك](.github/CODE_OF_CONDUCT.md)، وتُتخذ القرارات كما في [GOVERNANCE.md](.github/GOVERNANCE.md).

### الترخيص

شيفرة سديم مرخّصة برخصة موزيلا العامة 2.0 ([LICENSE](LICENSE))، وهي رخصة Firefox نفسها. وللمكوّنات الأخرى رخصها، وقائمتها في
[licenses/sadim-licenses.html](licenses/sadim-licenses.html).

Firefox وMozilla علامتان تجاريتان لمؤسسة موزيلا. سديم غير تابع لموزيلا رسميًا، ولا يستخدم أسماءها أو شعاراتها. والأسماء
سديم وصقر تك ووصل ونور وشعاراتها ملك لصقر تك، ولا تشملها رخصة موزيلا العامة.
