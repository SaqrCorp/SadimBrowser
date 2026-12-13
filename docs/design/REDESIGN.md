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

## 9. Round 3: the address bar, "the Sadim field" (2026-12-12)

Owner decision: Sadim gets its own shapes and components where Firefox's do not serve it, starting with the address
bar. Research, with every source and date: `docs/research/urlbar.md`.

| Change | Why | Where |
| --- | --- | --- |
| The site button is Saqr Icons' sliders on a secure page and an open lock with "Not secure" in a capsule on one that is not | Only 11% read the lock right (Chromium, 2023); Firefox's shield with a check reads as "safe" (Mozilla Connect) | `urlbar.css` |
| The SShield button at the end of the field: SShield's mark (section 10) and the page's count, nothing at 0, "99+" above 99, "Off" / «متوقف» when SShield is off on the site or everywhere, hidden off the web. A click opens the site panel under it; right click hides the count or opens SShield's settings | SShield is Sadim's own; Brave's badge rules, and its users asked to hide the count | `features/SadimUrlbar.sys.mjs`, `urlbar.css`, `patches/0165` |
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
cutting "Change default search engine" at its width is fixed in section 10.

## 10. Round 3, follow-up: SShield's mark and the remove button (2026-12-12)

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

