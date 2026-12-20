# Glossary

Two vocabularies meet in this repository: Sadim's own names, and the words Gecko and Mozilla use. If a term in a
comment or a commit is not here, it is probably in `docs/DESIGN.md` (interface words) or `docs/SHIELD.md` (the
blocker's own vocabulary).

## Sadim's names

| Name | What it is | Where |
| --- | --- | --- |
| **Sadim**, سديم | The browser. Saqr Tech's. A nebula: the name is the point, not a word for "browser" | this repository |
| **Saqr Tech** | The company that makes it | `docs/HANDOVER.md` |
| **Saqr ID** | The one account, for Wasl and Saqr Tech's sites. Never signs in on its own in a private or Tor window | `features/SadimSaqrId.sys.mjs` |
| **SShield** | The content blocker built into the browser: ads, trackers, fingerprinting, lookalike domains | `components/sadimshield/`, `docs/SHIELD.md` |
| **Wasl**, وصل | The sidebar panel. "The one Wasl": a single built-in add-on, not a family of integrations | `extensions/wasl/` |
| **Nour** | The default search engine and its suggestions | `search/nour.json` |
| **The mark** | Sadim's gradient logo, the one shape all the art is drawn from | `brand/sadim/` |
| **Saqr Icons** | The icon set every interface icon comes from | `docs/ICON-LICENSES.md` |
| **Tabs**, **spaces**, **tab groups** | Three ways to organise the same windows: a strip, named spaces with their own tabs, and groups inside a space | `tabs/` |
| **Focus mode** | The reading-first layout: the page, the toolbar, nothing else | `tabs/SadimFocus.sys.mjs` |
| **Panels** | The sidebar's panes and their motion | `tabs/SadimPanels.sys.mjs` |
| **Read later** | Saves the article, not the address | `features/SadimReadLater*.mjs` |
| **Quick actions** | The address bar's actions (`@` modes and the list) | `features/SadimQuickActions.sys.mjs`, `features/SadimActionsList.sys.mjs` |
| **Arabizi**, franco-arabic | Arabic written in Latin letters and digits (3, 7, 2). The address bar reads it | `international/browser/components/urlbar/sadim/` |
| **Hijri dates** | The Islamic calendar, a switch in Settings, off by default | `features/SadimDates.sys.mjs` |
| **Region** / **Regional** | The country Sadim assumes, and the settings that follow it | `features/SadimRegion.sys.mjs`, `international/` |
| **Memory saver**, **energy saver**, **data saver** | Three performance switches, one component | `components/sadimperformance/` |
| **Home feed** | The new tab's cards: greeting, weather, prayer times, shortcuts | `homepage/lib/` |
| **Sponsored shortcut** | The one paid placement, in the new tab, with rules about where it may not appear | `sponsored/` |
| **Arc import** | Bringing a person's Arc profile, spaces and pinned tabs across | `arcimport/` |
| **Tor window** | The private window routed through Tor, `Alt+Shift+N` | `components/tor/` |
| **Update log** | The page that opens once after an update, saying what changed | `components/sadimupdate/`, `site/` |
| **True warnings** | Settings warns about security only when the warning is true for this user | `components/sadimwarnings/` |
| **Tippytop** | Firefox's folder of bundled site icons, which Sadim adds to so a shortcut is never a letter | `newtab/tippytop/` |
| **The overlay** | Everything copied into the Firefox tree, as opposed to the patches | `docs/LAYERS.md` |

## Gecko's words

| Word | What it means here |
| --- | --- |
| **Gecko** | The engine: the layout, the network stack, the JavaScript engine. Sadim does not change it, it changes the browser built on it |
| **Firefox ESR** | Extended Support Release: the slow, supported line Sadim tracks. The version is in `upstream.txt` |
| **`mach`** | Mozilla's build driver. `./mach build`, `./mach package-multi-locale`, `./mach configure` |
| **`mozconfig`** | The file that sets build options. `mozconfigs/common` plus one per platform |
| **`moz.build`** | A Python file listing what a directory builds. The file a patch edits to add a component |
| **`jar.mn`**, **`jar.inc.mn`** | Lists of files packaged into the chrome jar, with the `chrome://` address each gets |
| **`components.conf`**, **`BrowserComponents.manifest`** | Registration of a JavaScript component or actor so the browser can load it |
| **`.sys.mjs`** | A privileged JavaScript module: the system module format Sadim's code is written in |
| **`chrome://`**, **`resource://`**, **`moz-src://`** | Three ways to address privileged files. `chrome://` is packaged UI, `resource://` is modules, `moz-src://` maps a source path |
| **Fluent**, **`.ftl`** | Mozilla's localisation format. Every message has an id; Sadim's overlays replace by id |
| **l10n overlay** | Sadim's replacement of a Firefox message it words differently, in `l10n/` |
| **Pref** | A preference. A *default* comes from `settings/prefs.js`; a *locked* pref cannot be changed from the profile |
| **Rebase** | Moving the patch set and overlay onto a newer ESR |
| **Fuzz** | A patch applying with an offset because the surrounding lines moved. Refused here: `scripts/apply.sh` runs with `--fuzz=0` |
| **MAR** | Mozilla ARchive: the signed update package. Sadim signs its own; the certificates are in `updates/certs/` |
| **PGO**, **LTO** | Profile-guided and link-time optimisation, used for release builds only |
| **sccache** | The compiler cache CI keeps between builds |
| **Actor** (`JSWindowActor`) | A parent/child pair that lets privileged code talk to a page in a content process |
| **Built-in add-on** | A WebExtension shipped inside the tree, like Wasl, rather than installed by the user |
| **Safe Browsing** | Google's blocklist, on only in builds given `SADIM_SAFEBROWSING_KEYFILE` |
| **Normandy**, **Nimbus**, **Remote Settings** | Mozilla's remote configuration services. Sadim turns them off (`docs/NETWORK.md`) |
