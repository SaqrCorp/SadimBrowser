# Form controls: how browsers draw them, and Sadim's

Researched 2026-12-13 for docs/design/REDESIGN.md round 3.

## Scope

This note covers the built-in HTML form controls and the browser UI attached to them:
buttons, text inputs, textareas, checkboxes, radios, selects and their dropdown popups,
range, progress, meter, number spinners, date, time and color pickers, file input,
scrollbars, focus rings, validation bubbles and autocomplete popups.

It answers three questions:

1. Who draws each control in Firefox, Chrome, Edge and Safari (the operating system, the engine, or browser chrome)?
2. What can a page change (accent-color, color-scheme, appearance, forced colors)?
3. What Sadim changes, how, and why it does not break pages.

Source labels: `[Sn]` is an external source in the list at the end. "ESR source" means
Firefox ESR 153.9.0 source as read for Sadim, cited as file plus an approximate location.

## 1. Firefox: the non-native theme

### History

- Firefox used to ask the operating system (GTK, Win32 uxtheme, AppKit) to paint form
  controls in web content. On Linux this gave unreadable controls with dark GTK themes,
  and the control sizes leaked the toolkit to fingerprinting scripts. Bug 1411425
  ("Remove full-native theming for content (Linux NNT)") was filed on 2017-10-24 with
  those reasons and resolved FIXED on 2021-03-25 [S1].
- UX feedback on the new drawing was handled in bug 1640195 (resolved 2020-07-30) [S3].
  scrollbar-color support in the new theme was bug 1619425 (resolved 2021-03-25) [S4].
- Emilio Cobos Álvarez owned bug 1697053, "Let non-native theme ride to Beta and Release
  (in 89)", resolved 2021-03-25 [S2]. Firefox 89 shipped on 2021-06-01 [S5]. From then on
  the non-native theme ("NNT") is the default in content on all desktop platforms.
- Emilio's blog has no post about the non-native theme (checked the index on 2026-12-13).
  His post "Focus changes landing in Firefox 78" (2020-05-17) explains when Firefox shows
  focus outlines per platform and the `browser.display.show_focus_rings` pref [S6].

### How ESR 153 draws controls

- `widget/Theme.cpp` draws every unstyled control in content. `Document::ShouldAvoidNativeTheme`
  is true for content processes, so no content control reaches the OS theme
  (ESR source, widget/Theme.cpp and dom/base/Document.cpp).
- Metrics are fixed and do not depend on the platform:
  - checkbox and radio: 14px (`kCheckboxRadioSize`);
  - corner radii: checkbox 2px, text field 2px, button and menulist 4px, range track 3px,
    progress 3px, meter 6px (ESR source, widget/Theme.cpp, radius constants near the top).
- Borders come from `layout/style/res/forms.css` (for example `2px inset ButtonBorder`).
  `Theme::GetWidgetBorder` returns the UA border, so a painting change never changes layout
  (ESR source, widget/Theme.cpp, GetWidgetBorder).
- Colors (ESR source, widget/Theme.cpp and widget/ThemeColors.cpp):
  - buttons: `ComputeButtonColors` uses the system colors ButtonFace, MozButtonhoverface and
    MozButtonactiveface; borders use Buttonborder, MozButtonhoverborder and MozButtonactiveborder;
  - text fields: Field;
  - range track and thumb, progress track: hard-coded greys `#e9e9ed`, `#d0d0d7`,
    `#8f8f9d`, `#676774`, `#484851`;
  - meter: green `#00ab60` / `#056139`, yellow `#ffbd4f` / `#d2811e`, red `#e22850` / `#810220`.
- Accent (ESR source, widget/ThemeColors.h and widget/nsXPLookAndFeel.cpp):
  - default accent `sDefaultAccent` is `#0060df`;
  - a page's `accent-color` wins (`ThemeAccentColor`, `IsCustom`);
  - `ui.accentcolor` and `ui.accentcolortext` (and `.dark` variants) are read by
    `nsXPLookAndFeel::GetColorFromPref` before the system value;
  - `widget.non-native-theme.use-theme-accent` decides whether the system accent is used
    (on for GTK and macOS, off for Windows);
  - with resist fingerprinting on, stand-in colors replace system ones.
- Focus ring: `PaintAutoStyleOutline` paints a 2px accent ring and a 1px ring in the accent
  foreground color. In high contrast it uses SelectedItem and CanvasText
  (ESR source, widget/Theme.cpp, PaintAutoStyleOutline).
- Scrollbars: `ScrollbarDrawing::ComputeScrollbarThumbColor` reads the system colors
  ThemedScrollbar, ThemedScrollbarThumb, ThemedScrollbarThumbHover and
  ThemedScrollbarThumbActive. The `ui.themedScrollbar*` prefs override them. A page's
  `scrollbar-color` wins. Sizes come from the platform scrollbar style
  (`widget.non-native-theme.scrollbar.style` and the size prefs)
  (ESR source, widget/ScrollbarDrawing.cpp).
- File input: the `::file-selector-button` is a normal button, so it is drawn as a button.

### Popups that are browser chrome, not Theme.cpp

- Select dropdown: a parent-process `menupopup` `#ContentSelectDropdown`, styled by Firefox
  chrome CSS (ESR source, toolkit/themes/shared/global-shared.css).
- Date and time picker: `toolkit/content/datetimepicker.xhtml` with
  `toolkit/themes/shared/datetimeinputpickers.css`. It uses SelectedItem, Mark and a
  color-mix of FieldText; weekend days use `-moz-activehyperlinktext` (red in most themes).
  `DateTimePickerPanel` sets the panel size.
- Color picker: the native OS dialog, unless `dom.forms.html_color_picker.enabled`
  (Nightly only).
- Validation bubble: `#invalid-form-popup` (ESR source, browser/themes/shared/browser-shared.css).
- Autocomplete popup: browser/themes/shared/autocomplete.css.

## 2. Chrome and Edge: the 2019 to 2020 refresh

- Microsoft's Edge team wrote "Improving form controls in Microsoft Edge and Chromium". The
  original on blogs.windows.com is dated 2019-10-15 but did not load on 2026-12-13 (404 or
  403). A copy on Microsoft's company blog on Habr, published 2019-10-24, loads [S7]. Points:
  - Edge and the Chrome team worked together on the new controls;
  - goals were a modern look, touch friendliness and accessibility;
  - touch targets grew (time input, date, color, range);
  - they tested three focus indicators in user studies;
  - the new controls follow Windows High Contrast with no page work, and pages can adjust
    with `forced-color-adjust` and `prefers-contrast`.
- The Chromium Blog post "Updates to Form Controls and Focus" (2020-03-30, Rob Dodson) [S8]:
  - the changes were in Edge already, behind `chrome://flags/#form-controls-refresh` in
    Chrome 81, and rolled out in Chrome 83 on Windows, macOS, ChromeOS and Linux;
  - the old focus ring was a light single-color outline that could vanish on similar
    backgrounds; the new one is "a thick dark ring with a thin white outline";
  - ARIA role mappings were updated; Android followed later.
- "New in Chrome 83" (last updated 2020-05-19) repeats the form control update [S9].
- Chrome draws these controls itself, the same on every desktop OS. It does not ask the OS
  theme, which matches the Firefox approach.

### Customizable select (2025)

- "The `<select>` element can now be customized with CSS" (Adam Argyle, 2025-03-24) [S10]:
  from Chrome 135, `appearance: base-select` on the select and on `::picker(select)` puts the
  select in a "base" state. It changes the parser for select contents, exposes new parts and
  states, and gives a minimal look meant for customization. The picker is then part of the
  page, not a browser popup.
- MDN "Customizable select elements" (last modified 2026-08-13) marks the feature as Limited
  availability, not Baseline [S11].
- caniuse `appearance: base-select` (read 2026-12-13) [S12]: Chrome and Edge 135 and later,
  Safari 27 and later, Firefox 149 to 165 "Disabled by default". So in Sadim (ESR 153) a
  page that asks for base-select gets the classic select with the parent-process dropdown.
- MDN `appearance` (last modified 2026-10-07) lists `base-select` next to `none`, `auto`,
  `menulist-button` and `textfield` [S23].

## 3. Safari and WebKit

- WWDC21 "Design for Safari 15" (2021-06-11) [S13]: "For iOS and iPadOS 15, we've completely
  redesigned the form controls. They'll better match the overall experience and fit in much
  better with UIKit." It adds that author styles still apply. Safari 14.1 added date and time
  inputs on macOS with calendar and time controls.
- Safari 15 release notes (no date shown) list "Redesigned form controls in iOS." [S14].
- I found no WebKit blog post titled "Form controls in Safari 15" or "16". The Safari 16 beta
  post (2022-06-06) only mentions "fixes and improvements to form controls" and
  `showPicker()` [S25].
- "New WebKit Features in Safari 15.4" (2022-03-14) [S15]: accent-color applies to checkbox,
  radio, progress, select and text inputs with a datalist on macOS, iPadOS and iOS; on iPadOS
  and iOS also to range, button and `input type=button`.
- "An HTML Switch Control" (2024-02-28): `<input type=checkbox switch>` in Safari 17.4, with
  accent-color support [S16]. Sadim does not add a switch; what ESR 153 shows for the
  `switch` attribute is checked in the test pass.
- On macOS Safari follows the AppKit look and the system accent; on iOS and iPadOS 15 and
  later it follows UIKit. Exact radii are not stated in the sources and must be measured.

## 4. CSS a page can use

- `accent-color` [S17, S18, S19]:
  - web.dev "CSS accent-color" (2021-08-11): one line tints checkbox, radio, range and
    progress; browsers pick a contrasting foreground; Chrome 94 and Firefox 92 used
    different contrast algorithms; the browser does not change the color for dark themes;
  - MDN (last modified 2026-09-16): `auto` is a UA-chosen color "which should match the
    accent color of the platform, if any"; applies to checkbox, radio, range and progress;
  - caniuse (read 2026-12-13): Chrome and Edge 93 and later, Firefox 92 and later, Safari
    15.4 to 26.1 partial, 26.2 and later full.
- `color-scheme` (MDN, last modified 2026-07-21) [S22]: the UA changes the canvas color, the
  default colors of scrollbars and other interaction UI, form controls and other browser
  UI (for example spellcheck underlines). Pages must still use `prefers-color-scheme` for
  their own elements.
- `forced-colors` (MDN, last modified 2026-04-20) [S20]: when active, colors come from the
  system color keywords; `color`, `background-color`, `border-color`, `outline-color` and
  others lose author values at paint time; `box-shadow` becomes none, `color-scheme` becomes
  `light dark` and `scrollbar-color` becomes `auto`.
- `prefers-contrast` (MDN, last modified 2026-04-20, Baseline since May 2022) [S21].
- `prefers-reduced-motion` (MDN, last modified 2026-12-10) [S24].
- `appearance` (MDN, last modified 2026-10-07) [S23]: `none` drops the theme drawing.

## 5. Comparison

### Who draws each control

| Control | Firefox ESR 153 (and Sadim) | Chrome | Edge | Safari |
|---|---|---|---|---|
| Button, text input, textarea | Engine (widget/Theme.cpp) | Engine (2020 refresh) [S8] | Engine, same code as Chrome [S7] | Engine, AppKit look on macOS, UIKit look on iOS 15+ [S13] |
| Checkbox, radio | Engine, 14px | Engine [S8] | Engine [S7] | Engine, platform look [S13] |
| Select (closed) | Engine (menulist) | Engine; base-select from 135 [S10] | Same as Chrome | Engine; base-select from 27 [S12] |
| Select dropdown | Browser chrome popup (#ContentSelectDropdown) | Browser popup; in-page picker with base-select [S10] | Same as Chrome | System menu (not checked in a source) |
| Range, progress, meter | Engine, hard-coded colors | Engine [S7] | Engine [S7] | Engine, platform look |
| Number spinner | Engine | Engine | Engine | Engine |
| Date and time picker | Browser chrome panel (datetimepicker.xhtml) | Browser popup [S7] | Same as Chrome | Calendar and time controls on macOS since 14.1 [S13] |
| Color picker | OS dialog | Browser popup [S7] | Same as Chrome | Not checked in a source |
| File input | Button (`::file-selector-button`) | Button | Button | Button |
| Scrollbars | Engine (ScrollbarDrawing), platform style and size | Not checked in a source | Not checked in a source | Not checked in a source |
| Validation bubble | Browser chrome (#invalid-form-popup) | Browser UI | Browser UI | Browser UI |
| Autocomplete popup | Browser chrome (autocomplete.css) | Browser UI | Browser UI | Browser UI |

### Look and behavior

| Aspect | Firefox ESR 153 | Chrome | Edge | Safari |
|---|---|---|---|---|
| Default accent | `#0060df`; system accent on GTK and macOS only | Not stated in a source (measure) | Not stated in a source (measure) | Platform accent (`auto`) [S18] |
| accent-color | Yes, since 92 [S19] | Yes, since 93 [S19] | Yes, since 93 [S19] | Partial 15.4 to 26.1, full 26.2+ [S19] |
| Corner radius | Checkbox 2px, field 2px, button and select 4px, range 3px, progress 3px, meter 6px | Not stated in a source (measure) | Same as Chrome | Platform; not stated in a source |
| Focus ring | 2px accent + 1px accent foreground; SelectedItem and CanvasText in high contrast | Thick dark ring with thin white outline (2020) [S8] | Same, chosen by user study [S7] | Platform focus ring |
| Dark scheme | Yes, via color-scheme | Yes, via color-scheme [S22] | Yes, via color-scheme [S22] | Yes, via color-scheme; iOS 15 controls built for Dark Mode [S13] |
| Forced colors | Yes, system colors | Yes [S7] | Yes [S7] | Not checked in a source |

"Measure" items go into the test pass below. They are not guessed here.

## 6. What Sadim does

Order of preference: prefs first, CSS next, patch last. A pref is the smallest change and
survives rebases. CSS is next because it stays in Sadim's theme folder. A C++ patch is used
only when a pref would change what pages can read.

### 6.1 Prefs (settings/prefs.js, around lines 571 to 590)

- `ui.accentcolor` `#6c4f98`, `ui.accentcolortext` `#ffffff` (6.5:1).
- `ui.accentcolor.dark` `#a795c1`, `ui.accentcolortext.dark` `#14151b` (6.7:1).
- `widget.non-native-theme.use-theme-accent` true, so Windows also takes the Sadim accent
  instead of Firefox's `#0060df` (Firefox turns this off on Windows).
- Scrollbars, light: `ui.themedScrollbar` `#f4f3f8`, thumb `#858497` (3.3:1 on the track),
  hover `#6f6e82`, active `#6c4f98`.
- Scrollbars, dark: `#1e1e2a`, thumb `#76758a` (3.7:1), hover `#8f8ea2`, active `#a795c1`.
- A DevTools tab order pref (not a form control, listed for completeness).

Reason: these prefs feed `nsXPLookAndFeel` before the system, so every accent and scrollbar
use in content and chrome follows them, and a page's `accent-color` and `scrollbar-color`
still win.

### 6.2 CSS: date and time picker

- `theme/toolkit/themes/shared/sadim/pickers.css`, imported at the top of
  `datetimeinputpickers.css` by patches/0191-sadim-date-time-pickers.patch.
- 8px corners, Sadim surfaces, violet selection, steel focus, a pill clear button.
- Weekend days use muted text instead of red (`-moz-activehyperlinktext`). Red next to a
  form field reads as an error.
- Sizes are unchanged because `DateTimePickerPanel` sizes the panel from its own numbers.

### 6.3 Patch: widget/Theme.cpp (patches/0190-sadim-form-controls.patch)

Why a patch and not prefs: the system colors a page can read (ButtonFace, Field,
ButtonBorder) must keep Firefox's values. Setting `ui.buttonface` and friends would change
what pages compute for `background: ButtonFace` and could make Sadim easier to tell apart
from Firefox.
The greys and radii are hard-coded in Theme.cpp, so no pref reaches them.

What it paints, only for controls the page left unstyled:

| Part | Light | Dark |
|---|---|---|
| Button face, hover, active | `#f1f1f5`, `#dfdfe4`, `#d2d2d7` | `#2a2b30` (face) |
| Field | `#ffffff` | `#222328` |
| Border | `#6f7682` (4.6:1 on white) | `#7d8390` (4.1:1 on `#222328`) |
| Border hover, active | `#535b68`, `#14151b` | |
| Range and progress track | `#e3e2ec` | |
| Focus ring | steel `#3a5a7a` (7.2:1 on white) with a white halo | `#899caf` (6.2:1 on `#18191c`) with halo `#18191c` |
| Meter good, warning, bad | `#0f7b47`, `#b54708`, `#b42318` (5.3, 5.4, 6.6:1 on white) | `#32d583`, `#fdb022`, `#f97066` |

Shapes:

- range thumb: the accent, no shadow;
- buttons: a pill, radius half the height, capped at 20px;
- fields and selects: 8px, capped at half the height;
- checkbox: 4px;
- spinner buttons: transparent at rest.

Guards:

- high contrast and forced colors: Firefox's drawing, unchanged;
- author CSS: any `appearance` change or border change makes `IsWidgetStyled` true, and the
  theme does not draw, as in Firefox;
- `accent-color` from the page still wins;
- the focus ring uses steel only when the page set no `accent-color`; with one it uses the
  page's color like Firefox;
- no size, border or padding change, so no reflow and no layout difference from Firefox.

Note: the steel ring with a light halo follows the same idea as Chrome's 2020 ring (dark
ring, thin white outline) [S8]: it stays visible on light and dark backgrounds.

### 6.4 Patch: access keys in RTL (patches/0193-rtl-no-accesskey-underline.patch)

In an RTL interface (Arabic) no letter is underlined for access keys. An underline under
one Arabic letter cuts through the joined word and reads as a mark of its own. The key
still works. The change is in `layout/base/nsCSSFrameConstructor.cpp`.

### 6.5 Not changed

- Select dropdown, validation bubble and autocomplete: chrome CSS; they pick up the accent
  through the prefs.
- Color picker: OS dialog.
- Indeterminate progress animation: Firefox's own, unchanged.
- Scrollbar sizes and style: Firefox's platform defaults.

## 7. Rules that bind

1. Never break pages. Anything a page styles is the page's.
2. Author CSS wins: `appearance: none` or any border or background change turns off theme
   drawing (`IsWidgetStyled`).
3. `accent-color` wins over the Sadim accent and the steel focus ring.
4. `scrollbar-color` wins over the `ui.themedScrollbar*` prefs.
5. Metrics unchanged: no change to sizes, borders, padding or radius-driven layout.
   A page measured in Firefox measures the same in Sadim.
6. System colors a page can read keep Firefox's values.
7. `prefers-color-scheme` and `color-scheme`: light and dark palettes both exist; a page
   with `color-scheme: dark` gets the dark set.
8. `forced-colors` and high contrast: Firefox's drawing with system colors, no Sadim colors.
9. `prefers-reduced-motion`: Sadim adds no animation. The indeterminate progress animation
   is Firefox's own and is left as it is.
10. Contrast: borders at least 3:1 against their background, text pairs at least 4.5:1.

## 8. Test method

Local test page (one HTML file, kept out of the tree) with every control:

- button, submit, reset, `input type=button`, file input;
- text, password, search, email, url, tel, number (spinner), textarea;
- checkbox (checked, unchecked, indeterminate), radio, `checkbox switch`;
- select (single, multiple, size, optgroup, disabled options), a select with
  `appearance: base-select`;
- range, progress (value and indeterminate), meter (low, optimum, high);
- date, time, datetime-local, month, week, color;
- a `required` field for the validation bubble, a form with autocomplete history, a datalist;
- disabled and read-only states of each;
- variants: `accent-color: hotpink`, `appearance: none`, a custom border, `color-scheme: dark`,
  `scrollbar-color`, long overflow for scrollbars.

Check on each:

- light and dark (OS setting and `color-scheme`);
- English (LTR) and Arabic (RTL) interface;
- Windows High Contrast and `ui.useAccessibilityTheme`, forced colors;
- reduced motion on;
- keyboard focus with Tab, and mouse focus;
- 100%, 150% and 200% zoom;
- layout: compare element boxes (getBoundingClientRect) with stock Firefox ESR 153.9.0; they
  must match.
- Measure Chrome, Edge and Safari radii, default accent and focus ring on the same page to fill
  the "measure" cells in section 5.

Real sites: a login form (accounts.google.com), a search box (duckduckgo.com), a long form
with selects and dates (an airline or government booking form), GitHub settings (many
checkboxes and selects), Wikipedia (search, scrollbars), an Arabic site with forms
(for example a bank or ministry login page), and a site using `accent-color` or
base-select. Compare screenshots with stock Firefox.

## Sources

All read 2026-12-13. Each URL loaded on that date.

- [S1] Mozilla Bugzilla, bug 1411425, "[meta] [gtk] [fission] Remove full-native theming for content (Linux NNT)". Opened 2017-10-24, resolved 2021-03-25, last changed 2022-07-08. https://bugzilla.mozilla.org/show_bug.cgi?id=1411425
- [S2] Mozilla Bugzilla, bug 1697053, "Let non-native theme ride to Beta and Release (in 89)", assignee Emilio Cobos Álvarez. Opened 2021-03-08, resolved 2021-03-25, last changed 2025-12-13. https://bugzilla.mozilla.org/show_bug.cgi?id=1697053
- [S3] Mozilla Bugzilla, bug 1640195, "Address UX feedback for non-native widget styling". Opened 2020-05-22, resolved 2020-07-30. https://bugzilla.mozilla.org/show_bug.cgi?id=1640195
- [S4] Mozilla Bugzilla, bug 1619425, "Make sure scrollbar-color works with the non-native theme". Opened 2020-03-02, resolved 2021-03-25. https://bugzilla.mozilla.org/show_bug.cgi?id=1619425
- [S5] Mozilla, Firefox 89.0 release notes. Released 2021-06-01. https://www.firefox.com/en-US/firefox/89.0/releasenotes/
- [S6] Emilio Cobos Álvarez, "Focus changes landing in Firefox 78". 2020-05-17. https://crisal.io/words/2020/05/17/focus-changes.html
- [S7] Microsoft Edge team, "Improving form controls in Microsoft Edge and Chromium", copy on Microsoft's Habr company blog. Published 2019-10-24 (original on blogs.windows.com dated 2019-10-15, did not load). https://habr.com/en/companies/microsoft/articles/472226/
- [S8] Chromium Blog, "Updates to Form Controls and Focus", Rob Dodson. 2020-03-30. https://blog.chromium.org/2020/03/updates-to-form-controls-and-focus.html
- [S9] Chrome for Developers, "New in Chrome 83". Last updated 2020-05-19. https://developer.chrome.com/blog/new-in-chrome-83
- [S10] Chrome for Developers, "The `<select>` element can now be customized with CSS", Adam Argyle. 2025-03-24. https://developer.chrome.com/blog/a-customizable-select
- [S11] MDN, "Customizable select elements". Last modified 2026-08-13. https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select
- [S12] caniuse, "CSS property: appearance: base-select". No date shown. https://caniuse.com/mdn-css_properties_appearance_base-select
- [S13] Apple, WWDC21 "Design for Safari 15". 2021-06-11. https://developer.apple.com/videos/play/wwdc2021/10029/
- [S14] Apple, "Safari 15 Release Notes". No date shown. https://developer.apple.com/documentation/safari-release-notes/safari-15-release-notes
- [S15] WebKit blog, "New WebKit Features in Safari 15.4". 2022-03-14, modified 2022-03-17. https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/
- [S16] WebKit blog, "An HTML Switch Control", Anne van Kesteren and Jon Davis. 2024-02-28, modified 2024-03-08. https://webkit.org/blog/15054/an-html-switch-control/
- [S17] web.dev, "CSS accent-color", Adam Argyle and Joey Arhar. 2021-08-11. https://web.dev/articles/accent-color
- [S18] MDN, "accent-color". Last modified 2026-09-16. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/accent-color
- [S19] caniuse, "CSS property: accent-color". No date shown. https://caniuse.com/mdn-css_properties_accent-color
- [S20] MDN, "forced-colors". Last modified 2026-04-20. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/forced-colors
- [S21] MDN, "prefers-contrast". Last modified 2026-04-20. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-contrast
- [S22] MDN, "color-scheme". Last modified 2026-07-21. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme
- [S23] MDN, "appearance". Last modified 2026-10-07. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/appearance
- [S24] MDN, "prefers-reduced-motion". Last modified 2026-12-10. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion
- [S25] WebKit blog, "News from WWDC22: WebKit Features in Safari 16 Beta". 2022-06-06, modified 2022-07-25. https://webkit.org/blog/12824/
