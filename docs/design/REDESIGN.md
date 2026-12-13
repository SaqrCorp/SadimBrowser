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

## 9. Round 4: the browser's other surfaces and Arabic text (2026-12-13)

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
