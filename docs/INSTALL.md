# Installing Sadim

[العربية](#تثبيت-سديم)

Beta builds are on the [releases page](https://github.com/SaqrCorp/SadimBrowser/releases), each file with its size
and SHA-256. The sizes and requirements below were measured on 153.9.0.1b1 of 14 December 2026; later betas are on
the same page. The website's download page opens at 1.0 and takes your email for the waitlist meanwhile. Every
build of a pull request also puts test packages on the draft release
**Test build: &lt;branch&gt;** (Releases page, visible to people with write access). Files are unsigned, so Windows
SmartScreen stops the installer with "Windows protected your PC": choose **More info**, then **Run anyway**.
What that window is saying, and the three steps past it, are on
[sadim.saqrcorp.tech/en/why-windows-warns](https://sadim.saqrcorp.tech/en/why-windows-warns/).

## What Sadim needs

| System | Needs |
| --- | --- |
| Windows | Windows 10 or 11, 64-bit; about 411 MB once installed |
| Linux | x86-64 with GTK 3, glibc 2.18 or newer and the C++ library of GCC 9 or newer (Ubuntu 20.04 and Debian 11 have both); about 370 MB once extracted |

How these were found, on 2026-12-15, from the 153.9.0.1b1 files: the Linux figures are the newest `GLIBC_` and
`GLIBCXX_` symbol versions that `objdump -T` lists for `sadim`, `libxul.so` and the other programs in the archive
(`GLIBC_2.18`, `GLIBCXX_3.4.26`, which GCC 9.1 introduced). One library asks for more: `libonnxruntime.so`, which
runs Firefox's on-device models, needs glibc 2.34 and GCC 12's library (`GLIBCXX_3.4.30`), so on an older system
those features do not load. The sizes are the extracted archive (369,873,576 bytes) and the files in the Windows
zip (410,569,988 bytes). The website rounds both to "about 400 MB".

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

The installer is one window. It shows what it will install, where, and which shortcuts, before anything happens;
**Install** starts, **Options** changes the folder, the shortcuts (desktop, Start menu, taskbar), whether Sadim
becomes your default browser and whether it opens when done. It sends nothing to anyone and works without an
internet connection. Its first screen links Sadim's privacy policy, which opens in your browser only when you press
the link. If Sadim is open from the same folder, it asks you to close it first. Arabic installers are
right to left throughout, and the window follows Windows' light or dark mode, high contrast and "Show animations".

Silent install: `sadim-<version>.en-US.win64.installer.exe /S`. Mozilla's `/INI=<file>` options also work
(`InstallDirectoryPath`, `DesktopShortcut`, `StartMenuShortcuts`, `TaskbarShortcut`); the window itself uses them.

### Uninstall

Use Settings, Apps, Sadim, Uninstall, or run `%LOCALAPPDATA%\Programs\Sadim\uninstall\helper.exe`. Your bookmarks,
history, passwords and settings stay, so a later install finds them, unless you tick **Also delete my browsing
data** in the uninstaller's window. The box starts unticked; ticked, the button becomes **Remove and delete data**.
When it is done the window says where your data is kept, or that it is deleted.

Silent uninstall: `helper.exe /S` keeps your data; `helper.exe /S /DeleteData` deletes it too.

## Linux

Extract the archive and add the menu entry for your user:

```sh
mkdir -p ~/.local/opt ~/.local/bin ~/.local/share/applications ~/.local/share/icons
tar -xJf sadim-<version>.en-US.linux-x86_64.tar.xz -C ~/.local/opt
ln -sf ~/.local/opt/sadim/sadim ~/.local/bin/sadim
cp ~/.local/opt/sadim/sadim.desktop ~/.local/share/applications/
cp -r ~/.local/opt/sadim/icons/hicolor ~/.local/share/icons/
```

`~/.local/bin` must be on your `PATH`, as it is on most desktops. To remove Sadim, delete `~/.local/opt/sadim`,
`~/.local/bin/sadim`, `~/.local/share/applications/sadim.desktop` and `~/.local/share/icons/hicolor/*/apps/sadim.png`.
Your profile stays; `about:profiles` shows where it is.

## First run

The first start shows up to seven screens. Each but the last can be skipped, and Skip setup ends them at once:

1. Language: العربية or English. Shown only when no language has been chosen yet.
2. Bring bookmarks and passwords from another browser, or from a file.
3. Tabs at the top or in a sidebar.
4. How much SShield blocks: Standard or Strict.
5. Make Sadim the default browser, or Not now. Skipped when Sadim already is.
6. Sign in with Saqr ID, or skip it. You can sign in later from Settings.
7. Sadim is ready, with four things to try.

Light and dark follow the system. The screens are listed in `settings/firstrun.json`. Beta 153.9.0.1b1 was built
before the Saqr ID screen was added, so it shows six.

## How this was tested

The installer and uninstaller were run under Wine on 2026-12-10, from test installers built with Sadim's installer
code and Mozilla's ESR 153.9.0 files (no Sadim Windows build existed yet). The Arabic and English installers, a
silent install, and the uninstaller with and without deleting data all behaved as described above. Shortcuts could
not be tested: Wine fails to create any NSIS shortcut. Each Windows build checks the installers' size against
Mozilla's ESR installer for the same language plus 10% (`.github/workflows/build-windows.yml`).

The one-window installer and uninstaller were run under Wine 9 on 2026-12-13, in English and Arabic, light and dark:
every screen, a full download file from its self-extractor to the window, installs and uninstalls with and without
deleting data, Sadim held open, and an install stopped by hand. Wine draws the window with Gecko, where Windows uses
its own engine (MSHTML), so the real look on Windows is checked by the CI build and by a person on Windows.

---

# تثبيت سديم

تجد البناءات التجريبية في [صفحة الإصدارات](https://github.com/SaqrCorp/SadimBrowser/releases)، مع حجم كل ملف وبصمته
SHA-256. والقياسات والشروط أدناه أُخذت من 153.9.0.1b1 الصادرة في ١٤ ديسمبر ٢٠٢٦؛ والبناءات الأحدث في الصفحة نفسها.
وصفحة التنزيل على الموقع تفتح عند الإصدار 1.0 وتأخذ بريدك في قائمة الانتظار حتى ذلك الحين. وكل بناء لطلب دمج يضع
أيضًا حِزمًا تجريبية على المسودة **Test build: &lt;الفرع&gt;** في صفحة الإصدارات، ولا
يراها إلا من له صلاحية الكتابة. الملفات غير موقّعة، لذا يوقف Windows SmartScreen المثبّت بنافذة «قام Windows بحماية جهاز
الكمبيوتر الخاص بك»: اختر **مزيد من المعلومات**، ثم **تشغيل على أي حال**. وشرح النافذة والخطوات الثلاث التي
تتجاوزها على [sadim.saqrcorp.tech/ar/why-windows-warns](https://sadim.saqrcorp.tech/ar/why-windows-warns/).

## ما يحتاج إليه سديم

| النظام | ما يحتاج إليه |
| --- | --- |
| ويندوز | Windows 10 أو 11، ٦٤ بت، ونحو ٤١١ ميغابايت بعد التثبيت |
| لينكس | x86-64 مع GTK 3، و glibc 2.18 أو أحدث، ومكتبة C++ من GCC 9 أو أحدث (وكلاهما في Ubuntu 20.04 وDebian 11)، ونحو ٣٧٠ ميغابايت بعد الاستخراج |

طريقة القياس في القسم الإنجليزي أعلاه: أحدث رموز `GLIBC_` و`GLIBCXX_` في برامج الأرشيف كما يعرضها `objdump -T`، ومجموع
أحجام الملفات بعد الاستخراج. وتحتاج مكتبة `libonnxruntime.so` وحدها، وهي للنماذج التي تعمل على الجهاز، إلى glibc 2.34،
فلا تعمل تلك الميزات على نظام أقدم.

| النظام | الملف | ما هو |
| --- | --- | --- |
| Windows x64 | `sadim-<version>.en-US.win64.installer.exe` | المثبّت بالإنجليزية |
| Windows x64 | `sadim-<version>.ar.win64.installer.exe` | المثبّت بالعربية |
| Windows x64 | `sadim-<version>.en-US.win64.zip` | الملفات نفسها بلا مثبّت |
| Linux x64 | `sadim-<version>.en-US.linux-x86_64.tar.xz` | أرشيف مع مدخل للقائمة وأيقونات |

في كل حزمة اللغتان معًا. تتبع واجهة سديم لغة النظام حتى تختار لغة في شاشة البدء الأولى أو في الإعدادات. ولغة المثبّت
لا تحدد إلا كلمات المثبّت وأداة الإزالة.

## ويندوز

شغّل المثبّت. يثبّت سديم للمستخدم الحالي وحده، ولا يطلب صلاحيات المدير أبدًا:

| | |
| --- | --- |
| البرنامج | `%LOCALAPPDATA%\Programs\Sadim` |
| الملفات الشخصية | `%APPDATA%\SaqrTech\Sadim` |
| الذاكرة المؤقتة | `%LOCALAPPDATA%\SaqrTech\Sadim` |
| السجل | `HKEY_CURRENT_USER` وحده |

المثبّت نافذة واحدة. تعرض ما سيُثبَّت وأين وأي الاختصارات قبل أن يبدأ أي شيء. **ثبّت** يبدأ التثبيت، و**الخيارات**
يغيّر المجلد والاختصارات (سطح المكتب وقائمة ابدأ وشريط المهام)، وهل يصبح سديم متصفحك الافتراضي، وهل يُفتح عند
الانتهاء. لا يرسل المثبّت شيئًا إلى أحد، ويعمل بلا اتصال بالإنترنت. وفي شاشته الأولى رابط إلى سياسة الخصوصية في سديم،
لا يفتح في متصفحك إلا إذا ضغطته. وإذا كان سديم مفتوحًا من المجلد نفسه طلب منك
إغلاقه أولًا. المثبّت العربي من اليمين إلى اليسار في كل شاشاته، وتتبع النافذة الوضع الفاتح أو الداكن في Windows،
والتباين العالي، وإيقاف الحركات في إعدادات Windows.

للتثبيت الصامت: `sadim-<version>.ar.win64.installer.exe /S`. وتعمل خيارات Mozilla في `/INI=<file>` أيضًا
(`InstallDirectoryPath` و`DesktopShortcut` و`StartMenuShortcuts` و`TaskbarShortcut`)، وهي ما تستخدمه النافذة نفسها.

### الإزالة

من الإعدادات، ثم التطبيقات، ثم سديم، ثم إلغاء التثبيت، أو شغّل `%LOCALAPPDATA%\Programs\Sadim\uninstall\helper.exe`.
تبقى إشاراتك المرجعية وسجلك وكلمات السر والإعدادات، فيجدها أي تثبيت لاحق، إلا إذا حددت **احذف أيضًا بيانات
التصفح** في نافذة الإزالة. يبدأ المربع غير محدد، وإذا حددته صار الزر **أزل واحذف البيانات**. وعند الانتهاء
تذكر النافذة أين بقيت بياناتك، أو أنها حُذفت.

للإزالة الصامتة: `helper.exe /S` يُبقي بياناتك، و`helper.exe /S /DeleteData` يحذفها أيضًا.

## لينكس

استخرج الأرشيف وأضف مدخل القائمة لمستخدمك بالأوامر في القسم الإنجليزي أعلاه. يجب أن يكون `~/.local/bin` ضمن
`PATH`، وهو كذلك في أغلب أسطح المكتب. لإزالة سديم احذف الملفات الأربعة المذكورة هناك. يبقى ملفك الشخصي، وتعرض
صفحة `about:profiles` مكانه.

## البدء الأول

يعرض التشغيل الأول حتى سبع شاشات، ويمكن تخطي كل منها إلا الأخيرة، و«تخطَّ الإعداد» ينهيها كلها:

- اللغة: العربية أو English. لا تظهر إلا إذا لم تُختر لغة بعد.
- انقل إشاراتك المرجعية وكلمات السر من متصفح آخر أو من ملف.
- التبويبات في الأعلى أو في شريط جانبي.
- مقدار ما يحظره SShield: قياسي أو صارم.
- اجعل سديم متصفحك الافتراضي، أو «ليس الآن». لا تظهر إذا كان سديم المتصفح الافتراضي أصلًا.
- سجّل الدخول بحساب Saqr ID أو تخطَّ ذلك. يمكنك تسجيل الدخول لاحقًا من الإعدادات.
- سديم جاهز، مع أربعة أشياء تجربها.

يتبع الوضعان الفاتح والداكن النظام. الشاشات مذكورة في `settings/firstrun.json`. بُنيت النسخة التجريبية 153.9.0.1b1
قبل إضافة شاشة Saqr ID، فهي تعرض ست شاشات.
