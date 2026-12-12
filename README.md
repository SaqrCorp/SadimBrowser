# Sadim (سديم)

Sadim is Saqr Tech's web browser, built on Firefox ESR, in Arabic and English, with Wasl (وصل) as its assistant.
It has no release yet. How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

سديم متصفح ويب من صقر تك، مبني على Firefox ESR، بالعربية والإنجليزية، ومساعده وصل. لم يصدر بعد.

## Installation

Test builds only, on the draft release **Test build: &lt;branch&gt;** (people with write access). Steps, silent
options and uninstalling: [docs/INSTALL.md](docs/INSTALL.md).

| System | File | Notes |
| --- | --- | --- |
| Windows x64, English | `sadim-<version>.en-US.win64.installer.exe` | Per user, no administrator rights; unsigned |
| Windows x64, Arabic | `sadim-<version>.ar.win64.installer.exe` | Same, with the installer in Arabic |
| Windows x64 | `sadim-<version>.en-US.win64.zip` | No installer; both languages |
| Linux x64 | `sadim-<version>.en-US.linux-x86_64.tar.xz` | Both languages; menu entry and icons inside |

## التثبيت

بناءات تجريبية فقط، على المسودة **Test build: &lt;الفرع&gt;** (لمن له صلاحية الكتابة). الخطوات والإزالة في
[docs/INSTALL.md](docs/INSTALL.md#تثبيت-سديم).

## Website and updates

Sadim updates itself from this repository's GitHub Releases. Its website, with the downloads and the update log,
will be at `https://sadimbrowser.sqr.workers.dev`, built from `site/` and served by the Worker in `worker/`, which
also receives the crash summaries users choose to send; it is not deployed yet. How releases reach users:
[docs/RELEASE_ENGINEERING.md](docs/RELEASE_ENGINEERING.md); deploying: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## الموقع والتحديثات

يحدّث سديم نفسه من إصدارات هذا المستودع على GitHub. وسيكون موقعه، وفيه التنزيلات وسجل التحديثات، في
`https://sadimbrowser.sqr.workers.dev`، يُبنى من `site/` وتقدّمه الخدمة في `worker/`، وهي التي تستقبل ملخّصات الأعطال
التي يختار المستخدم إرسالها. لم يُنشر بعد.

## Licence

Mozilla Public License 2.0 ([LICENSE](LICENSE)). Sadim is not officially associated with Mozilla.
