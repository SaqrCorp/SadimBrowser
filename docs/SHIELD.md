# SShield

SShield is the content blocker built into Sadim: part of the browser, not an add-on. It blocks ads, trackers and
harmful sites before they load, hides what is left, and gets its lists as signed bundles that take effect with no app
update and no restart. This file is its design: what is built, how it works, what was measured, and what is still
open. Claims are labelled **verified** (run or read in this repository, with where), **reported**
(someone else's number or statement, with its source) or **UNVERIFIED**.

Status: built into every Sadim build and tested end to end on Linux x64 (section 10); Windows is not run end to end
yet (UNVERIFIED). The signing key is pinned in `PINNED_KEYS`, and `shield-publish.yml` publishes a signed bundle every
six hours to `https://sadim-shield.sqr.workers.dev/manifest.json`.

## 0. Where SShield lives

SShield's code and lists live in [SaqrCorp/SShield-Extended](https://github.com/SaqrCorp/SShield-Extended) (MPL-2.0).
Sadim keeps a copy at the commit pinned in `shield/upstream.json`, written by `node scripts/sync-sshield.mjs`:
`shield/` (tools, crawler, crawler Worker, lists, `server.json`), the engine in `components/sadimshield/rust/core`,
the four shared modules `SadimShield{Rules,Brands,Lookalike,Procedural}.sys.mjs` and `tests/shield/vectors`. Change
those files in SShield-Extended, then run `node scripts/sync-sshield.mjs <commit>`; `shield-tests.yml` fails when the
copy differs (`--check`). The browser's own parts (the C++ service, the FFI crate, the store, updater, window actor,
Settings and strings) stay here. The browser's defaults for the server and the check times equal `shield/server.json`
(a test in `tests/shield/repo.test.mjs`). Until the publishing secrets move to SShield-Extended's `shield`
environment, this repository's `shield-publish.yml` and crawler workflows keep publishing the lists from the copy.

## 1. What it does

| Piece | Where | What it does |
| --- | --- | --- |
| Network blocking | Gecko's URL classifier, parent process | Stops ad, tracker and harmful requests, first- and third-party, for every frame and every request type |
| Stand-ins | Same | Answers a blocked script or image with a small local file, so pages that wait for it keep working |
| Address cleaning | Same | Removes tracking parameters (`$removeparam`) from page, frame and fetch addresses |
| Harmful sites | Same | Stops opening a page only when a harmful-sites rule (uAssets badware risks, uAssets resource abuse) or an emergency rule names it, with Firefox's warning page |
| Dangerous sites | Same, before the filter lists | Stops opening a page on its phishing lists, checked on the device, with Firefox's deceptive-site page in SShield's words (section 12) |
| Hiding | Content process, every frame | Hides ad slots with a user style sheet and procedural rules (`:has-text()`, `:upward()`) |
| Scriptlets | Content process, the page's own world | Runs the lists' small fix-up scripts (for example, stopping an anti-ad-blocker check) |
| Updates | Parent process | Downloads a signed bundle every 6 hours and signed emergency rules every 30 minutes, checks them, compiles a new engine off the main thread and swaps it in |
| Site panel | Firefox's trust panel, from the SShield or the site information button | One protection area: what was stopped on the page, by category and host, the switch for the site, and tracking protection as a row under it |
| Settings | Privacy and Security | On or off, Standard or Strict, "Warn me about dangerous sites", list status, "Check now", the sites where SShield is off |

## 2. Why built in

The request check runs inside Gecko's URL classifier on the same thread pool as Firefox's tracking protection, with
no extension process round trip and no start-up wait for an add-on to load its filters. The engine is the adblock
crate Firefox ESR already ships for its own content classifier, so SShield adds no third-party code to the build
(section 4). SShield bundles no add-on; it reuses the uAssets lists and resources as data (section 4.2).

## 3. Levels

| Level | Compiles | Default |
| --- | --- | --- |
| Off | Nothing; the engine is dropped and the window actor unregistered | |
| Standard | Lists in the categories ads, trackers, harmful, fixes and dangerous (11 of the 13 lists, section 4.2) | Yes (`sadim.shield.level`) |
| Strict | Standard plus annoyances (cookie notices, pop-ups, newsletter boxes) | |

The dangerous lists have their own switch, "Warn me about dangerous sites" (`sadim.shield.dangerous`, on by default):
off, they are not compiled at either level (section 12).

A user can turn single lists off with `sadim.shield.lists.disabled` (comma-separated ids; no interface yet). Changing
the level or the disabled lists recompiles from the files already saved, with no download.

Unlike some built-in blockers, Standard blocks first-party requests that a list names too: the lists decide with their
own `$third-party` options. Whether that breaks more sites than third-party-only blocking is UNVERIFIED; the benchmark
in section 9 counts breakage per site.

## 4. Engine

**The crate.** adblock 0.12.1 (Brave's adblock-rust), MPL-2.0, vendored by Firefox ESR 153.9.0 in
`third_party/rust/adblock` for `toolkit/components/content-classifier` (verified: `Cargo.toml` there,
`license = "MPL-2.0"`). SShield links the same copy with the same features (`full-regex-handling`, `single-thread`), so
`Cargo.lock` gains only SShield's own two crates.

**Layout.** `components/sadimshield/` in this repository, copied to `browser/components/sadimshield/` in the engine
tree by `scripts/apply.sh`:

| Path | Role |
| --- | --- |
| `rust/core/` | `sadim_shield_core`: the engine set (bundle layer and emergency layer), the dangerous-site lookup (`src/danger.rs`, section 12), the list index, verdicts, cosmetic work. No XPCOM; 39 `cargo test` tests |
| `rust/ffi/` | C functions over the core for C++, headers by cbindgen; one lock per engine, because `single-thread` engines are not `Sync` |
| `SadimShield.cpp`, `.h`, `nsISadimShield.idl`, `components.conf` | The service `@saqrtech/sadim-shield;1`: holds the engine in use, builds new ones off the main thread, and the classifier hook |
| `SadimShield.sys.mjs` | Start-up, schedule, preferences, the per-site permission, counts for the panel |
| `SadimShieldBundle.sys.mjs` | The updater (section 6) |
| `SadimShieldRules.sys.mjs` | Formats, limits, checks and keys, with no browser API, so the tools and Node tests run the same file |
| `SadimShieldStore.sys.mjs` | Files in the profile (`sadim-shield/`) |
| `SadimShieldCount.sys.mjs` | The new tab's count, this week and all time, and what clearing history removes from it (section 7.1), with no browser API, so Node tests it |
| `SadimShieldParent.sys.mjs`, `SadimShieldChild.sys.mjs`, `SadimShieldProcedural.sys.mjs` | The window actor: hiding and scriptlets in pages |
| `content/panel.js`, `panel.css`, `settings.mjs` | Site panel section and Settings group |
| `locales/{en-US,ar}/shield.ftl` | Strings, both written natively |

### 4.1 Integration with Gecko

`patches/0160-sadim-shield.patch` touches ten engine files:

- `netwerk/url-classifier/AsyncUrlChannelClassifier.cpp`, `CheckChannelHelper`: on the blocking pass,
  `SadimShieldService::MakeRequest` reads the channel on the main thread (address, host, type, the document's host,
  whether it is third-party, and whether the top site has SShield off); `Classify` runs on the classifier's worker
  thread beside Firefox's own checks; `Apply` acts on the main thread before Firefox's content classifier. A stopped
  or redirected channel still completes classification, so Firefox's bookkeeping stays right.
- `browser/components/moz.build`, `toolkit/library/rust/shared/{Cargo.toml,lib.rs}`, `Cargo.lock`: build and link.
- `browser/base/content/browser-main.js`: loads the panel script into every window.
- `browser/components/preferences/preferences.js` and `config/privacy.mjs`: the Settings group, listed in the privacy
  section's `groupIds` the way patch 0062 lists `sadimTor`.
- `browser/components/preferences/dialogs/permissions.{js,xhtml}`: the "Sites where SShield is off" dialog.

**Rebase note.** The hook sits inside Firefox's `CheckChannelHelper` lambda chain. Every ESR rebase must re-read that
function; a change in its captures or in `MaybeBlockChannel` breaks the patch loudly (it fails to apply or to compile)
rather than silently.

### 4.2 Lists and licences

`shield/sources.json` is the list catalogue, in compile order. Licences were checked on 2026-12-11 from each list's
own licence page (verified: the URLs in the file).

| Id | Title | Category | Trusted | Licence |
| --- | --- | --- | --- | --- |
| `easylist` | EasyList | ads | no | GPL-3.0-or-later, dual CC BY-SA 3.0 |
| `easyprivacy` | EasyPrivacy | trackers | no | GPL-3.0-or-later, dual CC BY-SA 3.0 |
| `liste-ar` | Liste AR | ads | no | CC BY-SA 3.0 |
| `ubo-filters` | uAssets filters | ads | yes | GPL-3.0 |
| `ubo-privacy` | uAssets privacy | trackers | yes | GPL-3.0 |
| `ubo-badware` | uAssets badware risks | harmful | yes | GPL-3.0 |
| `ubo-resource-abuse` | uAssets resource abuse | harmful | yes | GPL-3.0 |
| `ubo-unbreak` | uAssets unbreak | fixes | yes | GPL-3.0 |
| `ubo-quick-fixes` | uAssets quick fixes | fixes | yes | GPL-3.0 |
| `ubo-cookies` | uAssets cookie notices | annoyances | yes | GPL-3.0 |
| `ubo-annoyances` | uAssets annoyances | annoyances | yes | GPL-3.0 |
| `phishing-domains` | Phishing.Database domains | dangerous | no | MIT |
| `phishing-links` | Phishing.Database links | dangerous | no | MIT |

"Trusted" lists may use scriptlets marked as needing trust. Liste AR is on for every interface language, because
Arabic pages are read in English interfaces too.

The harmful category is two lists, uAssets badware risks and uAssets resource abuse, plus emergency rules (section 4.3
explains why the Online Malicious URL Blocklist is not one of them).

Phishing.Database's MIT notice ("Copyright (c) 2018-2025 Mitchell Krog, Nissar Chababy, Phishing.Database
Contributors" with the permission notice) is kept in `shield/sources.json` (`notice`) and at the top of each cleaned
list file Sadim downloads, as MIT asks (section 12.1).

Left out until their terms allow it (section 11): Peter Lowe's list (its licence allows non-commercial use only
without permission), OpenPhish (needs permission), and Disconnect, whose list Firefox's own tracking protection
already uses under its own terms. `shield/tools/fetch.mjs` refuses any list whose address is on abuse.ch (and its
subdomains), openphish.com (and its subdomains) or safebrowsing.googleapis.com (`REFUSED_HOSTS`, matched on the
address's host, tested in `tests/shield/dangerous.test.mjs`), and `build.mjs` refuses the same hosts (section 4.3).

### 4.3 Dropped: the Online Malicious URL Blocklist (2026-12-11)

The list `urlhaus` (malware-filter's Online Malicious URL Blocklist) was in `shield/sources.json` and is removed. The
list itself is CC0 and MIT, but its data comes from URLhaus, and the API terms of abuse.ch (https://urlhaus.abuse.ch/api/,
read 2026-12-11) make free use not-for-profit only. Sadim is a product with a planned sponsored shortcut, so Sadim does
not take that data. `shield/tools/build.mjs` now refuses any list whose URL is on `abuse.ch`, a subdomain of it, or
`openphish.com` (`tests/shield/rules.test.mjs`). The rule reads the list's URL only: a mirror of the same data on
another host, as this one was, needs a check of where its data comes from before it is added.

Harmful sites stay covered by the uAssets badware risks and resource abuse lists and by emergency rules. Coverage
against URLhaus's own feed was not measured, so no claim of equal coverage is made (UNVERIFIED). A licence from
abuse.ch for commercial use would let the list return (section 11).

**GPL data, MPL code.** The lists and the stand-in and scriptlet resources (`shield/tools/resources.mjs`, from
uBlock Origin's source, GPL-3.0) travel as data files in the bundle, never compiled into Sadim, which stays MPL-2.0.
Brave ships its resources the same way, as a separate signed component (reported: `adblock-resources` and
`brave-core-crx-packager` on GitHub, read 2026-12-11). Whether shipping GPL data beside an MPL binary needs anything more than attribution
and a source offer is a question for a lawyer (section 11).

## 5. Behaviour

### 5.1 Network

Checked: every `http`, `https`, `ws` and `wss` request, in normal and private windows, including the page itself.
Each request is matched against the emergency layer first, then the bundle layer. A block in the emergency layer wins
over every exception in the lists; an exception in the emergency layer undoes a block in the lists, so a false
positive can be undone in minutes too (`rust/core/src/lib.rs`, `Shield::check`).

A subresource block goes through `ChannelClassifierUtils::MaybeBlockChannel` with `NS_ERROR_TRACKING_URI`, the path
Firefox's tracking protection uses. So the tab's content blocking log and Firefox's web compatibility shims see it,
and the benchmark counts it as a classifier block. A side effect from the code path: a site on Firefox's tracking
protection exception list also lets SShield's network blocks through, because `MaybeBlockChannel` answers "allowed"
there (UNVERIFIED by a test).

### 5.2 Stand-ins and address cleaning

A rule with `redirect=` answers the request with a `data:` stand-in (an empty script, a one-pixel image) by
`nsIHttpChannel::RedirectTo`, setting the load info's flag that lets a script redirect to `data:`, as Firefox's
WebExtensions code does. If the redirect fails the request is stopped. Whether a page's Content Security Policy can
refuse a `data:` stand-in is UNVERIFIED.

`$removeparam` rewrites the address and redirects to it. A rule with no type applies to pages, frames and
`fetch`/XHR only, as uBlock Origin does (verified in the adblock source and by `removeparam_types` in
`rust/core/src/tests.rs`); images and scripts keep their parameters. Only `http` and `https` results are accepted.

`urlskip=` (since SShield-Extended 514d0a3) takes a redirect page's real destination out of its address, as uBlock
Origin documents it (written from the documented steps, not from its code), and opens that instead: top-level pages
only, from trusted lists only, and only to an `http` or `https` address (`rust/core/src/urlskip.rs`). SShield's own
list `shield/filters/sshield-tracking-params.txt` adds 17 tracking parameters the other lists leave in.

A cleaned address is no block: the tab's record counts it apart (`record.cleaned`), so it is in neither the button's
count nor the panel's status line; the panel shows it on its own line (section 7). A cleaned page address counts on the page
it opens, not on the page being left (verified on a Test build, 2026-12-15), and the new tab's count leaves it
out (`SadimShieldCount.sys.mjs`, section 7.1).

### 5.3 Page loads

A page the user opens is stopped only by a list in the harmful or dangerous category or by an emergency rule
(dangerous sites: section 12). An ad or tracker rule
that happens to name the page's host lets the page open; its subresources are still checked
(verified: `smoke.py` opens `ads.test`, named by an ad rule, and it loads). The stop shows Firefox's own harmful-site
page (`NS_ERROR_HARMFUL_URI`), whose "continue" loads the page without classification.

### 5.4 Hiding

The child actor asks for the page's cosmetic work when the document element is inserted. Plain selectors become a
user style sheet (`display: none !important`), in groups of 64 so one selector the engine cannot parse drops only its
group; a page cannot override a user sheet. Procedural selectors and `:style()`/`:remove()` actions run in
`SadimShieldProcedural.sys.mjs`, again after `DOMContentLoaded` and when the page changes: 100 ms after a change, at
most 600 times per page.
Generic hiding rules follow the classes and ids the page uses, unless the page has `$generichide`.

**Elements the person hid.** The page's context menu has "Hide this element" on a top-level page where SShield is
blocking (`content/panel.js`). The child resolves the element under the pointer (`ContentDOMReference`), climbs to
the outermost box that holds nothing else (never the body), hides it at once and answers with a selector that finds
exactly it: its id when unique, else a path of tags and `:nth-of-type()` from the nearest unique id or the body, at
most 16 levels (`SadimShieldChild.sys.mjs`). The parent keeps the selector for the page's site, at most 100 per site
and 1024 characters each, without `{` or `}` (`SadimShield.hideElement`), and adds the site's selectors to the
cosmetic answer of its next pages, so they are hidden by the same user sheet. A normal window's are saved in
`sadim-shield/hidden.json`; a private window's stay in memory and go with the private session. "Reset SShield"
deletes them. A path selector breaks when the site changes its layout; the element then shows again (UNVERIFIED how
often).

### 5.5 Scriptlets

Scriptlets run in the page's own world: `ChromeUtils.compileScript` once per script text per content process, then
`executeInGlobal` on the page's window. Each layer's scriptlets are wrapped in their own scope with a
`scriptletGlobals` object, which uAssets scriptlets expect from uBlock Origin's wrapper (verified:
`each_layer_runs_its_scriptlets_in_its_own_scope` in `rust/core/src/tests.rs`, and `smoke.py` runs both a plain
scriptlet and a function-style one with a `.fn` dependency).

Scriptlets meant for uBlock Origin's isolated world are left out of the resources (`resources.mjs`); whether any list
SShield ships needs them is UNVERIFIED.

**Timing gap (UNVERIFIED how often it matters).** The rules are asked for at document-element insertion and arrive
asynchronously, so a page's first inline scripts may run before the scriptlets do. uBlock Origin on Firefox avoids
this with a synchronous `contentScripts.register` path. A synchronous answer from a shared-memory copy of the rules
would close the gap; it is not built.

### 5.6 Per site

The site panel's switch sets the permission `sadim-shield` to deny for the site (with an expiry of one hour when
paused; with none when the user picks "Keep SShield off on this site"). The C++ side reads the permission for the top
site with the request's origin attributes, so a private window and a container keep their own choices. Whether the
origin attributes the C++ check builds always match the ones the panel's principal carries is UNVERIFIED for
containers; `smoke.py` covers normal windows.

## 6. Bundles and signing

A **bundle** is a signed manifest plus the files it names. The manifest names each file by its SHA-256, so a file is
covered by the signature without being signed itself. The **emergency file** is a second, small signed file, checked
more often (section 6.3).

**Envelope** (both): `{"v":1,"payload":"<base64>","signature":"<base64>"}`. The signature is Ed25519 over the payload's
bytes. The payload is JSON.

**Manifest payload** (format 1): `format`, `serial` (a positive integer that only goes up), `issued`, `expires`,
`rollout` (optional, 1 to 100), `lists` (`id`, `title`, `category`, `trusted`, `sha256`, `bytes`, `rules`,
`licence`, `licenceUrl`, `source`), `resources` (optional `sha256` and `bytes`), `canaries` (`block` and `allow` request lists the compiled engine must
decide as stated) and `changes` (per list, rules added and removed and up to five affected sites, for the notes).

**Limits** (`LIMITS` in `SadimShieldRules.sys.mjs`):

| Limit | Value |
| --- | --- |
| Manifest | 256 KiB |
| Emergency file | 64 KiB |
| One list | 8 MiB |
| Resources | 4 MiB |
| Whole bundle | 24 MiB |
| Lists | 40 |
| Canaries | 200 |
| Rule drop per list in one update | 30% |
| Bundle age | 45 days |
| Emergency file age | 14 days |

**Tools** (`shield/tools/`, Node 24 only, no packages):

| Tool | Does |
| --- | --- |
| `fetch.mjs <dir>` | Downloads every list with its last ETag, keeps the old file when a download fails |
| `crawler-list.mjs <dir>` | Fetches SShield's own crawler list with `SHIELD_CRAWLER_TOKEN`, in the publish workflow's `crawler` job; writes an empty file when the crawler is down |
| `resources.mjs <uBlock checkout> <out.json>` | Builds the stand-ins and scriptlets file (180 resources from uBlock Origin at `107ff911`, 485 KB; verified) |
| `build.mjs --lists <dir> --out <dir>` | Builds the manifest payload and `files/<sha256>.txt`, refuses what Sadim would refuse |
| `previous.mjs <dir>` | Downloads the bundle the server serves now, checks its signature and hashes, for `build.mjs --previous` (the drop guard and the change counts); writes nothing on the first publish |
| `emergency.mjs <entries.json> <out.json> --serial <n>` | Builds an emergency payload, 72 hours by default |
| `sign.mjs keygen / sign / verify / test-key` | Ed25519 keys and envelopes, Node's own crypto |
| `feed.mjs <out.json> <payload.json>...` | Builds the public "SShield updates" feed (section 8) |

### 6.1 Fetching and the server

One server job fetches the upstream lists, never each browser: list hosts see one request per run, not one per user.
`.github/workflows/shield-publish.yml` runs every 6 hours on `main`, as often as the browser checks the bundle. Its first job holds no secret: it runs
`previous.mjs`, `fetch.mjs` and `build.mjs --previous`, and keeps the bundle as an artifact. Its second job runs in
the `shield` environment: it signs the manifest and the emergency file, checks the result with `sign.mjs verify` and
`scripts/check-protection.mjs --manifest` (so a bundle that the browser or the release gate would refuse is never
deployed), checks Cloudflare's free limits (25 MiB a file, 20,000 files), and deploys:

```
<server>/manifest.json
<server>/emergency.json
<server>/files/<sha256>.txt | .json
```

The server is a Cloudflare Worker of its own, `sadim-shield` (`shield/wrangler.toml`): static assets only, no script,
so it needs no database and does not depend on the site Worker. Static assets are free and not counted against the
100,000 Worker requests a day. `emergency.json` is signed in every deploy so the 30-minute check never meets a 404: a file still in force is carried over as it is, otherwise an empty one (no rules, 10 days) is signed, which withdraws nothing. A deploy replaces every file, so emergency rules are published by committing them to this job (open, section 11), not by uploading a file. `updates.json` is not published yet, and the bundle carries no resources file.

`<server>` is `sadim.shield.server`, `https://sadim-shield.sqr.workers.dev/` by default. The browser accepts
only an `https` server, sends no cookies (`credentials: "omit"`), revalidates with `If-None-Match`, gives up after 60
seconds and never reads more than the limit for the file. Files never change once written, so a new bundle shares
unchanged lists with the old one. GitHub stops scheduled workflows in a repository with no activity for 60 days; a bundle older than 7 days fails the release gate, so run the workflow by hand after a quiet spell.

Schedule: the first check runs when the browser is idle after start-up; then every 30 minutes
(`sadim.shield.emergencyMinutes`, at least 5) the emergency file is checked and, every 6 hours
(`sadim.shield.checkHours`, at least 1), the bundle. "Check now" in Settings forces both.

### 6.2 Keys

`PINNED_KEYS` in `SadimShieldRules.sys.mjs` lists the Ed25519 public keys Sadim accepts. It holds one key, the
production key the owner made with `sign.mjs keygen` (section 11), pinned on 2026-12-12. The private half lives only in the `shield`
environment of this repository (main only) as the secret `SADIM_SHIELD_SIGNING_KEY`, and only
`shield-publish.yml` reads it: never a file in the repository, never another workflow, never the server that serves
the bundles (`tests/security` checks the workflows).

The **TEST key** is public on purpose: its private half is SHA-256 of a seed written in the source, so anyone can sign
test bundles (`sign.mjs sign --test`). Sadim accepts it only when `sadim.shield.testKey` is true on a build of the `test` update channel (pull request and
hand builds, `mozconfigs/common`); `dev`, `beta` and `release` builds ignore that preference altogether (`SadimShield.sys.mjs`, `docs/SECURITY.md` R8.2). Its public half is `Jq5bbT4UQggbxInh9o9xWz0iO5UWAo0Ag5HTbXzKmKo=`.

### 6.3 Emergency rules

The emergency file carries a few rules, each with its reason in English and Arabic, signed apart from the bundle so
they reach every user within one check (30 minutes by default) without a whole bundle. It lives 72 hours by default and
at most 14 days; the next bundle should carry any rule that must stay. Publishing an empty file withdraws every
emergency rule. An expired emergency file is not loaded; an expired bundle still is, because old rules protect more
than none (verified: `smoke.py` publishes an emergency rule, sees it stop a script within one check, then withdraws it).

### 6.4 What the browser checks before installing

In order (`SadimShieldBundle.sys.mjs`); the first failure keeps the engine already in use and is recorded:

1. **Signature** against the pinned keys. Refused: `signature`.
2. **Format and age**: format 1, every field well formed, `issued` not more than 5 minutes in the future, not
   expired. Refused: `format`.
3. **Newer serial only**, so an old signed bundle cannot be served again to undo a fix. An older or equal serial is
   ignored, not refused.
4. **Rollout**: each profile has a fixed number from 0 to 99 (`sadim.shield.bucket`); a bundle with `rollout` 10
   goes to buckets 0 to 9 first, and the next check sees the wider rollout.
5. **Drop guard**: a list that lost more than 30% of its rules since the installed bundle is a broken upstream file,
   not a clean-up. Refused: `shrunk`.
6. **Sizes and hashes** of every file. Refused: `too-large`, `missing-file`, `hash`.
7. **Compile** off the main thread. Refused: `compile`.
8. **Canaries** against the new engine. Refused: `canary`.
9. **Install**: the files are saved (temporary file, then rename), the engine is swapped, requests that start after
   the swap use it.

Network and server failures (`network`, `server`) are retried at the next check and not written to the history.
`smoke.py` checks three refusals end to end: a bundle signed by another key, a file over its stated size and a file
whose hash does not match; in each case the lists in use stay (verified).

## 7. Interface

**Site panel.** Firefox's trust panel, opened from the SShield button in the address bar (`features/SadimUrlbar.sys.mjs`,
`patches/0165`) or the site information button, has one protection area, led by SShield (owner, 2026-12-15:
protection is stated once). Firefox's headline ("Sadim is protecting you" and its shield) is hidden on web pages, and
its tracking protection section and tracker count move into the area (`content/panel.js`, `content/panel.css`;
Firefox still fills them by id). The area, top to bottom: SShield's mark and name; one status line ("Blocked on this
page: 12", "Nothing blocked on this page.", or why SShield is not blocking: off in Settings, off here, paused until a
time, no lists yet); the categories with counts for this page (Ads, Trackers, Harmful sites, Annoyances, Site fixes;
rows with 0 are hidden) and the hosts stopped; the `moz-toggle` "SShield on this site"; tracking protection as a quiet
row (its switch, then "Tracking protection" in the body weight, not a heading); Firefox's hint "If something looks
broken on this site, try turning off protections.", said once; and "SShield settings". Every figure is in the reader's
digits, Arabic-Indic in Arabic. While SShield blocks on the page, Firefox's own "trackers blocked" count is hidden: it
counts only what Firefox's tracking protection stopped and would contradict SShield's count; it shows, without
Firefox's slogan, only while SShield is off or paused on the site. Turning the switch off pauses SShield on the site
for an hour and reloads; a notification bar then asks "Is the site working now?". "No, turn SShield back on" turns it
on and reloads, since SShield was not the cause; the bar stays through the reload. While paused, the panel says until
when and offers "Keep SShield off on this site". Under the counts, "Addresses cleaned of tracking: 3" when SShield
cleaned any on the page (section 5.2). When the person hid elements on the site (section 5.4), "Show hidden elements
(2)" above "SShield settings" brings them all back and reloads.

**Settings**, its own section "SShield" (second group of the rail, round 3; `patches/0185`): the on and off checkbox, Standard or Strict, a status row ("Lists
from <date>", with "The last check failed" or "These lists are old" when so), "Check now", and "Sites where SShield is
off", which opens Firefox's permissions dialog filtered to `sadim-shield`. `openPreferences("sadimShield")`
opens it, as do the site panel's "SShield settings" and the SShield tile at the top of General.

Arabic writes the name as the Latin «SShield» between Unicode isolates, with no translation, and «التتبع» for
tracking; the layout mirrors right to left.

No shield in the address bar, no count badge, no animation beyond Firefox's own panel opening, Saqr Icons only.

### 7.1 The new tab's count

The new tab's SShield card (owner, 2026-12-17; `homepage/`, `sadim.home.shield`, on) shows what SShield blocked this
week, or in total: one number for ads and trackers, the line "ads and trackers blocked this week" («الإعلانات والمتتبعات
المحظورة هذا الأسبوع») or "ads and trackers blocked in total" («الإعلانات والمتتبعات المحظورة حتى الآن»), "Dangerous pages stopped: N" only when there were any, and "SShield settings", which opens the group
above. No upsell, no comparison, no zero: with nothing blocked this week the feed sends no count and the card does not
show. It never shows in a private or Tor window. Its switch is in the new tab's customise panel and in Settings, Home
(`patches/0122`), and so is the period, Count: This week or All time (`sadim.home.shield.period`, `week` by default;
owner, 2026-12-17). Digits follow Settings, Regional's digits switch.

What is counted (`SadimShieldCount.sys.mjs`, `countable`): each request SShield blocked or replaced with a stand-in,
by the list's category. Ads, trackers and harmful have their own numbers; annoyances and site fixes count as other,
which the card does not show. A rewritten address or an allowed request does not count, and nothing from a private
window (`privateBrowsingId` above 0) or the Tor window (`sadim.tor.window.instance`) is counted.

What is kept: `sadim-shield-count.json` in the profile, `{version: 1, weeks: {"2026-W51": {ads, trackers, harmful,
other}}, total: {ads, trackers, harmful, other}}`: this ISO week and last week, on the device's calendar day, and one
running total since the profile began or was last cleared. No address, site, rule, list or time of day; never sent,
and not in a crash report. The count stays in memory and is written about once a minute (`FLUSH_MS`) and at
shutdown, one write after another (`#write`), so a crash can lose up to a minute of it. A total lower than the kept
weeks' sum is raised to it (`parseRecord`); a file that fails its checks reads as empty. The file is outside
`sadim-shield/`, so "Reset SShield" and a new list do not clear it. Turning the card off hides it.

Clearing history clears it (owner, 2026-12-17). Clear browsing data and Settings' "Delete history when Sadim closes"
have a "SShield's blocked count" box («عدد ما أوقفه SShield»), ticked by default
(`privacy.clearHistory.sadimShieldCount`, `privacy.clearOnShutdown_v2.sadimShieldCount`), so a user can keep the count
by unticking it; clearing only site data and cache never touches it (`patches/0168`, Firefox's `Sanitizer` item
`sadimShieldCount`). Everything clears the file's weeks and total; a time range (the last hour, today) clears this
week, and last week too when the range starts before this Monday, and takes those weeks off the total, never below
zero (`clearRange`), because the count keeps no time of day to clear more exactly. UNVERIFIED in a build.

With the key pinned, a build installs the live lists at its first idle check and the card shows once SShield has
blocked something (UNVERIFIED in a build of this copy).

## 8. "SShield updates" feed

`feed.mjs` writes `<server>/updates.json`: the newest 100 published bundles and emergency files, newest first, each
with its serial, date and notes in English and Arabic (`updateNotes`, `emergencyNotes` in `SadimShieldRules.sys.mjs`:
for a bundle, per list, rules added and removed and up to five affected sites; for emergency rules, each reason). The
feed is public and unsigned. The browser never reads it.

The browser keeps its own history in `state.json` (`SadimShield.history()`, newest first): `{kind: "bundle", serial,
issued, notes}`, `{kind: "emergency", serial, issued, notes}` and `{kind: "refused", of, reason}`.

The website page that shows the feed is not in this repository, and which repository will hold it is UNVERIFIED
(section 11).

## 9. Measurements

### 9.1 Engine alone

`rust/core/examples/measure.rs`, release build, on this session's machine (8 vCPU AMD EPYC, Linux), with 9 lists
(6.30 MB of rule text, the Standard lists without the resources) and the 242,945 requests of the request log that
adblock-rust's own benchmarks use (reported provenance; not rechecked). Time per request includes parsing both
addresses, which Gecko does not repeat, so it is an upper bound (verified, measured 2026-12-11; the JSON output is
not committed):

| | Rule texts kept (as shipped) | Not kept |
| --- | --- | --- |
| Build | 189 ms | 134 ms |
| Compiled engine | 14.2 MB | 9.4 MB |
| Process memory after build | +56 MB | +40 MB |
| After all requests | +64 MB | +47 MB |
| Per request, median | 5.73 µs | 5.45 µs |
| p90 / p99 | 10.82 / 21.53 µs | 10.43 / 20.83 µs |
| Cosmetic work for one page | 174 µs | 192 µs |
| Requests blocked | 104,309 (43%) | same |

Sadim keeps the rule texts so the panel can say which list acted and so a page load is stopped only by a harmful
list (section 5.3); that costs about 4.8 MB of engine and 16 MB of process memory. In the browser with the real
10-list bundle the engine reported 14,237,093 bytes, 132,989 indexed rules and 180 resources (verified, SShield's status
read in the benchmark's set-up, section 9.2).

Brave reports 5.7 µs per request on the same request log for EasyList and EasyPrivacy on a 2018 laptop (reported,
Brave blog, 2019-06-26); the figures are not comparable beyond order of magnitude.

### 9.2 Browsers on real sites

Verified: one run of `tests/bench/protection_bench.py` (`tests/bench/PROTECTION.md`), 2026-12-11 14:35 to 15:12
UTC, 2 rounds, 22 of the 50 sites in `tests/bench/sites.json` (12 international, 10 Arabic), no video. Five setups:

- `shield`: a local Sadim build with this branch, SShield at Standard, fed a TEST-signed bundle the script serves.
- `shield-off`: the same build with SShield off (Sadim's defaults: Enhanced Tracking Protection strict).
- `shield-off-ubo`: the same build, SShield off, uBlock Origin with its default lists.
- `esr-ubo`: Firefox ESR 153.9.0esr from Mozilla, uBlock Origin with its default lists.
- `brave`: Brave 1.101.63, Shields at Standard.

Median over sites of each site's median over the two rounds:

| Setup | Load s | Quiet s | Data MB | Requests | Blocked | CPU s | Memory MB | Flagged loads |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| shield | 0.83 | 2.5 | 2.29 | 129 | 10 | 1.99 | 663 | 6 of 44 |
| shield-off | 2.23 | 6.1 | 4.33 | 156 | 8 | 2.72 | 736 | 5 of 44 |
| shield-off-ubo | 1.19 | 4.7 | 1.63 | 87 | 6 | 1.04 | 651 | 9 of 44 |
| esr-ubo | 0.59 | 1.7 | 2.17 | 124 | 6 | 1.65 | 898 | 7 of 44 |
| brave | 0.55 | 1.4 | 2.14 | 128 | 8 | 1.31 | 663 | 6 of 44 |

"Load" is the load event, "quiet" the time until the network went quiet, "blocked" the requests the browser
reported as blocked, "memory" the summed PSS of the browser's processes. A flagged load is an error page, under 500
characters of text, or a challenge page.

What the run shows:

- **SShield against the same build without it** is the clean comparison: same binary, same profile defaults. SShield
  cut the median load time from 2.23 to 0.83 s, data from 4.33 to 2.29 MB, CPU from 2.72 to 1.99 s and memory from
  736 to 663 MB. Pooled over sites, each request SShield blocked saved about 118 ms of load time and 126 KiB of data.
- **No load broke because of SShield.** All 6 of its flagged loads (nytimes, forbes, imdb, alarabiya) were flagged
  in every setup in some round: a challenge page, an "access denied" page or a page that refused this machine.
  uBlock Origin in Sadim had one flag no other setup had (dailymail, almost no text, both rounds).
- **uBlock Origin in the same build blocks more.** On the 18 sites every setup loaded without a flag, it made 109
  requests to SShield's 129 and spent less CPU (1.26 against 1.99 s), at a slower load (1.10 against 0.84 s). The
  lists are nearly the same (section 4.2); Standard lacks Peter Lowe's list until its permission arrives
  (section 11). Other causes are UNVERIFIED and not yet measured: uBlock Origin uncloaks CNAME records on Firefox,
  and runs its own generic hiding and scriptlets in place of SShield's.
- **Against ESR with uBlock Origin and against Brave**, SShield made about as many requests and moved about as much
  data (129 against 124 and 128; 2.29 against 2.17 and 2.14 MB) and used less memory than ESR (663 against 898
  MB, equal to Brave). On the 18 unflagged sites it made fewer requests than both (129 against 136 and 138). It loaded slower (0.83 against 0.59 and 0.55 s) and used more CPU. These two timings do not
  compare builds fairly: the local Sadim build has no profile-guided or link-time optimisation, which Mozilla's
  ESR and Sadim's CI builds have (`mozconfigs/linux-x86_64`).

Limits: one datacenter machine with a US address, Xvfb and no GPU; two rounds, so the run to run spread is wide
(the SShield-off median load moved from 0.86 to 3.36 s between rounds; SShield's from 0.78 to 0.79 s); 22 sites,
not 50; one bundle (section 4's Standard lists at the time of the run). Repeat it on a CI build with PGO and LTO,
on a laptop, before quoting any number in public. The raw `results.json`, `summary.md`, chart and screenshots are
not committed.

## 10. Tests and checks

| Check | Runs | Covers |
| --- | --- | --- |
| `cargo test` in `rust/core` | CI (`shield-tests.yml`) and locally | 42 tests: blocking, exceptions, emergency precedence, page loads, stand-ins, `$removeparam` types, hiding, scriptlet scopes, list index, bad input, dangerous hosts and links, URL expressions (the vectors shared with the Node suite), the link hash, the switch, emergency dangerous sites and their exceptions |
| `cargo fmt --check`, `rustfmt --check rust/ffi/src/lib.rs`, `cargo build --examples` | Same | Formatting, the measurement tools build (`examples/danger.rs`, section 12.4) |
| `node --test tests/shield/*.test.mjs` | Same | 91 tests: envelopes and keys, every manifest and emergency check, limits, drop guard, canaries, rollout, notes, procedural selectors, the resources tool, the publish tool and the server's address, repository rules (prefs, strings in both languages, no competitor names in strings, no pinned key, the TEST key off in releases); dangerous sites (parsing, deduplication, allowlist and IP drops, link hashes equal to Rust's, signing and freshness, emergency entries, refused hosts); URL expressions and the cleaner's directory rule; the look-alike matcher and the brand data (`lookalike.test.mjs`: homoglyphs, punycode, embedded domains, typosquats, the quiet cases, the verified and unverified lists, the generated brand file in step with its generator); the release gate (`protection.test.mjs`: key set, key unset with a fresh list, stale, expired, empty, unsigned, altered, unreadable) |
| `tests/shield/smoke.py` | Locally, against a built Sadim | End to end in a real build with a local web and a TEST-signed server: install with no restart, blocking, stand-ins, address cleaning, hiding, scriptlets, page loads, the panel, pause and "Keep off", bundle 2, emergency rules and their withdrawal, three refusals, the history, Settings, and the dangerous-site fixture `phish.test` (the page, a subresource with no page, "Continue anyway" for the session, the switch off) |
| `scripts/check-patches.py` and the patch dry run | CI (`upstream-check.yml`) and locally | 0160 and 0163 apply on ESR 153.9.0 with the other patches |
| `tests/bench/protection_bench.py --shield-bundle` | By hand | Section 9.2 |

`smoke.py` needs a Linux build, geckodriver 0.37.1, Node 24, openssl and Xvfb; it does not run in CI yet, because CI
does not build the browser on pull requests that only change SShield's tests.

## 11. Setup and open items

1. **Publish SShield's list** (once, about 15 minutes, one command; it also makes the update signing keys):
   1. Cloudflare, account `kimo`: My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers". Add the
      permissions Account, D1, Edit; Account, Browser Rendering, Edit; Account, Turnstile, Edit. Account Resources:
      only `kimo`. Copy the token.
   2. On this repository's GitHub page: Code, Codespaces, Create codespace on main. In its terminal:

      ```sh
      unset GITHUB_TOKEN && gh auth login -h github.com -s admin:org
      scripts/setup-release.sh
      ```

      Paste the token when it asks. The script creates the `shield` environment (main only) and the `release`
      environment (you as reviewer), makes SShield's signing key and the update (MAR) keys, sets every secret and
      variable (`SADIM_SHIELD_SIGNING_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, the Turnstile widget and
      its secret, `SHIELD_CRAWLER_TOKEN`, `SHIELD_PUBLISH_ENABLED`, `SHIELD_CRAWLER_ENABLED`), deploys the crawler,
      and opens one pull request that pins the public keys.
   3. Merge that pull request, then Actions, Publish SShield bundle, Run workflow on `main`. It then runs every 6
      hours. (Runs before the merge stop at "not signed by a pinned key": nothing is deployed.)
   4. Download the `~/sadim-keys` folder from the Codespace (right-click, Download) to two encrypted places, then
      delete the Codespace.

   The key is pinned. Rotating the key: add the new key to `PINNED_KEYS` first, replace the secret,
   and remove the old key after a bundle signed with the new one is live.
2. **Server.** Built: the Worker `sadim-shield` (`shield/wrangler.toml`), deployed by the workflow above. Open: a way
   to publish emergency rules through the job, `updates.json` (section 8) and the resources file.
3. **Licence review** of bundling GPL-3.0 and CC BY-SA lists and the GPL-3.0 uBlock Origin resources as data beside an
   MPL-2.0 browser.
2. **Peter Lowe's list, OpenPhish and URLhaus**: ask for permission, or leave them out. URLhaus (abuse.ch) is out since
   2026-12-11 (section 4.3); abuse.ch would have to grant commercial use before it returns.
3. **Disconnect**: Firefox's tracking protection already uses it; adding it to SShield needs its licence for this use.
4. **The website page** that shows the "SShield updates" feed: which repository.
5. **Windows**: compile and run `smoke.py` there.
6. Close the UNVERIFIED items above: CSP against `data:` stand-ins (5.2), origin attributes for containers (5.6),
   the scriptlet timing gap (5.5), isolated-world scriptlets (5.5), and the tracking protection exception side effect
   (5.1).
9. **Dangerous sites** (section 12). Decided conservatively until a person changes it: the dangerous lists ship as
   the compact hashed files of section 12.2 and travel the existing signed update path, rebuilt every 6 hours;
   the package carries no seed list, so a new profile is protected after its first update; the report form is the
   crawler Worker's page (`shield/crawler-worker`, no account, a Turnstile check, host only), with the GitHub issue
   form kept as a second way. Open: a smaller 12-digit link hash, diffs instead of whole files, a native reading of
   the Arabic words of the warning page,
   and the Tor window on a build.

## 12. Dangerous sites

Sadim ships its own phishing list through SShield. Google Safe Browsing cannot be the only protection: its key needs
a commercial agreement with Google, so it stays optional, on top, until Google's terms allow it. The release rule is
"no release without dangerous-site protection" (12.5).

Status: the cleaning, the lookup, the gate and the strings are tested (section 10); the browser part
(`SadimShield.cpp`, patch 0163) compiles only in CI, and `smoke.py`'s dangerous-site steps have not run on a build yet
(UNVERIFIED). SShield's signing key is pinned; the dangerous list protects users once the server job publishes it (section 11).

### 12.1 Source

**Phishing.Database** (https://github.com/Phishing-Database/Phishing.Database, branch `master`), MIT: "Copyright (c)
2018-2025 Mitchell Krog, Nissar Chababy, Phishing.Database Contributors" (verified: its `LICENSE`, read 2026-12-11).
Two files, both answering 200 on 2026-12-11: `phishing-domains-ACTIVE.txt` (hosts) and `phishing-links-ACTIVE.txt`
(addresses). The notice travels in `shield/sources.json` and at the top of each cleaned list.

Not used:

| Source | Why |
| --- | --- |
| URLhaus and the other abuse.ch feeds | Free for not-for-profit use only (https://urlhaus.abuse.ch/api/) |
| OpenPhish | The free feed is not for commercial use without permission |
| Google Safe Browsing's lists | Only through Google's API and terms (H1); never as a list SShield ships |
| Tranco, for an allowlist | One of its inputs, Cloudflare Radar, is CC BY-NC 4.0 (reported: tranco-list.eu, read 2026-12-11) |

`shield/tools/fetch.mjs` refuses a list whose address's host is abuse.ch or under it, openphish.com or under it, or
safebrowsing.googleapis.com (`REFUSED_HOSTS`), and `shield/tools/build.mjs` refuses the same hosts when it builds a
bundle. The match is on the host, never on a list's id or title, so `notabuse.ch` passes. A mirror of such data on
another host is not caught by a host match: a person checks where a new list's data comes from before it is added
(section 4.3).

### 12.2 Cleaning

The server job cleans the two files with `shield/tools/dangerous.mjs` before they enter a bundle
(`shield/tools/build.mjs` calls it for every source of category `dangerous`; `entries` says `hosts` or `links`).

- **Hosts**: lower case, punycode, no trailing dot. Dropped: invalid lines, IP addresses (they move between owners),
  single labels, allowlisted hosts, duplicates, and hosts under another listed host (the parent covers them).
- **Links**: parsed as the browser writes an address (WHATWG URL: punycode host, path escaped), then reduced to a
  key: host, path and query, no scheme, no port, no user, no fragment, runs of `/` made one, a bare `/` dropped (so
  `https://a.example:8443?x` is `a.example/?x`). Dropped: anything but http and https, links on a listed host, on an
  allowlisted host the root and a top-level directory (`a.example/view/`), because the browser matches a listed
  directory for everything under it (12.3; the reason is still counted as `allowlistedRoot`), duplicates. Each kept
  link is written as `=` and the first 16 hex digits of SHA-256 of its key, so the list carries no address and is a
  third the size. `rust/core/src/danger.rs` makes the same key and hash from the page being opened (`787dfc968ff5bde6`
  for `a.example/x` in both test suites). The key's format did not change; the port and the repeated slashes are the
  only differences from the first version, which no list has shipped with.
- **Allowlist**: `shield/allowlist.txt`, kept by hand. A plain host (google.com, microsoft.com and other large sites)
  is never blocked whole, nor anything under it, nor its parents. A host starting with `.` is a shared host whose
  users get their own subdomains (github.io, pages.dev, 000webhostapp.com, sharepoint.com and the rest of the shared
  hosts the list names most): the shared host and its parents are never blocked whole, its users' sites may be.
  Exact links stay on both kinds, so a phishing form on a site builder is still caught. The cleaner's directory rule
  (above) keeps one phishing directory from naming a whole large site.

Each dangerous list's manifest entry carries `dropped`, the count of each reason, and the build prints it. Measured on
2026-12-11 (verified: `node shield/tools/dangerous.mjs` on that day's files):

| List | Source lines | Kept | Dropped |
| --- | --- | --- | --- |
| `phishing-domains` | 393,248 | 378,235 | invalid 100, IP 5,466, single label 0, allowlisted 14, duplicate 15, under a listed host 9,418 |
| `phishing-links` | 789,054 | 557,696 | invalid or not http 3, on a listed host 223,065, allowlisted root 1, duplicate 8,289 |

### 12.3 In the browser

- **Lookup.** `DangerSet` keeps each host and link as a 64-bit hash in a sorted array with its list's index. A page
  load is looked up by its host and each parent of its host, then by every URL expression of its address: the
  expressions Google's Safe Browsing document sets out for URL hashing (https://developers.google.com/safe-browsing/v4/urls-hashing).
  The port, user and fragment are left out. Host strings: the exact host and up to four suffixes of it from its last
  five labels, never a label alone; an IP address only itself. Path strings: the exact path with its query, the exact
  path, then up to four prefixes from the root, each ending at a `/`. At most 30 expressions, each one SHA-256. So a
  listed `a.example/x/` names `a.example/x/y/z?q=1`, and a listed `a.example/x?q=1` names that page only
  (`url_expressions` in `danger.rs` and `urlExpressions` in `shield/tools/dangerous.mjs`; both run
  `tests/shield/vectors/url-expressions.json`, which holds Google's own examples). Only top-level page loads: a
  script, image or frame from a listed host gets no warning page (`Shield::check`, `RequestType::Document`). The
  addresses never leave the device.
- **Order.** The emergency layer first: an emergency block names a page, or an emergency exception
  (`@@||host^` or `@@||host^$document`) undoes a dangerous match within minutes; then the dangerous lists; then the
  filter lists. Urgent dangerous sites travel in the emergency file's `dangerous` text (a host, or a link's `=` hash;
  `shield/tools/emergency.mjs` hashes a link given as an address) and are compiled as the list `emergency-dangerous`.
- **The page.** `SadimShield.cpp` stops the load with `NS_ERROR_PHISHING_URI` and the list `sadim-shield`, provider
  `sadimshield`, so Firefox shows its deceptive-site page. `patches/0163-sadim-dangerous-page.patch` gives that page
  SShield's words (`sadim-shield-dangerous-page-*` in `shield.ftl`), in English and Arabic, light and dark, right to
  left in Arabic, as Firefox's page already supports. "Go back" is the main button. "See details" shows the site's
  host, "This site is safe: report a mistake" (the crawler Worker's report page in Arabic and English, no account,
  `sadim.shield.dangerous.reportURL`, given the host only, never the address or its query; a report is read by a person
  and unblocks nothing by itself) and "continue anyway". No badge, no count, no claim beyond what the list is.
  The page keeps Firefox's red (#a4000f, white text at 8.12:1): `theme/toolkit/themes/shared/sadim/content.css` sets
  it again for about:blocked, because Sadim's tokens outranked `blockedSite.css` and drew every earlier build's
  warning as a plain white or dark page.
- **Continue anyway** is Firefox's own: `BlockedSiteParent` gives the site (scheme, host and port) the session's
  `safe-browsing` permission and reloads without classification; `SadimShield.cpp` lets that site load for the rest
  of the session. A restart clears it.
- **Settings.** "Warn me about dangerous sites" (`sadim.shield.dangerous`, on by default) under SShield's switch;
  off, the dangerous lists are not compiled. The site panel counts a stopped dangerous page as "Dangerous sites".
- **Private and Tor windows** get the same warning. The lists come with the bundle, so a private window makes no extra
  request. The Tor window is its own profile (`components/tor/profile/tor-window-prefs.js`) and runs SShield like any
  profile; the dangerous list adds no request there either (UNVERIFIED on a build).

### 12.4 Size and speed

Measured on 2026-12-11 on the cleaned lists of 12.2 (verified: `examples/danger.rs`, release build, one core of the
sandbox, 50,000 page loads: 10,000 listed, 40,000 not, 20 rounds; three runs):

| Measure | Value |
| --- | --- |
| Hosts file | 10,548,863 bytes; gzip 3,535,366; brotli 2,948,346 |
| Links file | 10,040,105 bytes; gzip 5,617,819; brotli 4,863,347 |
| Both, compressed | gzip 9.2 MB, brotli 7.8 MB |
| Entries in memory | 378,235 hosts and 557,696 links, 10 bytes each |
| Resident memory added | 9.1 MB (35,312 KiB after, 26,220 before) |
| Build time | 66.5 to 68.6 ms |
| Time per page load | 404 to 414 ns (host walk, SHA-256 of the link key, two binary searches) |
| Cleaning on the server | 1.9 s in Node |

Limits are in `SadimShieldRules.sys.mjs`: a cleaned dangerous list at most 16 MiB, a downloaded source at most 128
MiB (the links file was 65.8 MB), a bundle at most 48 MiB. Every bundle with a changed dangerous list downloads that
whole file again; the lists change daily, so this is the largest download SShield makes. To keep it small, the links
file is hashed (a third of the size), files are content addressed so an unchanged list is never fetched again,
requests revalidate with `If-None-Match`, and the server job rebuilds the dangerous lists every 6 hours. Diffs
and a shorter link hash are open (section 11).

### 12.5 Release gate

`release.yml`'s first job runs `scripts/check-protection.mjs` before anything is built. It passes when SShield's
list is live (SShield and its warning on in `settings/prefs.js`; the bundle on SShield's server signed by a key in
`PINNED_KEYS`, issued in the last 7 days, not expired, with a dangerous list with entries whose file matches its
hash), or when Google Safe Browsing is built in (`SADIM_SAFEBROWSING_KEY` set and `mozconfigs/common` passing the key
file). Otherwise it prints every reason and fails. Today neither holds: no key is pinned and no bundle is published,
so no release can start until section 11, item 1, is done. Tests: `tests/shield/protection.test.mjs`.

### 12.6 Limits

- SShield off for a site, or off entirely, also turns its dangerous-site warning off there.
- The list is public reports: it misses new sites, and it can name a safe one (hence the report link and the
  emergency exception).
- A link names its own page, or its directory and what is under it down to four path prefixes. The same page at an
  unrelated path or with another query is not matched, and a directory more than four levels deep is not named from
  its parent.
- URL expressions are made from the address as the browser parses it. Safe Browsing's repeated percent-unescape and
  its removal of dots from the path are not done, so an address written with `%2e` or `%2F` escapes is matched as
  written. The port is ignored on purpose, as Safe Browsing ignores it.
- The lookup costs up to 30 SHA-256 per page load where it cost one. Not measured again: the figure in 12.4 is for
  the old single hash and is UNVERIFIED for this one.
- A new profile has no list until its first download: the package carries no seed list, so the download stays the
  one the signed update path makes.
- After "Continue anyway", Firefox's notification bar shows Firefox's own words for a deceptive site, with no report
  button (its report address comes from Google's provider, which SShield is not).

### 12.7 Look-alike sign-in pages

Safe Browsing also warns on pages that imitate a brand but are on no list yet. SShield does the part that needs no
list and no request: when a top-level page shows a visible password field or a card-number field, the browser
compares the page's host with a list of brands that ships with it. On a match a bar appears above the page with "Go
back" and "I trust this site". Nothing is sent, nothing is logged, and no list has to be installed.

- **Where.** `SadimShieldLoginChild.sys.mjs` looks for the fields (`input[type=password]`, `autocomplete` `cc-number`,
  `cc-csc`, `cc-exp`, or a text field named like a card number) at `DOMContentLoaded` and then, for 20 seconds, when
  the page changes (a throttled `MutationObserver`). It sends one bare message. `SadimShieldLoginParent.sys.mjs`
  reads the address from the window itself, so a page cannot name another host, and asks `SadimShieldLookalike.sys.mjs`.
  The actor is registered for top-level pages when SShield and `sadim.shield.lookalike` are on, apart from the cosmetic
  actor: it does not wait for a bundle. Frames are not watched.
- **What it names**, for a host that is not a brand's own, not on the allowed list and not under a site the person
  trusts: the brand's domain left of the real one (`paypal.com.example.net`); a homoglyph (`paypa1`, Cyrillic or
  Greek letters, punycode decoded, `rn` for `m`); the brand split by hyphens (`wells-fargo`); the brand's word as a
  hyphen part (`nbe-login`, `secure-paypal`); a token of nine letters or more inside a longer word; a token of eight or
  more with one slip (two from twelve). It does not name a brand's label under another suffix (`paypal.example`):
  too many real regional sites do that.
- **Data.** In SShield-Extended, `tools/brands.mjs` writes `lib/brands.mjs` from `crawler/data/brands.json` and the
  allowlists (`node tools/brands.mjs`; the sync copies it to `SadimShieldBrands.sys.mjs`; `--check` fails when the file is old, and a test runs the same
  comparison). A brand is in only when one of its domains is verified (below). Every domain of a brand, verified or
  not, counts as its own, so a real site is never named. Words that are also ordinary words (`uber`, `booking`,
  `adib`, `dewa`, `emirates` and a few more, `EXCLUDED_TOKENS`) are left out. The crawler keeps its own, stricter
  copy of the matching in `shield/crawler/src/domain.mjs` because that file needs Node's URL parser and its own
  suffix table; the browser uses `Services.eTLD`.
- **Verified.** A domain is `verified` in `brands.json` on a date, with the page that shows it and the evidence: the
  domain is the official website on the brand's Wikidata entry, or the TLS certificate is issued to the organisation
  (an organisation-validated certificate names it), and the domain's own server answered. A domain linked or
  redirected from a verified one counts. A domain with neither anchor is `unverified`: kept, so a real site is never a
  candidate, but not checked. Four domains of the first list were wrong and are gone: `snb.com.sa` (an unrelated
  company; the Saudi National Bank is `alahli.com`), `ta.sa` (a personal site; Tawakkalna is
  `tawakkalna.sdaia.gov.sa`), `nbk.com.eg` (a link shortener's page) and `ube.com.eg` (does not resolve; the bank's
  Wikidata entry names `theubeg.com`, unverified). Checked on 2026-12-11 from one server in a data centre, so sites
  that block such addresses (several challenge pages) are verified by a certificate or Wikidata and an answer, or left
  unverified.
- **Settings.** "Warn me about look-alike sign-in pages" (`sadim.shield.lookalike`, on by default) under SShield's
  switch. "I trust this site" stores the permission `sadim-shield-lookalike` for the site's origin (the private session
  only, in a private window). There is no list of these sites in Settings yet; "Forget about this site" clears it.
- **Limits.** A homoglyph the table does not list is missed, and so is a brand that is not in the list: the list
  carries about a hundred. A brand's own site that the data does not name can be warned about by mistake (the person can
  trust it, and a pull request can add the domain). Only login and card fields start a check: a page that asks for
  an account number in a plain field gets no bar. Not measured: the cost of the field scan on a large page
  (UNVERIFIED; capped at 300 inputs per pass).
