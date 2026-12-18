# Sadim's features

Chrome code for the features Sadim adds to Firefox. `scripts/apply.sh` copies `moz.build`, `jar.mn` and the `.mjs`
files to `browser/components/sadimfeatures/` in the Firefox tree, and the Fluent files to
`browser/locales/en-US/browser/sadim/features.ftl` and `l10n-base/<locale>/browser/browser/sadim/features.ftl`.
Research, choices and what was deferred: internal unique-features notes.

| File | What it does |
| --- | --- |
| `SadimFeatures.sys.mjs` | Runs for every browser window at delayed startup (`patches/0090`): adds `features.ftl` as an optional Fluent resource, loads `chrome://browser/skin/sadim/features.css`, adds the F2 key (`key_sadimActions`) and Alt+Shift+L, which copies the page's address (`key_sadimCopyAddress`), and refreshes the actions |
| `SadimQuickActions.sys.mjs` | Sadim's address bar actions, added to Firefox's quick actions provider from `QuickActionsLoaderDefault.load()` (`patches/0090`); removes Firefox's help and Labs actions. "Copy this page's address" copies the address as Firefox's "Copy Clean Link" does (reader view's original page, Firefox's tracker list taken out while `privacy.query_stripping.strip_on_share.enabled` is on) and "Close tabs not opened for a week" closes this space's tabs unused for 7 days in one batch, keeping pinned, grouped, split, playing and current tabs; each says what it did in Firefox's confirmation hint, restyled in `theme/browser/themes/shared/sadim/notifications.css`. Why: `docs/research/browser-ui-2026-12.md` |
| `SadimActionsList.sys.mjs` | The list ">" and F2 open: the groups (Tabs, Page, Sadim, Settings) and their order, each group's heading, and each action's shortcut from its Firefox `<key>`; called by Firefox's actions-mode provider (`patches/0095`) |
| `SadimUrlbar.sys.mjs` | The address bar's own parts (round 3, internal redesign notes): the SShield button at the end of the field, SShield's own mark (`components/sadimshield/content/sshield-icon.svg`) with the page's count (none at 0, "99+" above 99, "Off" when SShield is off; right click hides the count, `sadim.urlbar.shieldCount`), which opens the site panel under it (`patches/0165`); the line under the list that says what Enter does; the default engine's mark on the first row (`--sadim-engine-icon`). Styles in `theme/browser/themes/shared/sadim/urlbar.css` |
| `SadimDates.sys.mjs` | Hijri date helpers and the publication date line in reader view (`patches/0091`); the Hijri date only with the preference on and the region in MENA. `FEATURES_FTL`, the optional Fluent resource every Sadim document adds |
| `SadimRegion.sys.mjs` | The region regional features follow (owner, 2026-12-18): the country the system's regional format names, or the one picked in Settings, Languages, Region (`sadim.region.choice`), never the connection or the interface language. `MENA` is the owner's list, the same in all three products: the Arab League, then Iran and Turkey, not Israel. At `browser-before-ui-startup` (`patches/0090`) and on a new choice it sets `sadim.region.mena` on the default branch, which every regional feature and its rows in Settings and on the new tab follow. In MENA the Hijri date and Franco-Arabic help are on by default, set on the default branch at each start, never in the profile; a value the person set wins, a policy lock keeps its own, and both prefs are sticky |
| `SadimLayout.sys.mjs` | Retype in Arabic and Retype in English: the Arabic (101) and US key maps, when to offer a change, and the context menu item `context-sadim-layout` on a text field, added to every window by `SadimFeatures.init`. `sadim.regional.layoutFix.enabled`, on by default (owner, 2026-12-13), in MENA only (owner, 2026-12-18) |
| `SadimLayoutChild.sys.mjs`, `SadimLayoutParent.sys.mjs` | The `SadimLayout` window actor: reads the field the menu opened on and replaces the text with the editor's `insertText`, so Undo restores it |
| `SadimReadLater.sys.mjs` | Read later: "Save page to read later" after "Save page as" in the page's context menu (`context-sadim-read-later`, added to every window by `SadimFeatures.init`), and the actions "Save this page to read later", "Remove this page from Read later" and "Open the Read later list". Saves the page's article to `<profile>/sadim-read-later/<sha256 of the address>.json` and a bookmark to it in the "Read later" folder of the Bookmarks menu (the folder's GUID in `sadim.readlater.folder`); removing the last bookmark to a page removes its file. Nothing is saved from a private window. `articleFor` gives Firefox's reader view the saved article (`patches/0097`). Each action says what it did in Firefox's confirmation hint (`showConfirmation` in `SadimQuickActions.sys.mjs`) |
| `SadimReadLaterChild.sys.mjs`, `SadimReadLaterParent.sys.mjs` | The `SadimReadLater` window actor, top page only: on request, the article reader view shows, or the page parsed by Firefox's reader parser (`ReaderMode.parseDocument`) |
| `SadimReadLaterRules.sys.mjs` | Read later's rules without the browser: which pages can be saved, the reader view address (`about:reader?url=`), the fields and limits kept of an article (`cleanArticle`), the file name |
| `SadimSaqrId.sys.mjs` | Saqr ID for the whole browser: the frame's side of the sign-in the Wasl add-on runs. The add-on's parent script attaches and reports the account's name and email (never the token); Settings and the first run ask it to sign in, sign out or open Saqr ID's sign-out page. A request from a private window is refused. The first run's request comes from the top window, where the button was clicked, and is refused too when that window is private. The first run's button sets `messaging-system-action.sadim.saqrid.signIn`, which it reads once and clears |
| `sadim-overview.mjs` | Settings, General: "Built into Sadim" (`sadimOverview`, under Saqr ID, `patches/0185`), one tile per feature Sadim adds with its state in a few words (SShield, VPN, the Private window with Tor, Wasl, search engine, tab layout, memory and energy savers, quick actions); each opens its section or the feature in one click. A tile's words never name keys (SadimBrowser #127, `docs/research/2026-12-18-settings-look.md`): the Tor, Wasl and quick actions tiles show theirs at the end of the state's line on hover and keyboard focus, and give them to screen readers as `aria-keyshortcuts` and a description (the `-keys` messages in `features.ftl`), read from the window's `<key>` through `ShortcutUtils.prettifyShortcut` when Settings draws the tile, so a key changed in about:keyboard or about:addons shows its new text the next time Settings opens. No Regional tile (owner, 2026-12-18); the Regional group stays in Settings, Languages |
| `sadim-saqrid.mjs` | Settings, General: the Saqr ID group (`sadimSaqrId`, first in General, `patches/0185`), imported by `sadim-overview.mjs`: the account's name and email, "Sign in with Saqr ID" (off in a private window, with the reason), "Sign out of Saqr ID", then an offer of Saqr ID's own sign-out page |
| `sadim-regional.mjs` | Settings, Languages: the Region group («المنطقة», group id `sadimRegion`), Automatic or a country, and the Regional group («إقليمي», group id `sadimRegional`), shown only in MENA, with Hijri dates, `sadim.regional.hijri.enabled`, and Retype in Arabic and English, `sadim.regional.layoutFix.enabled`; both on there by default (`patches/0093`). Other regional features join Regional with `sadim.regional.*` preferences; the digits switch joins Region |
| `moz.build`, `jar.mn` | Register the modules (`moz-src:///browser/components/sadimfeatures/`) and the Settings files |
| `locales/en-US/features.ftl`, `locales/ar/features.ftl` | Every string, English and Arabic; the Arabic word lists also carry the English words |
| `tests/` | Node unit tests for the parts that need no browser |

The styles and icons live with the theme: `theme/browser/themes/shared/sadim/features.css` (actions, split view),
`theme/toolkit/themes/shared/sadim/reader.css` (reader view) and `theme/browser/themes/shared/sadim/icons/`
(generated by `scripts/sync-icons.mjs`), registered by `patches/0091` and `patches/0094`.

## Hooks for other features

The Wasl actions appear only when the Wasl add-on puts its hook on the browser window:
`window.SadimWasl.run(action, window)`, with `action` one of `"summarise"`, `"translate"`, `"explain-selection"`,
`"ask-page"`. Translate and Explain work on a selection and show only when the page's top frame has selected text
(`pageHasSelection`, checked when the address bar gets focus and on F2); the full list (">" or F2) leaves out every
action that cannot run now. A whole page is translated by "Translate this page", which is Firefox Translations,
never Wasl.

The Tor window action runs the `Tools:SadimTorWindow` command (`patches/0061-sadim-tor-menu.patch`) and shows only
while it is enabled: `components/tor/modules/TorStartup.sys.mjs` disables it in a build without tor.

Saqr ID works the same way: the Wasl add-on's parent script (`extensions/wasl/extension/api/parent.js`) calls
`SadimSaqrId.attach()` when the add-on starts and `detach()` when it stops. With the add-on off, Settings shows the
browser signed out and its sign-in button off.

`SadimQuickActions.refresh()` runs for every new window. A feature that sets its hook later in a window's life
calls `SadimQuickActions.refresh()` itself. An action's `isVisible` checks for the hook on the top window, so a build
without the feature shows nothing broken.

## Retype in Arabic and English

Text typed with the wrong keyboard layout on ("lvpfh" for «مرحبا», «اثممخ» for "hello") is rewritten as if the other
layout had been on, from the page's context menu on a text field. The item shows the start of the result, for example
"Retype in Arabic: مرحبا", and appears only when there is something to change:

- With text selected, the selection; with nothing selected, the whole input or text area, or in an editable area such
  as a chat box, the run of text around the caret.
- Arabic to English for everyone, when every Arabic character comes from a key of the Arabic (101) layout (Persian
  and Urdu letters stop it) and, for unselected text, the result reads like English words.
- English to Arabic only for people who read Arabic (an Arabic interface, system region or page language) and, for
  unselected text, when a word holds a key that types an Arabic letter (a semicolon, a bracket, a backtick or a comma) or has three letters and no vowel.
- Never in a password field, and never in the address bar.
- Only while the region is in MENA, as a regional feature (`SadimRegion.sys.mjs`).

The key maps are Windows' and Linux's Arabic (101) layout; the Mac's Arabic layout places some letters elsewhere.
«لا» is one key (B) and also G then H; it becomes "gh" after i or u at the end of a word or before t (night, though),
"b" elsewhere. Nothing leaves the device.

## Read later

Pocket closed in July 2025 and Firefox has no reading list on the desktop since
(the competitor research of 2026-12-15). Read later keeps the article, not the page: the text, headings, links
and the addresses of its pictures, as reader view shows them, in one file on this device. No account and no server.

- Save: the page's context menu, or the action (">" or F2). On a reader view page, the article it shows is saved.
  Reader view's parser decides what the article is, so a page reader view cannot read (a home page, a search, an
  app) has nothing to save, and the hint says so.
- Read: the bookmark opens the reader view address, `about:reader?url=<page>`. Reader view asks its parent for a
  cached article first; `patches/0097` makes the parent ask `SadimReadLater.articleFor`, which reads the file for the
  address the reader view itself loaded. Reader view sanitizes it as it does any article. With a connection, the
  page's pictures load; without one, the text shows and the pictures do not.
- Remove: the action, or delete the bookmark anywhere (menu, sidebar, Library). The file goes once no bookmark opens
  the page.
- The list is a bookmarks folder, so it shows in the Bookmarks menu, the sidebar and the address bar's results, and a
  bookmark backup carries the list but not the saved text.

## Tests

```sh
TZ=America/Los_Angeles node --test 'features/tests/*.test.mjs'
```

`tests/shim.mjs` stands in for `ChromeUtils`, `Services` and `Localization`. Node 24's ICU is 78.3, the same as
Firefox ESR 153's. The tests are not run in CI yet.

## Known limits

- The list selects nothing until an arrow key is pressed, as Firefox's Actions mode does, so Enter right after typing
  runs nothing. Firefox's split view keys have no key assigned, so those rows show no shortcut.

- about:keyboard lists only the keys named in `browser/components/customkeys/CustomKeysParent.sys.mjs`, so F2 and
  Alt+Shift+L are not listed and cannot be changed there.
- A tab restored from the last session keeps its last access time, so the first "Close tabs not opened for a week"
  after a long break offers every tab not opened in that week. Ctrl+Shift+T reopens the batch, and when it holds
  more tabs than Ctrl+Shift+T can bring back (`browser.sessionstore.max_tabs_undo`, 25), Firefox asks first.
- Text selected inside a text field counts as a selection, but Wasl reads only the page's selection, so Wasl answers
  that nothing is selected.
- Read later: the folder keeps the name it was made with, in the interface's language at the time. A saved page holds
  the article only, without the page's pictures, so pictures need a connection. Saving needs reader view to find an
  article. A saved copy is not updated when the page changes; remove it and save it again for the new text.
- The sidebar history and Firefox View headings format dates with Fluent's `DATETIME()` in C++, and the Library's
  month folders come from `nsNavHistory::GetMonthName`; both stay Gregorian.
