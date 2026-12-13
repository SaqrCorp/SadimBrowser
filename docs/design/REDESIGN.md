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

## 9. Round 3: the installer and uninstaller window (2026-12-13)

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
