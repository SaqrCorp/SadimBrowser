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
| One accent; primary buttons are ink | Primary buttons were ink; since 2026-12-13 they are steel, the mark's other colour (owner; `tokens.css` `--sadim-primary`). Violet marks only the chosen tile, links and progress |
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

## 9. Round 3: first-run welcome (2026-12-12)

The owner asked for a welcome that is Sadim's own: one decision per screen, every step skippable, nothing ticked for
the user, import (with Arc), the tab layout, the default asked once, SShield and Wasl named plainly, and the last
step landing on the new tab. The research behind each choice, with sources, is `docs/research/welcome.md`.

| Screen | Shown when | What it does |
| --- | --- | --- |
| Language | No language chosen yet | Arabic or English; the choice switches the interface at once (`patches/0024`) |
| Import | Firefox's embedded wizard is on | Firefox's import wizard, which lists Arc beside other browsers (`arcimport/`); Arc brings spaces, pinned tabs and tab groups |
| Tabs | Always | At the top (the default) or in a sidebar with spaces; the choice applies at once |
| SShield | SShield is on | Standard (the default) or Strict (`sadim.shield.level`, allowed by `patches/0024`) |
| Default browser | Sadim is not the default | Make default or Not now, equal weight; the line says Sadim will not ask again (`browser.shell.checkDefaultBrowser` stays false) |
| Ready | Always | Four things with the one way to reach each: Wasl (Ctrl+Alt+W), Nour, a private window with Tor (Alt+Shift+N; Cmd+Option+N on macOS), Actions (F2). Start browsing lands on the new tab; Open Wasl opens the Wasl sidebar there |

Every screen but the last has Skip (the next step) and Skip setup (top corner, straight to the new tab). There are no
checkboxes. The two single choices start on what a fresh profile already has, so Continue changes nothing the user
did not pick. `tests/defaults` (`FirstRunWelcome`) checks all of this, that every string exists in both languages,
and that the Tor line matches the key in `patches/0061`.

The look ("the trail"):

| Element | Shape |
| --- | --- |
| Page | The Nebula header turned into a page: the ground in the frame tone, the step on one panel in the page tone at 24 px (round 1 had no panel; a tone, not a card). No shadow, line or gradient |
| Steps | Short strokes slanted like the mark's foot stroke: steel for done, violet for the step on screen, hollow for steps to come, so state reads by shape as well as colour. Mirrored right to left |
| Mark | 48 px, never mirrored (Firefox mirrors its logo in right-to-left) |
| Tab layouts | Two drawings in the Nebula tones (`settings/firstrun-art/`), inlined as data addresses by `scripts/apply.sh`; the sidebar drawing mirrors right to left |
| Ready rows | Saqr Icons (`wasl`, `search`, `globe-lock`, `keyboard`, the last added to `scripts/sync-icons.mjs`) in the accent on its tint, in two columns, one on a narrow window |
| Motion | None: Firefox redraws each step and `browser.aboutwelcome.transitions` stays off |

Deliberate exception: inside Import, Firefox's wizard ticks the data types (for Arc: bookmarks and spaces) once the
user has picked a browser. It is not a consent and nothing moves until the user presses Import,
so it stays; unticking is one click per type.

How it was checked: a Linux test build of this branch's sources, walked in English and Arabic, light and dark, every
screen screenshotted (the PR has them). On the build: the Arc importer read a fixture profile (28 bookmarks, 5 spaces,
7 pinned tabs, 7 tabs in 3 tab groups); picking the sidebar switched the window to vertical tabs with spaces; Strict
set `sadim.shield.level` to `strict`; Start browsing landed on `about:home` with "Search with Nour"; Open Wasl opened
the Wasl sidebar; Ctrl+Alt+W toggled it; F2 opened Actions; the Tor key in the build is Alt+Shift+N (the first draft
said Ctrl+Alt+N, which is the macOS chord). Not checked here: the Tor window itself (no network in the sandbox to
start tor), Set default on a desktop, Windows and macOS, and Arc on a real Arc profile.
## 10. Round 3: the address bar, "the Sadim field" (2026-12-12)

Owner decision: Sadim gets its own shapes and components where Firefox's do not serve it, starting with the address
bar. Research, with every source and date: `docs/research/urlbar.md`.

| Change | Why | Where |
| --- | --- | --- |
| The site button is Saqr Icons' sliders on a secure page and an open lock with "Not secure" in a capsule on one that is not | Only 11% read the lock right (Chromium, 2023); Firefox's shield with a check reads as "safe" (Mozilla Connect) | `urlbar.css` |
| The SShield button at the end of the field: SShield's mark (section 11) and the page's count, nothing at 0, "99+" above 99, "Off" / «متوقف» when SShield is off on the site or everywhere, hidden off the web. A click opens the site panel under it; right click hides the count or opens SShield's settings | SShield is Sadim's own; Brave's badge rules, and its users asked to hide the count | `features/SadimUrlbar.sys.mjs`, `urlbar.css`, `patches/0165` |
| The list: each favicon in a 28 px tile (8 px round), a glyph before the host for history (clock), bookmark (star) and open tab (window), the host muted, no dash between title and host, group labels named for their content at full contrast | Titles lead, hosts support (NN/g, Chromium guidelines); no dash anywhere in Sadim | `urlbar.css`, `l10n/*/browser/browser/browser.ftl` |
| The first row shows the default engine's mark (Nour's by default) when it searches | Firefox shows a magnifier there; the mark says where the words go | `SadimUrlbar.sys.mjs` (`--sadim-engine-icon`) |
| The Enter line under the list: what Enter does with the chosen row ("Search with Nour", "Open example.com", "Go to the open tab", "Run the action"), Alt+Enter for a new tab, and ">" or F2 for the actions | People press Enter on a completion they did not mean; the actions were hard to find | `SadimUrlbar.sys.mjs`, `urlbar.css` |
| The field opens in place, without Firefox's scale animation; under the pointer at rest it takes the hover tone | A bar that jumps on open; a control should look like one before it is clicked | `urlbar.css` |
| Words: "History, bookmarks and tabs", "Actions", "Go to open tab", "Not secure"; Arabic «ابحث في نور أو اكتب عنوانًا» | Labels say what is there; sentence case; Arabic in Sadim's own voice | `l10n/` overlays |

How it was checked, on the Linux test build 153.9.0.1a0 repacked with these files, under Xvfb with openbox, in English
and Arabic, light and dark: the count on a news page (8 requests stopped, matching SShield's record: 3 ads, 5
trackers), 0 on example.com, Off after pausing SShield on the site; the site panel opening under the button; the
menu; the results list with search, open tab, history and bookmark rows; F2 pressed as a real key opening the actions
list; "Ask Wasl about this page" from that list opening Wasl in the sidebar; "Open a new Tor window" starting the
separate Tor instance (its profile was created; the Tor network itself was not reached in the sandbox). Contrast,
measured from the tokens: the count 12.9:1 (light) and 14.3:1 (dark) on its capsule, "Off" 5.34:1 and 8.58:1, hosts
and group labels 6.85:1 and 7.80:1, keys 14.2:1 and 16.4:1. Motion: one 150 ms colour change on the button, none with
reduced motion. Unit tests: `features/tests/urlbar.test.mjs`.

Not done in this round: the list that opens when the empty field is clicked (top sites) still shows. The engine menu
cutting "Change default search engine" at its width is fixed in section 11.

## 11. Round 3, follow-up: SShield's mark and the remove button (2026-12-12)

Owner request: the address bar uses SShield's own branding, and a past search can be removed from history with an
"x".

| Change | Why | Where |
| --- | --- | --- |
| The SShield button and the site panel's SShield heading show SShield's gold mark, copied unchanged from SaqrCorp/SShield-Extended `brand/sshield-icon.svg` at `5ece7f2`. It replaces Saqr Icons' shield and, when SShield is off, the struck shield: the mark may not be struck or greyed, so "Off" / «متوقف» carries that state | SShield is its own Saqr Tech product with its own mark; SShield's `TRADEMARK.md` says the logo files are used as they are. The owner's request overrides the "Sadim's colours only" rule for this mark, as for Wasl's (`docs/ICON-LICENSES.md`, "SShield's mark") | `components/sadimshield/content/sshield-icon.svg`, `jar.mn`, `panel.js`, `panel.css`, `urlbar.css`, `tests/identity/test_identity.py` |
| In light the mark sits on a 22 px ink disc (`--sadim-text`), the mark itself 16 px; in dark it stands alone | Measured: the gold is 1.44:1 on the light field, 1.68:1 on the deck, 1.85:1 on the page and 1.31:1 on the count's capsule, under the 3:1 a control's icon needs. On the ink it is 9.85:1, and the disc is 14.19:1 on the light field. In dark the gold is 10.45:1 on the field, 8.91:1 on the deck, 9.5:1 on the page, 9.15:1 on the capsule. SShield's own light logo pairs the same gold with ink | `urlbar.css`, `panel.css` |
| A visible "x" at the inline end of every past search and visited page row in the list. It removes the search from search history or the page from browsing history, and the row goes while the list stays open. Shift+Delete and "Remove from history" in the row's menu still work. Not on bookmarks, open tabs, Nour's suggestions, actions or the first row. Named "Remove from search history" / «إزالة من سجل البحث» and "Remove from history" / «إزالة من سجل التصفح»; it mirrors in Arabic | Firefox's way (the row menu under the pointer, or Shift+Delete) is hidden; Chrome's address bar has a remove button on history suggestions | `patches/0166`, `urlbar.css`, Saqr Icons' `x`, `features/locales/*/features.ftl` |

Owner's standing rules of 2026-12-13 (no emoji as icons, no Firefox-styled item left, Arabic never overlapping,
clipped or crowded), checked on the address bar's surfaces in English and Arabic:

| Found | Fixed | Where |
| --- | --- | --- |
| The actions list (">" or F2) showed half a row at its bottom edge, in both languages: its height left out each row's 1px gutter border | The height ends on a row's edge (seven rows and two headings), the gutter a whole 1px | `features.css` |
| The engine menu underlined access keys on Arabic letters (and on Latin engine names in Arabic) and cut "Change default search engine" / «تغيير محرك البحث الافتراضي» with "..." | No access keys in Arabic (`dropAccessKeys` in `SadimUrlbar.sys.mjs`); long items wrap onto a second line, at line height 1.7 in Arabic | `SadimUrlbar.sys.mjs`, `features.css` |
| The SShield button's menu was plain: no icon | Saqr Icons' gear before "SShield settings" | `SadimUrlbar.sys.mjs`, `urlbar.css` |
| The private window badge at the end of the toolbar (vertical tabs, the Tor window) was Firefox's purple disc with a white mask, read as an emoji | Saqr Icons' mask in the text colour | `scripts/sync-icons.mjs`, `urlbar.css` |

No emoji in any file this work touches (strings, scripts, styles). The "x" reuses Firefox's code: it is one more row button with the menu's own `dismiss` command, so the provider that
made the row removes the entry (form history, recent searches, Places, input history). Saqr Icons' struck shield,
which only the button used, is gone from `theme/`.

## 12. Round 3: new tab (2026-12-12)

The owner asked for four blocks at the top of the new tab, two columns of two: the greeting (with the name when one
is known) over the time, date and weather, and two blocks of Sadim's own protection that a person can act on, not a
copy of Brave's counters. Research, sources and the ranking of new tab elements: `docs/research/newtab.md`.

| Change | Why | Where |
| --- | --- | --- |
| Four cards at the top, two columns of 400 px: greeting over the day at the inline end, SShield over "Today on your sites" at the inline start. In Arabic the grid mirrors, so the greeting is at the top left and SShield at the top right. Below 736 px wide, one column with the greeting first | The owner's layout; Wasl's surface (a tone, no line, 24 px radius) | `homepage/lib/home.css` (`.sadim-top`), `SadimHome.mjs` |
| The clock and weather cards under the search box are gone, with their blur | Wasl has no glass; the day now sits under the greeting | `home.css`, `docs/design/IDENTITY.md` section 5 |
| SShield block: state in words with its icon (on, off, no lists, lists out of date, last check failed), level and the lists' date, one ink pill when a state needs something (Turn on, Check for updates), Settings, and the sites where SShield is off with how long and Turn back on | Control restores trust (Bemmann 2022, Herder 2020); 69% turn a blocker off per site and need an easy undo (Nisenoff 2023); list age is otherwise invisible | `SadimHomeProtection.mjs` (`shieldState`, `SHIELD_ACTION`, `sortExceptions`), `SadimHomeFeed.sys.mjs` (`case "shield"`) |
| "Today on your sites": SShield's stops today by kind, the three sites with the most, seven days as bars, Firefox's other tracking protection this week, Full report | Categories over counts (Schaub 2016); a time frame, no lifetime total (NN/g); personal views change intent (Weinshel 2019) | `SadimHomeProtection.mjs` (ledger, `protectionView`), profile file `sadim-home-protection.json` |
| No time saved or data saved | Brave's own figure is count times 50 ms, which Brave calls naive; derived numbers cost trust (Herder 2020) | `homepage/tests/protection.test.mjs` fails on those words |
| Firefox's trackers row is left out while SShield works | On ESR 153 `STATE_REPLACED_TRACKING_CONTENT` is recorded as trackers (Bug 2035421), so the row holds SShield's own blocks; and it counts per origin, not per request | `trackingCounts` |
| The greeting takes an optional name, typed in Customize, kept on the device (`sadim.home.name`) | The owner's brief; Momentum's greeting is the one place a name shows | `SadimHomeRules.mjs` (`isName`, `cleanName`), `settings/prefs.js` |
| The gear moved to the bottom inline start, the panel rises from it | The top is the four blocks' alone | `home.css` |
| Nova's two empty grid rows above the search box are skipped | Firefox keeps them for side widgets Sadim leaves off; with them the search box fell below a laptop's first screen | `home.css` |
| Protection is on by default (`sadim.home.stats`); Shortcuts, News and the regional rows stay off | The owner's brief; feeds are disliked, defaults are what most people see | `settings/prefs.js` |

What the new tab surfaces, and what it leaves to the sidebar and menu:

- On the page: SShield (state, the one action, per-site exceptions, Settings, the report), Nour (search and the engine
  button), the regional rows (Hijri date, prayer times and qibla, off by default, in Customize).
- Not on the page: Wasl (sidebar, `Ctrl+Alt+W`) and the Tor window (menu, `Ctrl+Alt+N`). A new tab is a way to get
  somewhere; a launcher for every feature is the cognitive load Chromium's own design asks to avoid.

How it was checked: `node --test homepage/tests/*.test.mjs`, `tests/identity`, `scripts/check-patches.py`; then the
test build of main (95d68e5) with this branch's `homepage/` and strings packed into its `omni.ja`, under Xvfb with
Marionette, English and Arabic, light and dark. Real sites were opened so SShield counted real requests; SShield was
turned off on two sites through its own `pauseSite`. On that build: Turn back on removed the site's permission; Turn on
set `sadim.shield.enabled`; Check for updates ran SShield's check; Full report opened `about:protections`; SShield
settings opened Settings, Privacy; a typed name reached the greeting.
## 13. Round 3: Settings and the built-in pages in Sadim's own shapes (2026-12-12)

The owner asked for Settings and the other built-in pages redesigned in Sadim's own style, with Sadim's main features
in view and one click away. The owner decided Sadim gets its own shapes here, not Firefox's with Sadim's colours.

What changed (`patches/0185-sadim-settings-pages.patch`, `theme/browser/themes/shared/sadim/settings.css`,
`theme/toolkit/themes/shared/sadim/pages.css`, `features/sadim-overview.mjs`):

| Change | Why | Where |
| --- | --- | --- |
| Three tones, as Wasl's panels: the canvas (the rail and the space round the cards), the cards one step lighter, rows and tiles a half step off the card. No outlines; the only lines are hairlines between rows of one list and the control line round a field | Firefox drew a line round every card and box, so a page of twenty settings was twenty frames | `settings.css` |
| The rail in three groups: everyday (General, Home and startup, Search, Tabs and browsing, Appearance), protection (SShield, Privacy and security, VPN, Passwords and autofill, Permissions and data), the rest (Downloads, Languages, Accessibility). SShield is its own section, out of Privacy | Edge and Chrome group the rail; SShield was a group halfway down Privacy, two scrolls from the rail | `patches/0185` (`preferences.xhtml`, `preferences.js`) |
| The chosen section is a solid violet pill (`--sadim-accent`) with its words in `--sadim-on-accent`; hover is a step of tone. This supersedes IDENTITY row I21 (the 1 px line round the selection fill) in Settings and about:addons | One solid shape says where you are; the line round a tint was a second mark for one state | `settings.css`, `pages.css`, `docs/design/IDENTITY.md` |
| "Built into Sadim", the first card of General: nine tiles, each with its state now and one click to it. SShield (on or off, Standard or Strict), VPN, Private window with Tor, Wasl (opens the sidebar; Ctrl+Alt+W), Search engine (the default's name, Nour), Tab layout, Memory and energy savers, Regional (Hijri dates, prayer times, digits), Quick actions (opens F2's list). Tor and Wasl tiles show only where the feature exists | Edge's landing panel of common settings; Opera's Easy setup; the owner's "visible and one click away" | `features/sadim-overview.mjs`, `features/locales/*/features.ftl` |
| Find in Settings is a 44 px pill on the card tone; a found setting has the steel focus line round its card | The research's first mistake to avoid: a found setting with no marker | `settings.css` |
| The visual pickers (tab layout, appearance) have no line at rest; the chosen one takes the accent tint and a 2 px accent line, as the first run's tiles | Matches the first run, so the same choice looks the same in both places | `settings.css` |
| about:addons: Settings' rail and pill, a pill search, cards with no line, a turned-off add-on drawn at full strength (its switch says it is off) | 60% opacity took a turned-off add-on's name under 4.5:1 | `pages.css` |
| about:protections, about:logins, about:downloads, about:sadim-tor: the same canvas and card tones and 20 px cards | Brave brought History, Bookmarks and Downloads to its Settings design so the pages read as one product | `pages.css` |
| Error pages (connection, certificate): the error is one card, 24 px round, at most 640 px wide, on the canvas; Firefox's fox illustration is off (`browser.netError.illustration.enabled`) | The fox is Firefox's; a card keeps the error and its buttons together | `content.css`, `settings/prefs.js` |
| Two of Firefox's strings on these pages lose their dash: the system theme is "System theme (automatic)" «سمة النظام (تلقائية)», and a download's size, site and time are parted by a middle dot | Sadim's words use no dashes; the dot is what Sadim's other lists use | `l10n/*/browser/browser/appExtensionFields.ftl`, `l10n/*/browser/chrome/browser/downloads/downloads.properties` |
| Icons: the three Settings icons Sadim draws itself and the new feature icons come from Saqr Icons (`scripts/sync-icons.mjs`, pinned) | Saqr Icons only | `theme/browser/themes/shared/preferences/`, `theme/browser/themes/shared/sadim/icons/` |

The site panel's "SShield settings" and `tests/shield/smoke.py` now open `openPreferences("sadimShield")`; the old
`privacy-sadimShield` address had no other caller.

Every rule sits under `@media not ((forced-colors) or (prefers-contrast))` and `:not([lwtheme])`, so high contrast and
user themes keep Firefox's look. Logical properties only, so the pages mirror in Arabic. The round adds no motion of its own: hover
is a change of tone, and under reduced motion every change is instant.

Sources: `docs/research/settings-pages.md` (40 sources; the ones that shaped this round: Firefox 152's Settings
redesign [1][2], Edge's grouped rail and landing panel [17], Brave's built-in pages on its Settings tokens [9], the
macOS search problems [22][25][26], Microsoft's settings guidelines [29][30], NN/g on toggles [32]).

How it was checked: on the Linux build of origin/main with this round's files repacked into its `omni.ja` files,
English and Arabic, light and dark, each item framed and put on a 2x2 board in the pull request. Each tile was clicked
and opened its place (SShield's section, the Wasl sidebar, the Tor window, the address bar's quick actions). Contrast in
`tests/identity` (`SettingsPages`): body and muted text 4.5:1 or more on the canvas, card, row and row hover in both
schemes; the pill's words 4.5:1 or more on it and the pill 3:1 or more against the canvas; the pages share Settings'
tones.
## 14. Round 3: error pages, menus, About, notifications and Arabic (2026-12-13)

The owner asked for three surfaces to be redesigned in full and set three rules for every surface this round touches:
no emoji as an icon or decoration (A); no Firefox-styled item left on a touched surface (B); Arabic that never
overlaps, clips or crowds, with a line of about 1.6 to 1.8 of the drawn letter, no access key underline on an Arabic
letter and Latin runs isolated (C).

| Change | Where |
| --- | --- |
| Error pages and the VPN kill-switch page: one card with the plain mark, Sadim's wording, steel primary and lined pill buttons (row I31) | `theme/toolkit/themes/shared/sadim/content.css`, `l10n/*/toolkit/toolkit/neterror/` |
| Context menus: Sadim's surface and rows, Saqr Icons on the common items in one column, Saqr checks and chevrons, no Arabic access key underline, 36 px Arabic rows (row I30) | `tokens.css`, `browser.css`, `scripts/sync-icons.mjs` |
| About window: mark and live wordmark, one column, the strip at the bottom, Sadim's links, translated edition (row I33) | `branding/sadim/content/aboutDialog.css`, `l10n/*/browser/browser/aboutDialog.ftl`, `patches/0172` |
| Notification bars, permission panels, prompts and the private badge (row I32); the Tor window's language question opens in its tab | `theme/browser/themes/shared/sadim/notifications.css`, `patches/0063` |
| Arabic text in Firefox's pages at line height 2.2, 1.7 of Plex Arabic's drawn size | `content.css` (`:root:dir(rtl) body`) |
| The address bar's actions list ends on a whole row; a middle dot, not an em dash, between a result and its action | `features/SadimActionsList.sys.mjs`, `features.css` |

Captured on a packed Linux build in English and Arabic, light and dark; the grids are in SaqrCorp/SadimBrowser#42.

Owner decisions on round 3 (2026-12-13): primary buttons are steel everywhere (`--sadim-primary`, also on #41's pages); the About window shows the version without "esr" (`patches/0172`); Arabic About buttons without access key underlines are approved; Retype in Arabic and English is on by default.
## 15. Round 3: the installer and uninstaller window (2026-12-13)

The owner asked for Sadim's own installer and uninstaller, one window in Sadim's style, with no Firefox icon left
in the chain. The research, its sources and what was measured are in `docs/research/installer.md`.

**What changed.** Firefox's full installer is a self-extractor and then a wizard of eight pages and a progress page
drawn by NSIS's Modern UI, with Firefox's header and watermark pictures; its uninstaller is four pages. Both are now
one window, the size of the stub installer's (Mozilla's `nsisui.exe` dialog), one screen at a time (`packaging/windows/installer/`, `patches/0026`):

| Program | Screens |
| --- | --- |
| Installer | Ready (what, where, shortcuts; Install or Options), Options (folder, shortcuts, default browser, open when done), Installing (bar and three steps), Done, and the problems: Close Sadim to continue, Not enough space, This folder cannot be used, Not installed (with Details folded) |
| Uninstaller | Confirm (what goes, what stays, the delete box), Removing, Done (where the data is kept, or that it is deleted), Not fully removed |

| Part | Rule |
| --- | --- |
| Band | 52 px on the frame tone (`#e3e2ec` / `#0d0d16`) with the gradient mark (inline SVG, `sadim-mark.js` from `scripts/make-branding-art.py`) and the name; on Windows 11 the title bar takes the same tone (DWM attributes 20 and 35) |
| Body | The deck tone (`#f4f3f8` / `#1e1e2a`); one title, at most one lead line |
| Rows | One raised card (white / `#2a2a38`), radius 12, rows of 44 px apart by space and a Saqr Icons outline icon, no lines; a tag at the row's end ("Kept", "Removed") |
| Buttons | Pills. The primary is steel (`#3a5a7a` with white text on light, `#899caf` with `#14151b` on dark), as on every Sadim page (owner, 2026-12-13); the secondary is text; red (`#b42318` / `#f97066`) only for "Remove and delete data". Confirm buttons repeat the verb |
| Checkboxes | 20 px with a 2 px border, radius 5, violet when ticked; the label is the click target |
| Progress | An 8 px bar in violet on the frame tone, the percent in the reading language's digits, and the steps as a list (a ring, then the success colour with a check) |
| Problems | What happened and what to do in two lines, an icon in the danger colour, Try again; the exit code and the log path folded under Details |
| Type | Sora 400 and 600 (6.6 KB subsets of Basic Latin) for English; IBM Plex Sans Arabic from the package for Arabic, 16 px at 1.7, titles 26 px |
| Motion | 150 ms for hover, 200 ms for screens, the bar and the chevron, on `cubic-bezier(0.2, 0, 0, 1)`; none when Windows' "Show animations" is off |
| Focus | A 2 px ring in steel (`#3a5a7a` / `#899caf`) with a 2 px gap in the body's tone; Gecko's dotted inner ring removed |
| Arabic | Right to left from the installer's language, every string written in Arabic, masculine imperatives, «جارٍ …» while working, Arabic-Indic digits; paths stay left to right on the reading side |
| High contrast | System colours only (`Window`, `WindowText`, `Highlight`, `ButtonFace`), borders on every surface |

The self-extractor's small window that comes first now has Sadim's icon, "Saqr Tech" and "Sadim" in its file
details, and its words in the installer's language (`scripts/sadim-sfx.py`). `setup.exe` and `helper.exe` carry
Sadim's icon (`branding/sadim/setup.ico`). The icon sheet in the PR compares the extracted icons before and after.

**Why.** One window says what will happen before anything happens, and the same screen shows the result. The old
wizard asked the same things over eight pages with Firefox's art. The window does no installing itself: it runs
Mozilla's own silent install (`/S /INI=`) or uninstall with the user's choices, so what is installed is unchanged.
Deleting browsing data stays opt-in, and only then is anything red.

**How it was checked.** Real runs under Wine 9 on Xvfb, of installers built from ESR 153.9.0 with these patches:
every screen in English and Arabic, light and dark; the self-extractor into the window; a silent install and
uninstall with and without deleting data; Sadim held open (`hold.exe` keeps `sadim.exe` open) for the in-use
screen; a silent child stopped by hand for the failure screen. Wine draws the page with Gecko, not MSHTML, and
ignores the DWM title bar colours. The contrast pairs below use WCAG 2.2's formula; text needs 4.5:1, borders and
bars 3:1.

| Pair | Light | Ratio | Dark | Ratio |
| --- | --- | --- | --- | --- |
| Text on deck | `#14151b` on `#f4f3f8` | 16.5 | `#ececee` on `#1e1e2a` | 14.0 |
| Text on card | `#14151b` on `#ffffff` | 18.2 | `#ececee` on `#2a2a38` | 12.0 |
| Text on band | `#14151b` on `#e3e2ec` | 14.2 | `#ececee` on `#0d0d16` | 16.4 |
| Muted on deck | `#535b68` on `#f4f3f8` | 6.2 | `#a8adb6` on `#1e1e2a` | 7.3 |
| Muted on card | `#535b68` on `#ffffff` | 6.9 | `#a8adb6` on `#2a2a38` | 6.3 |
| Link on deck | `#6c4f98` on `#f4f3f8` | 5.9 | `#a795c1` on `#1e1e2a` | 6.1 |
| Danger text on deck | `#b42318` on `#f4f3f8` | 6.0 | `#f97066` on `#1e1e2a` | 5.9 |
| Danger text on card | `#b42318` on `#ffffff` | 6.6 | `#f97066` on `#2a2a38` | 5.1 |
| Primary button | `#ffffff` on `#3a5a7a` | 7.18 | `#14151b` on `#899caf` | 6.45 |
| Primary button, hover | `#ffffff` on `#324d69` | 8.75 | `#14151b` on `#9aaaba` | 7.66 |
| Primary button, pressed | `#ffffff` on `#2b435a` | 10.23 | `#14151b` on `#a8b6c4` | 8.81 |
| Primary button against the deck | `#3a5a7a` on `#f4f3f8` | 6.51 | `#899caf` on `#1e1e2a` | 5.84 |
| Danger button | `#ffffff` on `#b42318` | 6.6 | `#14151b` on `#f97066` | 6.5 |
| Danger button, hover | `#ffffff` on `#941d14` | 8.6 | `#14151b` on `#fa8b83` | 7.9 |
| Text button, hover | `#14151b` on `#e3e2ec` | 14.2 | `#ececee` on `#33334a` | 10.4 |
| Focus ring on deck | `#3a5a7a` on `#f4f3f8` | 6.5 | `#899caf` on `#1e1e2a` | 5.8 |
| Checkbox border on card | `#6f7682` on `#ffffff` | 4.6 | `#7d8390` on `#2a2a38` | 3.7 |
| Ticked checkbox on card | `#6c4f98` on `#ffffff` | 6.5 | `#a795c1` on `#2a2a38` | 5.2 |
| Progress bar on track | `#6c4f98` on `#e3e2ec` | 5.1 | `#a795c1` on `#0d0d16` | 7.1 |
| Finished step on deck | `#0f7b47` on `#f4f3f8` | 4.8 | `#32d583` on `#1e1e2a` | 8.6 |

`#2a2a38` (the dark card), `#33334a` and the four hover shades are steps between the palette's tones, not new
colours. No Saqr gold is used.

**Left.** The self-extractor's "Are you sure you want to cancel?" is in its code and stays English, and its title
shows the percent in Western digits. Real Windows (MSHTML and the title bar colours) is checked only by the CI
build and a person on Windows.
## 16. Round 3: form controls and DevTools (2026-12-13)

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
## 17. Round 4: the browser's other surfaces and Arabic text (2026-12-13)

The surfaces outside the toolbar, the tabs and Firefox's pages still looked like Firefox or like the system's
toolkit. They now follow section 1: tone, not lines; pills; 8, 12, 24 and 28 px radii; no gradient, glow or coloured
stripe. Primary buttons on these surfaces (dialogs in a window or a tab, the address bar's prompts, the notification
bars, the extensions panel's "Discover extensions", the screenshots buttons) are steel, not ink (owner, 2026-12-13). One file, `theme/toolkit/themes/shared/sadim/surfaces.css`, loads after `tokens.css` in every window that
loads `global.css` (`patches/0186-sadim-surfaces.patch`); every colour sits behind the guard that keeps a user theme and
high contrast on Firefox's look.

| Surface | Before | Now | Where |
| --- | --- | --- | --- |
| Notification bars (page and window) | A violet, pink and orange gradient stripe, a shadow, a line, blue and yellow icons, 4 px inset | The raised tone, no stripe, shadow or line, 12 px radius, muted icon (red when critical), the 8 px inset | `surfaces.css` |
| Prompts on the address bar | The system's caption font; the checkbox's words faded with the box | Sadim's face and size; muted words, a whole box. Saqr Icons for every permission, the add-on states and media | `surfaces.css`, `scripts/sync-icons.mjs` |
| Find bar | A system line above, a square field with a line, yellow match flash | On the deck with no line; a pill field in the frame's tone, the page's tone and the steel line when focused; a red tint for no match, a violet one for the flash; round buttons | `surfaces.css` |
| Extensions panel, empty | Mozilla's coloured picture and "Level up your browsing with extensions" | Saqr Icons' puzzle in the muted colour; "No extensions yet", «لا توجد امتدادات بعد» | `surfaces.css`, `l10n/*/browser/browser/unifiedExtensions.ftl` |
| Screenshots buttons | The pill radius made the two tall buttons circles; Firefox's icons | 12 px buttons in a 24 px card; Saqr Icons at 32 px | `surfaces.css`, `scripts/sync-icons.mjs` |
| Dialog in its own window | The system's grey, native buttons, a blue checkbox, a stock question icon | The raised tone; pill buttons with the default in steel (`theme/toolkit/themes/shared/sadim/dialog.css`, linked by `dialog.js`); a violet checkbox; Saqr Icons | `surfaces.css`, `dialog.css` |
| Page Info | A coloured picture sprite, the system's selection blue, native radios, checkboxes and buttons, dotted lines between permissions | Saqr Icons, the accent's tint for the chosen section, Sadim's controls and pills, rows told apart by space | `surfaces.css` |
| Library and Page Info lists | The system's selection blue with a yellow focus line | The accent's tint, the text colour, a steel focus line | `surfaces.css` |
| Picture-in-picture | A black gradient under the controls, black icons on white corner buttons, Firefox's icons | A flat scrim, round buttons, white icons on dark discs, Saqr Icons | `surfaces.css`, `scripts/sync-icons.mjs` |
| Private window mark | Mozilla's purple badge | Saqr Icons' mask in the toolbar's text colour | `scripts/sync-icons.mjs`, `surfaces.css` |
| about:processes | Emoji as icons: a gear heading the actions column, an hourglass before a frozen process | Settings' icon and Saqr Icons' hourglass | `content.css` |

Emoji are never icons. `tests/identity/test_emoji.py` fails on an emoji or pictograph in anything Sadim ships (the
macOS key glyphs ⌘, ⌃ and ⌥ are not icons and pass; the Arc importer reads emoji to map them and is the one exception),
and checks that the three Firefox strings that draw the menu as a symbol character have overlays in both languages.

### Arabic text

IBM Plex Sans Arabic is scaled to 130% with its ascent and descent cut to Sora's (`tokens.css`, IDENTITY.md section 7),
so rows keep their height. At Firefox's `line-height: normal`, two wrapped Arabic lines then touch or overlap: the
letters reach past the line box. Found on the Linux test build in Arabic: a prompt inside the tab, a prompt on the
address bar (the add-on and permission prompts), the empty extensions panel, notification bars that wrap, and the
screenshots buttons' two-line labels. Wrapped chrome text in Arabic now has 1.6, the height Sadim's pages already use
(`content.css`); single-line text keeps its height. This rule is outside the colour guard, since the overlap is the same
in high contrast. `tests/identity/arabic_layout.py` checks a built browser: it fails when wrapped Arabic text is under
1.5 times its size, or a box that hides its overflow cuts a line off.

Mozilla's Arabic word for a tab, «لسان», was left in its `.properties` strings (Page Info's "Switch to this tab"
permission, the slow tab bar, the new tab button's tooltip). `scripts/apply-l10n.py` now converts those files to «تبويب»
too, and `scripts/rebase-check.py` checks them for unknown forms.

### Contrast

Light and dark, from `tokens.css`; checked in `tests/identity/test_surfaces.py`. Text needs 4.5:1, controls and focus
lines 3:1.

| Pair | Light | Dark | Needs |
| --- | --- | --- | --- |
| Text on the raised tone (bars, prompts, dialogs) | 18.22 | 13.29 | 4.5 |
| Text on the deck (find bar, Page Info's switch) | 16.50 | 13.97 | 4.5 |
| Text on the frame (the find field) | 14.19 | 16.39 | 4.5 |
| Muted text on the raised tone (checkbox words, icons) | 6.85 | 6.96 | 4.5 |
| Muted text on the frame | 5.34 | 8.58 | 4.5 |
| Text on the chosen tint over the page (Library, Page Info) | 15.32 | 11.10 | 4.5 |
| Text on the find field's no-match tint | 13.93 | 11.76 | 4.5 |
| Text on the find field's flash tint | 13.58 | 10.63 | 4.5 |
| Text on a tonal button | 16.17 | 11.97 | 4.5 |
| Words on the steel primary button (rest, hover, pressed; lowest) | 7.18 | 6.45 | 4.5 |
| The steel primary button on the raised tone | 7.18 | 5.55 | 3 |
| A checkbox's edge on the raised tone | 4.58 | 4.12 | 3 |
| A checked box (violet) on the raised tone | 6.54 | 5.76 | 3 |
| The check on violet | 6.54 | 6.69 | 3 |
| The steel focus line on the raised tone, page, deck and frame (lowest) | 5.59 | 5.55 | 3 |
| A critical bar's icon on the raised tone | 6.57 | 5.63 | 3 |
| Picture-in-picture: text on its tooltip, white icons on the scrim, the focus line on the scrim | 13.29, 16.94, 7.08 | same | 4.5, 4.5, 3 |

Not changed here: the Tor window, its page, toolbar indicator, Settings section and language prompt (their own work);
access key underlines in Arabic (the form controls work, `patches/0193`); the new tab's topic emoji (the new tab work);
the private new tab's purple tab icon; the app menu's "New private window with Tor" row, cut short in Arabic (the Tor
work).
## 18. Round 4: the Private window with Tor (2026-12-13)

The Tor window had a page of status text and a badge. Round 4 makes it one button to connect, with the rest of
Tor in a toolbar button and panel that read like Sadim's own. The research, every preference and the leak test
are in `docs/research/tor-window.md`; this section covers what the user sees. Section 9 is PR #41's round 3.

| Change | Where |
| --- | --- |
| `about:sadim-tor` is one card: Connect, a progress bar, then the state in plain words. When tor stalls for 30 seconds the card says Tor seems to be blocked and offers "Try a bridge" (obfs4, then Snowflake, then meek); with the Settings box ticked it tries them itself | `components/tor/content/aboutSadimTor.*`, `TorProcess.sys.mjs` |
| A toolbar button before the address field: Tor, Connecting, Not connected or Onion site, in the toolbar's own colours. Its panel shows the site's circuit (this device, entry or bridge, middle, exit, the site), New circuit for this site and New identity with a confirm in place | `TorIndicator.sys.mjs`, `tor-window.css` |
| Security level (Standard, Safer, Safest) and automatic bridges in Settings, beside the bridge choice | `TorPreferences.sys.mjs` |
| Not connected and blocked are notices, never in the danger colour (Wasl rule 11) | `aboutSadimTor.css`, `tor-window.css` |
| An onion address in a normal window opens a page with one button that opens it in a Tor window; ".onion available" opens a site's onion address only when pressed | `TorStartup.sys.mjs` |
| English and Arabic carry the same 131 messages; Arabic is written for Arabic readers and lays out right to left | `components/tor/locales/` |

Contrast, checked in `tests/identity` (`TorWindowPage`), light / dark:

| Pair | Light | Dark | Needs |
| --- | --- | --- | --- |
| Text on the canvas | `#14151b` on `#f4f3f8`, 16.5:1 | `#ececee` on `#131319`, 15.7:1 | 4.5:1 |
| Text on a card | `#14151b` on `#ffffff`, 18.2:1 | `#ececee` on `#1e1e2a`, 14.0:1 | 4.5:1 |
| Muted text on a card | `#535b68` on `#ffffff`, 6.9:1 | `#a8adb6` on `#1e1e2a`, 7.3:1 | 4.5:1 |
| Muted text on a row | `#535b68` on `#f6f5fa`, 6.3:1 | `#a8adb6` on `#262634`, 6.6:1 | 4.5:1 |
| Steel state mark on a row | `#3a5a7a` on `#f6f5fa`, 6.6:1 | `#899caf` on `#262634`, 5.3:1 | 3:1 |
| Connected mark on a row | `#0f7b47` on `#f6f5fa`, 4.9:1 | `#32d583` on `#262634`, 7.8:1 | 3:1 |
| Violet progress on its track | `#6c4f98` on `#d9d7e3`, 4.6:1 | `#a795c1` on `#3a3a4a`, 4.1:1 | 3:1 |

The panel sits on Sadim's raised tone (`#ffffff` / `#222328`) with rows in the page's row tone; its muted text
reads 6.9:1 and 7.0:1 on the raised tone, and the row numbers above hold. The icons are Saqr Icons already in the bundle;
no Tor or Firefox artwork is used.
