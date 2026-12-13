# Sadim redesign, round 1 (2026-12-12)

The owner's request: Sadim looked like Firefox with a broken skin. Make it one product with Wasl's design rules, one
Wasl, no duplicate asks, a real first run and new tab, and a plan for features and earning. This file records what
round 1 changed, why, how it was checked, and what comes next.

## 1. Wasl's rules, mapped to Sadim

Source: SaqrCorp/Wasl `docs/UI_PRINCIPLES.md` and `.agents/memory/calm-chat-ui.md`. Sadim keeps its own accent
(violet, `--sadim-accent`) and faces (Sora, IBM Plex Sans Arabic); everything else follows Wasl.

| Wasl rule | Where it lands in Sadim |
| --- | --- |
| Surfaces apart by tone, not lines | New tab cards and switches are a tone off the page with no border (`homepage/lib/home.css`); the page panel lost its outline (`browser.css`); the first run has no card, line or shadow (`content.css`) |
| Pills for buttons and chips | Toolbar buttons, the URL bar, the new tab's gear, switches and engine button are pills (`tokens.css` `--button-border-radius: 999px`, `browser.css`, `home.css`) |
| Radius scale 8 / 12 / 24 / 28 | Tabs and menu rows 8, panels and menus 12, cards and first-run tiles 24 |
| One accent; primary buttons are ink | Primary buttons are ink on the page colour (`tokens.css`); violet marks only the chosen tile and focus |
| No glow, gradient, eyebrow or emoji | The new tab's dark radial halo is gone; the first run's gradient and scrim are gone |
| One decision per screen | The first run's combined language and tabs screen is now two screens (`settings/firstrun.json`); `tests/defaults` checks at most one choice per screen |
| Arabic body 17 px, line height 1.8 | First-run subtitle and tile labels in Arabic (`content.css`) |

## 2. Audit on the Linux beta (153.9.0.1b1) and what changed

| Finding | Change |
| --- | --- |
| Two Wasls: the built-in add-on and the chatbot sidebar, each with its own chat and sign-in | The add-on is no longer built (`patches/0041` and `patches/0155` removed, `scripts/apply.sh` no longer copies it). The one Wasl is the sidebar that loads the Wasl web app and signs in like the website (`patches/0003`, `browser.ml.chat.*`). Ctrl+Alt+X opens it, checked on the beta. `extensions/wasl/` stays in the tree, unbuilt |
| The default-browser dialog at every start, after the first run already asked | `browser.shell.checkDefaultBrowser` false; the first run's DEFAULT screen is the one ask |
| A fox promo in the app menu | Firefox's messaging off: `asrouter.userprefs.cfr.features`, `cfr.addons`, `messaging-system.rsexperimentloader.enabled` all false |
| New tab: a full-bleed photo, a dark halo behind the text, square chips | Default background is `plain`; default layout `focused` (search, clock, weather); the picture of the day stays one click away in the gear |
| Square menus, a 6 px URL bar | 12 px menus with 8 px rows, a pill URL bar (16 px when it opens) |
| The first run's last screen described the add-on ("reads a page only when you attach it") | Now: Wasl is in the sidebar, Ctrl+Alt+X, it sees only what you type to it, Sadim sends no usage data |
| The clock card cut its date ("Saturday, December...") when alone | A lone card grows to its longest line |

Checked by repacking the beta's `omni.ja` files with these sources and running a fresh profile in English and Arabic
under Xvfb. Menus draw square under Xvfb only: Firefox forces square menus when the window manager has no
transparency (`toolkit/themes/shared/popup.css`).

Not changed in round 1, and why:

- The Windows installer still shows Firefox's icon: `scripts/make-installers.sh` uses Mozilla's `7zSD.Win32.sfx`
  stub. The fix (rcedit under Wine) can only be checked by a paid CI build, so it waits for the next build PR.

## 3. Research: what other customised browsers do

Opened 2026-12-12 on each vendor's own site. Pictures are not copied into this repository (they are the vendors'
work); the links are.

| Browser | What stands out | Source |
| --- | --- | --- |
| Zen (Firefox based) | Vertical tabs, compact mode, split view, workspaces; the page as a rounded panel inside the frame | https://zen-browser.app/ |
| Floorp (Firefox based) | Panel sidebar for web panels, layout presets, its own new tab | https://floorp.app/ |
| Vivaldi (Chromium based) | First run as full-page screens with layout choice; one theme tints the whole window | https://vivaldi.com/ |
| Brave (Chromium based) | Own new tab with stats, its own search, a rewards and ads model | https://brave.com/ |

What Sadim takes from them, ranked by value against cost (no CI build needed unless marked):

1. A full-page first run, one decision per screen. Done in round 1.
2. Sadim's own new tab. Done in round 1 (plain by default).
3. One token layer for chrome and pages. Done (`tokens.css`).
4. The page as a rounded panel in a toned frame. Done ("Inset", `browser.css`).
5. Wasl as the one sidebar. Done in round 1.
6. Vertical tabs and a compact mode as presets. Vertical tabs exist (first run); compact mode next.
7. A command palette (`features/SadimQuickActions.sys.mjs` exists; polish next).
8. Hijri date and prayer times on the new tab, on by default in Arabic. Next; only shipped once shown working.
9. `about:sadim`: what Sadim changes and sends, in plain words. Next.
10. A branded installer (rcedit). Needs a build.
11. Workspaces. Later.

## 4. Earning

Options that fit Sadim's rules (no tracking, no selling data, Arabic first). None is live; each needs the owner's
decision and, where noted, a contract.

| Option | What it needs | Notes |
| --- | --- | --- |
| Search revenue through Nour | Nour's own ads or a search partner contract | The usual way browsers earn; Sadim's default engine is already Nour |
| A paid Wasl plan inside the sidebar | Wasl's plans (`docs/BUSINESS_PLAN.md` in SaqrCorp/Wasl), payments on | Bought on Wasl's website; the panel's account menu opens it (Open Wasl) |
| Sponsored new tab cards | Wasl's Spotlight rules: same card for everyone in a country and language, nothing about the user sent | Off by default until the owner decides |
| Donations and sponsors | A donation page on the website | Lowest effort |
| Affiliate search shortcuts | A partner programme per shop | Must be labelled |

## 5. Next PRs

1. Installer icon and `branding/sadim` icons (with the `build` label, one build).
2. Hijri date and prayer times on the new tab, Arabic default, with screenshots.
3. Command palette polish and `about:sadim`.

## 6. Round 2: no Firefox branding (2026-12-12)

The owner's request: "remove anything Firefox related and replace everything with a Sadim-branded, improved
version". Audited on the 153.9.0.1b1 beta's `omni.ja` files (English and Arabic), against the current `l10n/` and
`settings/prefs.js`. Mozilla stays named where Mozilla is the actor or in a legal notice (`trademarkInfo`, about:license,
about:rights, the quarantined sites and abuse reports, the certificate store, add-on policies, addons.mozilla.org), and
the user agent keeps "Firefox" (`patches/0010`).

Strings (`l10n/en-US` and `l10n/ar`): the About dialog's line with the Mozilla Foundation donation and "get involved"
links now says Sadim is open source under the MPL 2.0, with no link; the intercepted-connection error page no longer says
Sadim is "backed by the non-profit Mozilla"; the Alpenglow theme drops "Firefox" (Arabic «شفق»); the Recommended
badge says Mozilla recommends, not Firefox; the load error dialogs (`appstrings.properties`) say Sadim; about:policies
names Sadim Screenshots; the add-engine and no-proxy examples use Wikipedia and example.com; Mozilla's onboarding thanks
no longer say "backed by the Mozilla Foundation".

Turned off (`settings/prefs.js`, checked in `tests/defaults`): the about:protections card "Sadim Browser for Android and
iOS" (Firefox's app store links); the site panel's data breach card with Mozilla's fox and Mozilla Monitor's "Start free
scan", and its Settings switch; Monitor, Relay and VPN in the account menu; the unticked "Suggest Firefox Relay email
masks" in Settings (Relay is now unavailable, not only disabled); ASRouter's local and remote message sources, which
still showed the fox on the tab group and profile tips; and a backup's archive page now links to Sadim's
site, not firefox.com, on the release and beta channels.

Replaced in the build (`scripts/apply.sh`): the default bookmarks are Sadim's empty list (`settings/default-bookmarks.html`;
Firefox's put a "Mozilla Firefox" folder of Mozilla links in every new profile); the Firefox logo in a window (Settings,
Home), the Lockwise logo (about:protections) and the fox on an empty about:logins are the gradient mark. Hidden
(`browser.css`): Help's "Share ideas and feedback" (ideas.mozilla.org) and "Switching to a new device".

Left (`omni.ja` paths):

| Item | Where it shows | What it needs |
| --- | --- | --- |
| Help menu: Get Help (support.mozilla.org) and Report broken site (webcompat.com, since upload is off) | Help menu, the app menu's Help, the protections panel | Sadim's own help site first; Mozilla's help still describes these features |
| `content/browser/asrouter/assets/smiling-fox-icon.svg`, `fox-with-*.svg`, `activity-stream/data/content/assets/fox-doodle-*`, `br-*-fox-*.svg` | Mozilla's tips and onboarding; now unreachable with the message sources off | Nothing while the sources stay off |
| `skin/classic/browser/fxa/avatar-fox*.svg`, `preferences/mozilla-logo.svg`, `relay-logo.svg`, `monitor-logo.svg`, `vpn-logo.svg`, `content/browser/logos/{monitor,relay,vpn,send,fxa-logo}.svg`, `controlcenter/assets/fox-concern.svg`, `privatebrowsing/fox-tail.svg` | Hidden: accounts, More from Mozilla, the protections cards, the breach card and the Nova private page are off | Nothing while those stay off |
| `aboutRobots-icon.png`, about:mozilla, `global/content/ml/mozilla-logo.webp` | about:robots, about:mozilla, the model hub page | Mozilla's own pages; kept |
| DevTools: 16 lines in 6 files name Firefox (the Firefox Profiler, remote debugging) | DevTools | Left as Mozilla's tools |

Help and support links: every "Learn more" link and Help, Get Help go to `app.support.baseURL`
(`https://support.mozilla.org/1/firefox/%VERSION%/%OS%/%LOCALE%/`); Share ideas and feedback goes to
`app.feedback.baseURL` (`https://ideas.mozilla.org/`). about:protections has its own `browser.contentblocking.report.*.url`
links to support.mozilla.org, the location and VR permission prompts link to mozilla.org
(`browser.geolocation.warning.infoURL`, `browser.xr.warning.infoURL`, `browser.lna.warning.infoURL`), the deceptive site
page links to support.mozilla.org in its markup, and a backup's archive page links to the `firefox-backup` help article.
None is changed: Sadim has no help site yet `[CONFIRM]` with the owner. Fixed: `app.update.url.manual` pointed at
`/download/`, which the site does not have (404); it is now `/?lang=%LOCALE%#download`, and the bare site keeps the
fragment when it picks the language (`site/assets/route.js`).

## 7. Round 2: Wasl panel (2026-12-12)

Round 1 kept Firefox's chatbot sidebar as the one Wasl because the add-on could not pass Wasl's bot check. Round 2
reverses that: the built-in Wasl add-on is the one Wasl, and the chatbot sidebar is off.

| Change | Where |
| --- | --- |
| The add-on is built again; its sidebar button is the Wasl mark at 20 px | `patches/0041`, `patches/0155`, `scripts/apply.sh` ("Built-in add-ons") |
| The chatbot sidebar is off, with no provider, so there is no second Wasl entry | `settings/prefs.js` (`browser.ml.chat.enabled` false), `patches/0003` removed |
| Ctrl+Alt+W opens the panel. Ctrl+Alt+X stays Firefox's chatbot key even with the chatbot off (`viewGenaiChatSidebarKb` in `browser.xhtml`), so no add-on can take it | `extensions/wasl/extension/manifest.json` (`commands`) |
| Sign-in is one button, "Continue with Wasl": Wasl's website in a tab (Google or email, its own bot check), then back with a PKCE code. No password form, second factor or guest | `extensions/wasl/extension/lib/auth.js` |
| "Let Wasl browse": a per-chat switch, off by default; Wasl's app tools read the open tab at once and ask Run before opening, clicking, typing, scrolling or going back | `extensions/wasl/extension/lib/browse.js`, `lib/page.js`, `background.js` |
| The panel follows Wasl's rules: tonal surfaces, pills, 8/12/24/28 radii, gold accent, ink primary buttons, Arabic 17 px at 1.8, 44 px touch targets, reduced motion, light and dark | `extensions/wasl/extension/panel/` |

The first run's last screen names Ctrl+Alt+W and says Wasl sees a page only with browsing on
(`sadim-firstrun-ready-subtitle`). Wasl's side of the sign-in (`/connect`, `/api/auth/connect/token`) is being added
in SaqrCorp/Wasl (PR #206); until it is deployed the panel can sign in only to a gateway that has it.

## 8. Round 2: logo and header (2026-12-12)

The owner asked for the logo without its tile everywhere, tabs with no outline and a header of Sadim's own.

| Change | Where |
| --- | --- |
| The logo is the gradient mark alone on every surface: app and installer icons, the About dialog, the new tab, the tab icon, the menu button, the website. A lifted gradient (steel `#899CAF` to lilac `#A795C1`) on dark grounds; private windows use their own gradient. No tile ships; the owner's tiles stay in `brand/sadim/` as references | `scripts/make-branding-art.py`, `brand/sadim/`, `branding/sadim/`, `patches/0048`, `0152`, `0153`, `theme/toolkit/themes/shared/sadim/content.css`, `site/` |
| Header "Nebula": three tones, the tab strip on the frame (`#e3e2ec` / `#0d0d16`), the toolbar and the chosen tab on the deck one step lighter (`#f4f3f8` / `#1e1e2a`), the page. The chosen tab has no outline; its top corners are round (10 px) and its foot joins the toolbar, so the two read as one shape. Other tabs are the frame and take a half step of the deck under the pointer | `tokens.css` (`--sadim-deck`), `browser.css` |
| The address field is a pill in the frame's tone with no line at rest; focused, the page's tone and the steel line | `browser.css` |
| The menu button is the mark, where Firefox draws three lines | `browser.css` (`#PanelUI-menu-button`) |

This replaces rows I1, I3, I6 and I24 of `docs/design/IDENTITY.md` (noted there). Text keeps 4.5:1 on both tones
(`#14151b` on the frame 14.2:1, on the deck 16.5:1; muted 5.3:1 and 6.2:1), checked in `tests/identity`. Vertical tabs
keep round 1's look; only the horizontal strip joins the chosen tab to the toolbar.

## 9. Round 3: form controls and DevTools (2026-12-13)

The owner asked for native form controls and DevTools in Sadim's own look, light and dark, English and Arabic.
Research: `docs/research/form-controls.md` and `docs/research/devtools.md`. Two rules shaped every choice: a page's own
styles and its `accent-color` win, and nothing changes size, so no page reflows.

| Change | Where |
| --- | --- |
| Unstyled checkboxes, radios, buttons, fields, selects, range, progress and meter take Sadim's palette: muted face, white field, `#6f7682` border (ink when pressed), steel focus ring, Sadim's success, warning and danger for the meter. Buttons are pills, fields and selects 8 px, nothing rounder than half its height. Sizes, border widths and padding stay Firefox's; the system colours a page can read (ButtonFace, Field) keep Firefox's values. High contrast and forced colours keep the system's colours | `patches/0190` (`widget/Theme.cpp`) |
| The accent of an unstyled control and of focus rings is Sadim's violet (`#6c4f98`, lifted `#a795c1` in a dark scheme), with white or ink on it; on Windows too | `settings/prefs.js` (`ui.accentcolor`, `.dark` twins, `widget.non-native-theme.use-theme-accent`) |
| The chosen row of an unfocused list box or tree: Sadim's selected tint with ink text, where Firefox draws the system's grey (black in dark). A focused list box keeps the system's selection colour | `settings/prefs.js` (`ui.-moz-cellhighlight`, `ui.-moz_cellhighlighttext`) |
| Page scrollbars in Sadim's tones; the thumb 3:1 or more on its track, violet while dragged. A page's `scrollbar-color` wins | `settings/prefs.js` (`ui.themedScrollbar*`) |
| Date and time picker: raised surface, 8 px corners, violet chosen day, a light tint for today, muted weekends where Firefox uses red, a pill Clear button. Its sizes stay Firefox's, since `DateTimePickerPanel.sys.mjs` sizes the panel from them | `patches/0191`, `theme/toolkit/themes/shared/sadim/pickers.css`, `browser.css` (`#DateTimePickerPanel`) |
| Arabic weekday names in the date picker no longer run together: Arabic has no abbreviated names, so the picker showed full names that overflowed their columns; a locale like that now gets its short names («أربعاء») | `patches/0194` |
| DevTools, both its themes: Sadim's surfaces, violet for selection, toggles and badges, steel focus, 12 px text (Firefox 11 px), Sadim's pill buttons in the notification bar, and a sidebar tab strip that does not fit fades at its end where Firefox cut the last tab mid-word. Forced colours and high contrast keep DevTools' own values | `patches/0192`, `theme/devtools/client/themes/sadim/devtools.css` |
| DevTools tabs open as Inspector, Console, Network, Debugger | `settings/prefs.js` (`devtools.toolbox.tabsOrder`) |
| Clearer DevTools strings, en-US and ar: the Network panel's empty list, the Flexbox prompt, the console's multi-line notice; "Overlay Grid", the Network Initiator column and the Debugger's "Pause on debugger statement", untranslated in Mozilla's Arabic, get Arabic. `.properties` overlays now reach DevTools (`devtools/client/x` is `devtools/client/locales/en-US/x`), may add a key Mozilla's Arabic has not translated, and are checked by the rebase check | `l10n/*/devtools/`, `scripts/apply-l10n.py`, `scripts/rebase-check.py`; strings in `docs/research/devtools.md` section 3.5 |
| No access-key underline in a right-to-left interface: a line under one Arabic letter cuts the joined word. The key still works | `patches/0193` (`nsCSSFrameConstructor.cpp`), `tokens.css` (HTML `span.accesskey`) |

Contrast, checked in `tests/identity` (`FormControls`). Text needs 4.5:1, control borders, focus rings and the parts of
a control 3:1.

| Pair | Light | Dark |
| --- | --- | --- |
| Text on the button face | 16.17 | 11.97 |
| Text on a field | 18.22 | 13.29 |
| Border on the page | 4.58 | 4.62 |
| Border on the button face | 4.06 | 3.71 |
| Border on a field | 4.58 | 4.12 |
| Focus ring on the page | 7.18 | 6.23 |
| Focus ring on the button face | 6.38 | 5.00 |
| Accent on the page | 6.54 | 6.46 |
| Check mark or text on the accent | 6.54 | 6.69 |
| Text on an unfocused list box's chosen row | 15.32 | 9.74 |
| Scrollbar thumb on its track | 3.31 | 3.67 |
| Meter good, average, bad on its track | 4.15, 4.23, 5.12 | 7.39, 7.67, 5.07 |

The range and progress track is a light fill (1.28:1 on white); its `#6f7682` border carries the 3:1.

Layout. Every element's box was recorded on the controls test page (English and Arabic), httpbin.org/forms/post and
www.wikipedia.org, light and dark, on main's Linux build and on the same build with this round's CSS, strings and prefs
packed in. The controls page, httpbin and the Arabic Wikipedia page have the same page size and the same box for every
element (95, 43 and 1,162 elements). The English Wikipedia page differs between two runs of the unchanged build too (its
content changes from load to load), so it shows nothing either way. `Theme.cpp` (`patches/0190`) changes only paint and
`GetWidgetBorder` still returns the UA sheet's values, so it cannot move a box.

Not verified:

- The C++ patches (`0190`, `0193`) in a running build: the CI build was stopped before it finished, so the screenshots
  show the CSS, strings, prefs and `patches/0194` on main's build, not `Theme.cpp`'s palette and radii or the RTL access
  key change.
- Windows and macOS, where `widget.non-native-theme.use-theme-accent` and the system's high contrast differ from Linux.
- Rounded popup corners: under Xvfb with no compositor, popups (the select dropdown, the date picker) are square.
- Forced colours and `prefers-contrast` were checked by reading the rules, not on screen.
- The Arabic strings (`[CONFIRM]` native review). DevTools' Local Mode notice still names `https://firefox.localhost`,
  the address Firefox's feature uses.
