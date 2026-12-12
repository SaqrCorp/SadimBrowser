# Installing Sadim

[العربية](#تثبيت-سديم)

Sadim has no release yet. Every build of a pull request puts test packages on the draft release
**Test build: &lt;branch&gt;** (Releases page, visible to people with write access). They are unsigned, so Windows
SmartScreen warns before the installer runs.

| System | File | What it is |
| --- | --- | --- |
| Windows x64 | `sadim-<version>.en-US.win64.installer.exe` | Installer in English |
| Windows x64 | `sadim-<version>.ar.win64.installer.exe` | Installer in Arabic |
| Windows x64 | `sadim-<version>.en-US.win64.zip` | The same files without an installer |
| Linux x64 | `sadim-<version>.en-US.linux-x86_64.tar.xz` | Archive with a menu entry and icons |

Every package holds both languages. Sadim's interface follows the system's language until the first-run screen or
Settings sets one. The installer's language only decides the installer's and uninstaller's own words.

## Windows

Run the installer. It installs for the current user only and never asks for administrator rights:

| | |
| --- | --- |
| Program | `%LOCALAPPDATA%\Programs\Sadim` |
| Profiles | `%APPDATA%\SaqrTech\Sadim` |
| Caches | `%LOCALAPPDATA%\SaqrTech\Sadim` |
| Registry | `HKEY_CURRENT_USER` only |

The installer sends nothing to anyone. "Custom" lets you choose the folder and the shortcuts (desktop, Start menu,
taskbar).

Silent install: `sadim-<version>.en-US.win64.installer.exe /S`.

### Uninstall

Use Settings, Apps, Sadim, Uninstall, or run `%LOCALAPPDATA%\Programs\Sadim\uninstall\helper.exe`. Your bookmarks,
history, passwords and settings stay, so a later install finds them, unless you tick **Also delete my browsing
data** on the confirm page. The box starts unticked.

Silent uninstall: `helper.exe /S` keeps your data; `helper.exe /S /DeleteData` deletes it too.

## Linux

Extract the archive and add the menu entry for your user:

```sh
mkdir -p ~/.local/opt ~/.local/bin ~/.local/share/applications
tar -xJf sadim-<version>.en-US.linux-x86_64.tar.xz -C ~/.local/opt
ln -sf ~/.local/opt/sadim/sadim ~/.local/bin/sadim
cp ~/.local/opt/sadim/sadim.desktop ~/.local/share/applications/
cp -r ~/.local/opt/sadim/icons ~/.local/share/
```

`~/.local/bin` must be on your `PATH`, as it is on most desktops. To remove Sadim, delete `~/.local/opt/sadim`,
`~/.local/bin/sadim`, `~/.local/share/applications/sadim.desktop` and `~/.local/share/icons/hicolor/*/apps/sadim.png`.
Your profile stays; `about:profiles` shows where it is.

## First run

The first start shows three short screens, each of which can be skipped:

1. Language (العربية or English) and where the tabs go (side or top). Both change at once.
2. Make Sadim the default browser, or Not now. Skipped when Sadim already is.
3. Start browsing.

No account is asked for and nothing is pre-ticked. Light and dark follow the system.

## How this was tested

The installer and uninstaller were run under Wine on 2026-12-10, from test installers built with Sadim's installer
code and Mozilla's ESR 153.9.0 files (no Sadim Windows build existed yet). The Arabic and English installers, a
silent install, and the uninstaller with and without deleting data all behaved as described above. Shortcuts could
not be tested: Wine fails to create any NSIS shortcut. Each Windows build checks the installers' size against
Mozilla's ESR installer for the same language plus 10% (`.github/workflows/build-windows.yml`).

---

# تثبيت سديم

لم يصدر سديم بعد. كل بناء لطلب دمج يضع حِزمًا تجريبية على المسودة **Test build: &lt;الفرع&gt;** في صفحة
الإصدارات، ولا يراها إلا من له صلاحية الكتابة. الحزم غير موقّعة، لذا يحذّر Windows SmartScreen قبل تشغيل المثبّت.

| النظام | الملف | ما هو |
| --- | --- | --- |
| Windows x64 | `sadim-<version>.en-US.win64.installer.exe` | المثبّت بالإنجليزية |
| Windows x64 | `sadim-<version>.ar.win64.installer.exe` | المثبّت بالعربية |
| Windows x64 | `sadim-<version>.en-US.win64.zip` | الملفات نفسها بلا مثبّت |
| Linux x64 | `sadim-<version>.en-US.linux-x86_64.tar.xz` | أرشيف مع مدخل للقائمة وأيقونات |

في كل حزمة اللغتان معًا. تتبع واجهة سديم لغة النظام حتى تختار لغة في شاشة البدء الأولى أو في الإعدادات. ولغة المثبّت
لا تحدد إلا كلمات المثبّت وأداة الإزالة.

## Windows

شغّل المثبّت. يثبّت سديم للمستخدم الحالي وحده، ولا يطلب صلاحيات المدير أبدًا:

| | |
| --- | --- |
| البرنامج | `%LOCALAPPDATA%\Programs\Sadim` |
| الملفات الشخصية | `%APPDATA%\SaqrTech\Sadim` |
| الذاكرة المؤقتة | `%LOCALAPPDATA%\SaqrTech\Sadim` |
| السجل | `HKEY_CURRENT_USER` وحده |

لا يرسل المثبّت شيئًا إلى أحد. يتيح لك الخيار «مخصص» اختيار المجلد والاختصارات (سطح المكتب وقائمة ابدأ وشريط
المهام).

للتثبيت الصامت: `sadim-<version>.ar.win64.installer.exe /S`.

### الإزالة

من الإعدادات، ثم التطبيقات، ثم سديم، ثم إلغاء التثبيت، أو شغّل `%LOCALAPPDATA%\Programs\Sadim\uninstall\helper.exe`.
تبقى إشاراتك المرجعية وسجلك وكلمات السر والإعدادات، فيجدها أي تثبيت لاحق، إلا إذا حددت **احذف أيضًا بيانات
التصفح** في صفحة التأكيد. يبدأ المربع غير محدد.

للإزالة الصامتة: `helper.exe /S` يُبقي بياناتك، و`helper.exe /S /DeleteData` يحذفها أيضًا.

## Linux

استخرج الأرشيف وأضف مدخل القائمة لمستخدمك بالأوامر في القسم الإنجليزي أعلاه. يجب أن يكون `~/.local/bin` ضمن
`PATH`، وهو كذلك في أغلب أسطح المكتب. لإزالة سديم احذف الملفات الأربعة المذكورة هناك. يبقى ملفك الشخصي، وتعرض
صفحة `about:profiles` مكانه.

## البدء الأول

يعرض التشغيل الأول ثلاث شاشات قصيرة، ويمكن تخطي كل منها:

1. اللغة (العربية أو English) ومكان التبويبات (على الجانب أو في الأعلى). يتغير الاثنان في الحال.
2. اجعل سديم متصفحك الافتراضي، أو «ليس الآن». لا تظهر إذا كان سديم المتصفح الافتراضي أصلًا.
3. «ابدأ التصفح».

لا يُطلب حساب، ولا شيء محدد مسبقًا. يتبع الوضعان الفاتح والداكن النظام.
