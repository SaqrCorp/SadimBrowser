# Research: Sadim's own installer and uninstaller window

Written 2026-12-12 and 2026-12-13 for the installer PR (`patches/0026`, `packaging/windows/installer/`,
`scripts/sadim-sfx.py`). The design and its contrast table are in the internal redesign notes, round 3.

## 1. The question

Sadim's Windows installer was Firefox's: a self-extractor with Firefox's icon, "Mozilla" in its file details and
English words, then NSIS's Modern UI wizard of eight pages and a progress page (`installer.nsi`: welcome, options,
directory, components, shortcuts, extensions, summary, progress, finish) with Firefox's header and watermark
pictures. The owner asked for one window in Sadim's own style, in English and Arabic, light and dark, with every
Firefox icon in the chain replaced, and without changing what gets installed.

## 2. Sources

Every web page below was opened in this session. The session ran over midnight, so most were opened on 2026-12-13,
not 2026-12-12; the dates say which.

| Id | Source | Opened | What it gave |
| --- | --- | --- | --- |
| [N3] | NSIS, Chapter 3, command line usage, https://nsis.sourceforge.io/Docs/Chapter3.html | 2026-12-13 | `/S` runs an installer or uninstaller silently. `_?=` sets `$INSTDIR`, stops the uninstaller copying itself to the temporary folder, and must be the last parameter |
| [N4] | NSIS, Chapter 4, scripting reference, https://nsis.sourceforge.io/Docs/Chapter4.html | 2026-12-13 | `ChangeUI IDD_INST` and the controls the dialog must have; the `.onGUIInit` and `un.onInit` callbacks; in the uninstaller `$INSTDIR` is the folder the uninstaller is in; a variable holds at most 1,024 characters |
| [MF] | Mozilla, "Full Installer Configuration", https://firefox-source-docs.mozilla.org/browser/installer/windows/installer/FullConfig.html | 2026-12-13 | `/S` with `/INI=` and an `[Install]` section; the options `InstallDirectoryPath`, `TaskbarShortcut`, `DesktopShortcut`, `StartMenuShortcut(s)`, `PrivateBrowsingShortcut`, `MaintenanceService`, `PreventRebootRequired`, `RegisterDefaultAgent` |
| [DW] | Microsoft, `DWMWINDOWATTRIBUTE`, https://learn.microsoft.com/en-us/windows/win32/api/dwmapi/ne-dwmapi-dwmwindowattribute | 2026-12-13 | `DWMWA_USE_IMMERSIVE_DARK_MODE` is 20; `DWMWA_CAPTION_COLOR` is 35 and takes a `COLORREF`; both from Windows 11 build 22000 |
| [DT] | Microsoft, "Support Dark and Light themes in Win32 apps", https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/ui/apply-windows-themes | 2026-12-13 | A Win32 title bar is light unless the program asks for dark with `DwmSetWindowAttribute` and attribute 20 |
| [SP] | Microsoft, `SystemParametersInfoW`, https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-systemparametersinfow | 2026-12-13 | `SPI_GETCLIENTAREAANIMATION` (0x1042) returns a `BOOL`, false when "Show animations in Windows" is off; `SPI_GETHIGHCONTRAST` (0x0042) fills a `HIGHCONTRAST` structure |
| [WC] | W3C, Understanding SC 1.4.3 Contrast (Minimum), https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | 2026-12-13 | 4.5:1 for text, 3:1 for large text, and the relative luminance formula the table in the redesign notes uses |
| [SV] | W3C, SVG 1.1, 11.2 Specifying paint, https://www.w3.org/TR/SVG11/painting.html | 2026-12-13 | `fill: url(#id) <color>`: the colour is used when the reference cannot be resolved |
| [CU] | Chromium Updater functional specification, https://chromium.googlesource.com/chromium/src/+/main/docs/updater/functional_spec.md | 2026-12-12, read again 2026-12-13 | Chrome's metainstaller carries an unsigned tag with a brand code, the usage-stats opt-in and an install ID "meant to enable the app distributor to correlate each installer's download with the outcome"; offline installers carry everything and finish without a network |

Firefox ESR 153.9.0's own source, read in the pinned tree:

| Path | What it gave |
| --- | --- |
| `browser/installer/windows/nsis/installer.nsi`, `uninstaller.nsi` | The wizard pages above; the uninstaller's welcome, confirm, progress and finish pages |
| `browser/installer/windows/nsis/stub.nsi`, `stub.nsh` | The stub installer draws its whole window with the WebBrowser plugin in `nsisui.exe`'s one control, and installs by running the full installer with `/S /INI=` (`stub.nsh` writes `StartMenuShortcuts`, plural) |
| `other-licenses/nsis/Contrib/WebBrowser/` (MPL-2.0) | The plugin: an MSHTML control (`IWebBrowser2::Navigate`) with `DOCHOSTUIFLAG_DIALOG` and no scroll bars, `RegisterCustomFunction` for script-to-NSIS calls, `CreateTimer` and `CancelTimer` |
| `other-licenses/7zstub/firefox/` | The self-extractor `7zSD.Win32.sfx`, its `resource.rc` (strings, dialog, version) and Firefox's `setup.ico` |
| `toolkit/mozapps/installer/windows/nsis/common.nsh` | `un.UninstallUnOnInitCommon` takes the parent of `$INSTDIR` and aborts when `sadim.exe` is not there; `CheckForFilesInUse`; `InstallGetOption` reads `StartMenuShortcuts` from the INI (line 5389) |
| `browser/moz.configure` (lines 30 to 40) | The stub is built only for 32-bit nightly, beta and release, never ESR |

## 3. Findings

1. **One window is possible without touching what is installed.** Mozilla's stub already draws a full window with
   the WebBrowser plugin and installs by running the full installer silently with an INI file ([MF], `stub.nsh`).
   Sadim's window does the same inside the full installer: it runs its own `setup.exe /S /INI=` with the user's
   choices, so every file, registry key and shortcut still comes from Mozilla's sections. The uninstaller runs its own
   silent uninstall the same way.
2. **`_?=` must name the `uninstall` folder.** In the uninstaller `$INSTDIR` is the folder the uninstaller is in
   ([N4]), and Mozilla's `un.onInit` takes its parent and aborts when `sadim.exe` is not there (`common.nsh`). A child
   started with `_?=$INSTDIR` (the program folder) aborted with exit code 2 under Wine; `_?=$INSTDIR\uninstall` works,
   and must be last ([N3]).
3. **Nothing is sent.** Mozilla's installer and uninstaller send a ping to Mozilla, which `patches/0022` already
   turns off; Chrome's metainstaller carries an install ID made to correlate downloads with installs ([CU]). Sadim's
   window adds no network request: the page is a local file, its fonts, icons and mark are local, and it never calls
   the plugin's download functions. The ready screen says so: "The installer sends nothing and works without an
   internet connection." After that line a "Privacy policy" link opens the website's privacy page in the default
   browser (`ExecShell`, act `privacy`) only when pressed; SignPath Foundation asks for the policy during install.
4. **Per-user, no administrator rights.** Sadim already installs to `%LOCALAPPDATA%\Programs\Sadim` with every
   registry entry under `HKCU` and no elevation (`patches/0020`). The window shows "For you only, with no
   administrator rights needed" and never offers a machine-wide choice.
5. **Browsing data stays by default.** The uninstaller's confirm screen lists what goes (Sadim and its files,
   shortcuts) and what stays (browsing data at `%APPDATA%\SaqrTech\Sadim`, "Kept"). The box "Also delete my
   browsing data" starts unticked; ticked, the row says "Removed", a warning appears beside the box, and the button
   becomes the red "Remove and delete data". The silent child gets `/DeleteData` (`patches/0023`) only then.
6. **The title bar can follow the window.** On Windows 11 the window asks for a dark title bar in dark mode ([DT],
   attribute 20) and sets the caption colour to the band's (attribute 35, `0x00160D0D` dark, `0x00ECE2E3` light)
   ([DW]). On Windows 10 these calls fail quietly and the title bar stays the system's.
7. **Reduced motion and high contrast come from Windows.** `SPI_GETCLIENTAREAANIMATION` off gives the page the class
   `rm` (no transitions); `SPI_GETHIGHCONTRAST` on gives `hc`, which uses system colours only ([SP]).
8. **MSHTML is old.** The plugin hosts the Internet Explorer engine, so the page is ES5 with `-ms-` flexbox and
   `X-UA-Compatible: IE=edge`. Under Wine, which hosts Gecko instead, three more things failed and were changed:
   `function get()` is a syntax error in Wine's script engine (the helpers are `ask` and `perform`); an SVG in `<img>`
   is not drawn (the mark is inline SVG from `sadim-mark.js`); and a gradient `url(#id)` is not resolved (each path
   has `fill: url(#id) <last stop colour>`, the fallback [SV] defines).
9. **The self-extractor is what people see first.** Its icon is the file's icon in Explorer and its small window
   says "Extracting". `scripts/sadim-sfx.py` rewrites its resources only: Sadim's icon, Saqr Tech and Sadim in the
   file details, and its words in English or Arabic, laid out right to left for Arabic. Two things are in the
   program's code, not its resources, and stay: "Are you sure you want to cancel?" in English, and the progress in
   the title in Western digits.

## 4. Measured

- Download size, measured locally with the release's 7-Zip settings, against the same package with Firefox's
  installer: English +10,643 bytes. The Arabic package with the new installer is 4,921 bytes larger than the English
  one, the same order as before (Arabic strings). CI's `makensis` output is about 7% smaller than the local one, so
  only the difference is reported. Both stay under `BUDGET_EN_US` and `BUDGET_AR` in `build-windows.yml` by the last
  CI sizes; the CI build on this PR is the real check.
- The window's page, script, styles, icons, mark, two 6.6 KB Sora subsets and Mozilla's WebBrowser.dll ship once, in
  `uninstall\sadim\`, not inside both `setup.exe` and `helper.exe`.

## 5. Not verified

- Real Windows: MSHTML's rendering, the DWM title bar colours (Wine ignores them), SmartScreen, and the signed build.
- That `FINAL_TARGET_FILES` puts `uninstall\sadim\` in the package on CI (checked only in a local repackage).
- Shortcuts: Wine creates no NSIS shortcut, so the shortcut choices were checked only in the INI the window writes.
