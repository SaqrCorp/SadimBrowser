# SShield detection: finding dangerous sites without a ready-made list

This is the design and the record of the SShield crawler, the part of SShield that looks for dangerous sites itself
instead of copying other people's lists. It is public, so each claim says where it comes from. Labels:
**verified** (read or run in this repository), **reported** (a source outside this repository, with the address and the
date it was read), **inference** (my reasoning, not a source) and **UNVERIFIED** (not run).

Status (2026-12-11): the crawler is built in `shield/crawler/` and a second form of it, a Cloudflare Worker, in
`shield/crawler-worker/` (section 10.4). Neither has run against the real internet. Its tests
were written and are run by CI (`.github/workflows/shield-crawler-tests.yml`), not by the author. Every number in
section 10 about hosting is reported from the provider's own page. Section 11 says plainly what this cannot match.

Related: `docs/SHIELD.md` (the blocker and the signed lists), `docs/SHIELD.md` section 12 (the dangerous lists the
browser already reads), `shield/crawler/README.md` (how to run it by hand), `shield/crawler-worker/README.md` (the Worker, and what the owner
sets up once).

## 1. What this is, and what it is not

SShield already warns about sites on a list. A list only knows what someone else found first. The crawler adds the
finding: it discovers new sites, opens each one in a locked-down headless browser, looks for the things attacks have in
common, and writes the sites it is sure about into a list SShield can ship. It is a small version of what the big
services do, run on free infrastructure, with its decisions in the open.

What it is:

- A pipeline: discover, visit, judge, wait for a second look, publish files (section 4 to 8).
- Conservative on purpose. A wrong block of a bank or a shop is worse than a missed phishing page, so every rule leans
  towards "clean", and a site needs two separate runs to agree before it is listed (section 8).
- Honest about privacy. It treats heavy tracking and fingerprinting as a separate, non-blocking readout, never as a
  reason to block (section 5.11).

What it is not:

- Not a replacement for Google Safe Browsing's scale. Section 11 lists what a free crawler cannot match.
- Not a block on its own. The crawler never signs or ships a list. It writes files; the owner reads the evidence and
  signs with `shield/tools/sign.mjs` on the machine that holds the key (section 8.3).
- Not machine learning. There is no model and no training data. Each signal is a rule with a stated reason, so a person
  can read why a site was listed. A model is a possible later step (section 12), not part of this.

## 2. How the big services decide

Read first so the design copies what works and says what it cannot copy. All **reported**, read on 2026-12-11.

### 2.1 Safe Browsing

- Chrome's default (Standard) check works on hashes. The browser keeps a local database of short hash prefixes of
  dangerous addresses (4 to 32 bytes, mostly 4), asks the server for updates (`threatListUpdates` with a
  `minimumWaitDuration` and a checksum), and only on a local prefix match asks the server for the full hashes
  (`fullHashes.find`, up to 500 per request). Google's documentation says that "at no point does Google learn about the
  URLs you are examining". A client builds up to 30 host-suffix and path-prefix expressions from an address and checks
  each. Source: developers.google.com/safe-browsing/v4/update-api, /v4/local-databases, /v4/urls-hashing.
- The Lookup API is the opposite: the full address goes to Google. Source: developers.google.com/safe-browsing/v4/lookup-api.
- Version 5 keeps the 4-byte prefix search (`hashes.search`), adds a local "Global Cache" (`gc-32b`) of likely-benign
  sites that are not checked unless they are in a list, names its lists `se-4b`, `mw-4b`, `uws-4b` and `pha-4b`
  (social engineering, malware, unwanted software, potentially harmful apps), and offers an optional real-time mode that
  sends full URLs ("No URL Confidentiality") or, with Oblivious HTTP (RFC 9458, a relay such as Fastly), hides the
  sender. Source: developers.google.com/safe-browsing/reference, /reference/Local.Database, /reference/Real.Time.Mode,
  /ohttp/reference.
- Chrome's real-time check, announced March 2024, uses 4-byte prefixes through a privacy server on Fastly's relay. Before
  it, the local list was updated every 30 to 60 minutes, and Google said the majority of phishing sites live under 10
  minutes. Source: security.googleblog.com/2024/03/blog-post.html.
- Enhanced Protection is different: Chrome sends the URL and a sample of page content, and visual features, to Google.
  Google says Enhanced users are "ten times safer" and that more than a billion users had it on in 2025. A small model
  (Gemini Nano, Chrome 137, Enhanced only) looks at pages for tech-support scams. Source: support.google.com/chrome/answer/9890866,
  /13844634; blog.google/security/using-ai-to-stop-tech-support-scams-in/ (2025-05-08);
  blog.google/security/our-latest-defenses-against-evolving-web-scams/.
- Chrome also runs a client-side phishing model in the render process (Chromium's Safe Browsing design document).
- The data behind it is large: Google's Web Risk page says it protects "over 5 billion devices" and checks "over 10
  billion URLs and files daily". Source: cloud.google.com/security/products/web-risk.
- The terms matter for Sadim: the Safe Browsing API is "non-commercial use only"; a product that is commercial needs Web
  Risk, which is free to 100,000 `uris.search` calls a month and then $0.50 per 1,000 (`hashes.search` is $50 per 1,000).
  Source: developers.google.com/safe-browsing/terms; cloud.google.com/web-risk/pricing.

### 2.2 Firefox and Sadim

Firefox uses the same service through its URL classifier: phishing and malware features, version 4 and version 5
providers, and a Google key. Read from Mozilla's source (`toolkit/components/url-classifier/SafeBrowsing.sys.mjs`,
mozilla-firefox/firefox, main): when the key is missing, the code logs "Missing Google SafeBrowsing API key, clearing
updateURL and gethashURL." A fork without a Google key therefore has no Safe Browsing at all. That is the reason SShield
has its own lists, and the reason this crawler exists.

### 2.3 Edge

Microsoft Defender SmartScreen works from the reputation of URLs and a dynamic list of reported sites, plus
application reputation; Edge sends the URL to the service (learn.microsoft.com, Defender SmartScreen overview and the
Edge deployment page). Named here only as a technical reference for the same idea.

I found no official figure for how many warnings Chrome or SmartScreen show per week, so none is quoted.

## 3. Where Sadim stands

| Layer | Source | Status |
| --- | --- | --- |
| Ads and trackers | EasyList, EasyPrivacy, uAssets and others through SShield (`docs/SHIELD.md` section 4.2) | built |
| Dangerous sites, from a list | Phishing.Database domains and links, cleaned and signed by the SShield server job (`docs/SHIELD.md` section 12, pull request 3) | built, not live until the signing key is pinned |
| Dangerous sites, found by Sadim | this crawler | built, never run live |
| Google Safe Browsing | optional, needs a Google key | not set |

The list and the crawler are two sources of one kind of entry. The crawler's output goes through the same cleaning
(`shield/tools/dangerous.mjs`, with its allowlist) before it ships.

## 4. One visit

`shield/crawler/src/browser.mjs`. Everything the crawler decides on comes from one rendered visit, called a capture.

Rules of a visit (**verified** by reading the code; the integration tests in `shield/crawler/test/browser.test.mjs`
exercise them in CI):

- A fresh browser context per site: no cookies, storage, service workers or permissions. No dialog is answered.
- Only GET, HEAD and OPTIONS leave the browser. Any other request is recorded and answered with an empty 204, so a
  skimmer's POST is seen and never sent. Forms are never submitted.
- Names are resolved by the crawler first and refused if any answer is a private, loopback, link-local, shared or
  reserved address (`isPrivateAddress`). A page cannot send the crawler into the runner's network.
- A download is read for its hash and first 16 bytes, then deleted. Nothing is executed.
- A visit stops at the first limit: 20 s to load, 60 s in all, 300 requests, 60 scripts (`config.mjs` `LIMITS`).
- The user agent is the browser's own with "Headless" removed, the language is English, the clock is UTC. After the
  first visit comes a second one as "SShieldBot" (`BOT_USER_AGENT`), which names itself and links to this repository.
  The difference between the two is the cloaking signal (section 5.8).
- At most two clicks, only on a button whose words ask for it ("I'm not a robot", "Verify") on a page whose own text
  asks for a verification step. At most one marker typed into one field, never submitted, with a watch on where it goes
  (section 5.3).

A script inside the page (`collector.mjs`) records, before any page script runs: clipboard writes, base64 decodes,
canvas drawing, font measuring, WebAssembly instantiation, worker creation, WebRTC, audio and battery use, CPU-count
reads, `window.open`, `document.write` and scripts added at run time. It records calls; it changes no result a page
sees.

## 5. Signals

Each signal returns `{id, strength, score, blocking, evidence[]}` (`signals.mjs`). Strength is decisive (enough alone),
strong, medium or weak. Evidence is a list of plain sentences that end up in the public evidence file.

Status in the table: **built** means the code and a test exist. **Designed** means described here and not built.

| # | Attack | How it works (source) | Signal | Strength | Status |
| --- | --- | --- | --- | --- | --- |
| 5.1 | Look-alike domain | Typosquats, homoglyphs, brand plus a keyword, the brand's own name left of another domain (dnstwist's fuzzers: addition, bitsquatting, cyrillic, homoglyph, hyphenation, insertion, omission, plural, repetition, replacement, subdomain, transposition, vowel-swap, dictionary, tld-swap) | `lookalike-domain` | medium, capped at 55 | built |
| 5.2 | Brand impersonation | A page that asks for a password or card under a brand's name on a site that is not the brand's (Phishpedia, USENIX Security 2021: logo plus domain consistency) | `brand-impersonation` | strong or medium | built, text and image names only; logo matching designed |
| 5.3 | Where credentials go | Kits send them to a Telegram bot, a webhook or another site (KnowBe4 and StalkPhish write-ups of Telegram exfiltration) | `credential-exfiltration`, `input-leak` | strong; decisive when a typed marker leaves | built |
| 5.4 | Browser in browser | A drawn window with a fake address bar (mrd0x, Kaspersky) | `browser-in-browser` | strong or medium | built |
| 5.5 | Hidden code | Generated names, packed bodies, decode-then-run, encoded blobs (Veracode: base64 5.32 bits per character, RC4 6.107, URL-encoding 3.094, English about 4.18; Zscaler: benign whole pages 5 to 6) | `obfuscated-script` | weak or medium, capped at 30 | built |
| 5.6 | Injected scripts, skimmers | Scripts added at run time from odd hosts; card readers that send (Sansec SVG onload skimmer, Malwarebytes favicon loader) | `injected-script`, `skimmer-script` | medium, strong | built for scripts; SVG onload and favicon loaders designed |
| 5.7 | Redirect chains | Traffic distribution systems and shorteners before the landing page (Avast on Parrot TDS, Proofpoint on SocGholish) | `redirect-chain` | weak or medium | built |
| 5.8 | Cloaking | The page shows a crawler something else (CrawlPhish: 112,005 sites, 8 cloaking types; PhishFarm: cloaking cut blacklisting by more than 55 percent) | `cloaking` | weak or medium | built for the crawler-versus-visitor difference; other types designed |
| 5.9 | Paste-a-command lures | ClickFix: the page copies a command, tells the visitor to press Win+R (Microsoft, 2025-08-21: `clipboard.writeText`, `execCommand`, powershell, mshta, rundll32, wscript, curl, wget, iex, irm, iwr) | `clipboard-lure` | decisive with the lure text, else strong | built |
| 5.10 | Fake updates and drive-by downloads | A program offered as an update (Rapid7 and SANS: `ChromeSetup.exe`, zip with `.js`, HTA) | `executable-download` | strong or medium | built |
| 5.11 | Browser miners | Wasm, workers, stratum (MineSweeper, CCS 2018: Wasm crypto-op counts, workers, stratum; URL randomization defeats blacklists) | `cryptominer` | decisive with a pool host, else medium | built |
| 5.12 | Heavy tracking, fingerprinting | Canvas, font, WebRTC heuristics (Englehardt and Narayanan: canvas at least 16 px, at least 2 colors or 10 characters, no save or restore; fonts at least 50; prevalence among the top 1,000: canvas 5.10 percent, canvas font 2.50 percent, WebRTC 0.60 percent) | `tracking-density` | never blocking | built |
| 5.13 | New certificate | A site's certificate issued in the last 3 days | `fresh-certificate` | weak, only counted next to another signal | built |

Notes on the table:

- **5.1** compares each label of a host with each brand's tokens after folding look-alike letters (`skeleton`: Cyrillic
  and Greek letters, `1 i l`, `0 o`, `rn m`, `vv w` and so on, after UTS #39's idea of a confusable skeleton). A mixed
  Latin and Cyrillic or Greek label adds 10, a cheap and much abused suffix adds 5. A short brand word (four letters or
  fewer, such as `nbe`) matches only as a whole word, so `unbelievable.com` is not a look-alike of the National Bank of
  Egypt. Chromium (`docs/idn.md`) and Firefox (IDN display algorithm) apply their own rules to how an address is shown;
  this signal is about the registered name, not the display.
- **5.2** needs both a credential field and the brand's name in the title or first lines. A payment network's name in
  the lead of a checkout page does not count: it is on every shop. The brand list (`data/brands.json`, 117 brands:
  Egypt, Saudi Arabia, the Emirates, Kuwait, Qatar, Oman, Bahrain, Jordan, Palestine, and global banks, wallets, mail,
  shops, delivery and games) says where each brand's real sites are. Each domain is `verified` (checked on a date,
  with the page and the evidence: the brand's Wikidata website entry or a TLS certificate issued to the organisation,
  and an answer from the site) or `unverified` (kept so a real site is never a candidate; 150 and 27 domains on
  2026-12-11). The browser's look-alike warning (`docs/SHIELD.md` 12.7) uses the same list, brands with a verified
  domain only.
- **5.3** `input-leak` is the strongest evidence the crawler can get without a tester: it types a marker (or a test
  card number, `4111111111111111`, when the field looks like a card field) into one field, never submits, and watches
  the network. If the text leaves for an unknown site, a script is reading what visitors type. A tracker or the page's
  own site is not counted (a tracker receiving typed text is a privacy finding, `typedTextToTrackers`).
- **5.5** A minifier makes code short and dense; it does not make `_0x1a2b` names, rotate a string array with `push` and
  `shift`, wrap a body in `eval(function(p,a,c,k,e,d)`, or decode and run in one step. Those are the features. Entropy
  alone is not used as a verdict: Veracode notes that obfuscated strings are not alone indicative, and benign pages
  reach 5 to 6 bits (Zscaler). It is one feature among several, on a long literal only (800 characters or more, at
  least 5.2 bits).
- **5.9** The lure text, the copied command and the page's own words are all required for a decisive result. A command
  with no lure is strong. A lure with a copy of harmless text is medium. The lists of words and binaries come from the
  Microsoft write-up; the exact Unix pipelines are my own (**inference**).
- **5.11** The pool and miner words are in `data/miners.json`. The list is short on purpose; SShield's harmful lists
  carry the long tail. Not sourced: the particular words, which are the well-known browser miners' names (**inference**).
- **5.12** is reported separately in every result as `privacy` with a level (`normal`, `elevated` at 15 tracker domains,
  `heavy` at 30) and a list of techniques. Tracker domains come from the lists SShield already ships
  (`shield/sources.json`). The score is capped at 30 and the signal is never blocking: a site that tracks you heavily is
  not a dangerous site.

Designed and not built (each is a known gap, section 11):

- Logo and layout matching against a brand (Phishpedia's approach). The code accepts image hashes per brand
  (`assetSha256`) and compares them; the data is empty, so the check never fires.
- Visits from other countries or networks, and referrer-dependent pages (a kit that only shows its page to a visitor
  who arrived from an ad or a mail link). **inference**: this is the cloaking a single runner cannot see.
- CAPTCHA gating as a cloak (**inference**, not sourced), and Keitaro specifics (not sourced).
- Exploit kits and scripted attacks on the browser itself. The crawler does not look for them.

## 6. Finding sites to visit

The crawler cannot visit the whole web. It visits what is likely to be new and likely to be an attack.

### 6.1 Sources

1. **Certificate Transparency.** A phishing site needs a certificate, and certificates are logged in public. The
   crawler reads the newest entries of up to three logs per run (RFC 6962: `get-sth`, `get-entries`; each entry is a
   `MerkleTreeLeaf` holding a certificate or a precertificate, whose poison extension has OID `1.3.6.1.4.1.11129.2.4.3`),
   takes the names in each certificate, and keeps only those that look like a protected brand (section 5.1). The
   certificate reader is a small DER parser in `ct.mjs`, no package.
   - The log list is Google's `https://www.gstatic.com/ct/log_list/v3/log_list.json`: `operators[].logs[]` with a
     `url`, a `state` (`usable`, `readonly`, `retired`, `qualified`) and a `temporal_interval`. Only usable logs whose
     interval holds today are read.
   - RFC 6962 sets no limit on the entries a log returns per request. **Reported in practice**: about 32 for Google,
     about 256 for Let's Encrypt, DigiCert and Sectigo, and about 1,024 for Cloudflare (a ct-policy thread, 2025-10-04);
     a test of Google's returned 32 and Cloudflare's 256. The crawler asks for 256 and takes what it gets.
   - A newer API, `static-ct-api` (c2sp.org/static-ct-api), serves checkpoints and tiles of 256 hashes instead of
     `get-entries`. Chrome's log policy requires it for logs applying from 2027, while RFC 6962 logs are allowed before.
     The crawler reads RFC 6962 logs only. When those logs retire, `ct.mjs` needs a tile reader (**designed**, not built).
   - RFC 9162 (CT version 2) is experimental and not used.
2. **crt.sh** as a backup, off by default: one query per brand token, a handful per run. crt.sh is rate limited
   (a Sectigo staff post of June 2023: 5 requests a minute per address, 5 concurrent database connections; 502 errors
   are common), so a failure is logged and skipped.
3. **Feeds.** The hosts that Phishing.Database (MIT) lists as active, only those not seen before. The Worker's feed
   job also reads its `phishing-domains-NEW-today.txt` (3 hosts when read on 2026-12-11) and a few active hosts as a
   cross-check. The first read is a
   baseline: everything becomes "seen" and ten sampled hosts are visited as a cross-check. A feed entry is a lead, never
   a verdict: the crawler renders it like any other host, and a clean result is a probable false positive.
4. **Reports.** The warning page's "report a mistake" and a report of a dangerous site. The command line reads them
   from a file as JSON or JSON lines (`{url, type: "dangerous" | "not-dangerous", at}`). The Worker takes them from its
   own form (section 10.4): a "dangerous" report puts a host in the queue at high priority, a "mistake" report goes to a
   list for a person and makes the crawler look again sooner. A "not dangerous" report on the command line takes a
   listed host off the list for 7 days (section 8). One person can neither add a site nor keep one listed.

Not used, on purpose:

- **CertStream.** The public server is not dependable (its own issue 114 says "only for demo or testing" and reports that
  the data stopped on 2025-03-15; its `/latest.json` newest entry was from 2025-10-31 when tested on 2026-12-11). `certstream-server-go` and `certstream-server-rust` are self-hosted alternatives; running a server is
  a decision for the owner (section 12).
- **OpenPhish.** Its terms forbid commercial use, including security operations. **abuse.ch (URLhaus)**: its API terms
  allow free use for not-for-profit work only (`docs/SHIELD.md` section 4.3, added by pull request 2). The crawler refuses both
  (`REFUSED_HOSTS` in `feeds.mjs`), as the list tools do. PhishTank is free, including commercial use of its API, with
  rate limits; it is not used yet.
- **phishing_catcher** (x0rz) is a good model of a name-based scorer (suspicious TLD +20, entropy times 10, keyword
  weights, Levenshtein distance 1 to a keyword of weight 70 or more adds 70, thresholds 65, 80 and 90) but it is GPLv3.
  Nothing was copied; the scoring here is written from the ideas.

### 6.2 The queue

A run visits at most `--limit` sites (default 20, never more than 100; the workflow cannot raise it). The queue takes
second checks of pending hosts first, then reports, then candidates from CT, then feeds, one from each in turn. The
allowlist and private names are dropped before the queue is built. A run stops at its time budget (30 minutes).

The Worker's queue is a D1 table with one row per host and a priority: a second check of a pending host 1000, a
"mistake" recheck 900, a report 800, CT and feed candidates 100 plus their look-alike score (0 to 100). A host visited in
the last 7 days (6 hours for a report) is not queued again, and the queue holds at most 3,000 rows.

## 7. From signals to a verdict

`verdict.mjs`. Scores add (blocking signals only, capped at 100).

- **malicious**: a score of 80 or more, and either one decisive signal, or at least two different signals of which one
  is strong. "High confidence" is a decisive signal or a score of 90 or more.
- **suspicious**: a score of 35 or more. It never blocks; it goes to `crawler-notices.json`.
- **clean**: everything else, and every host on the allowlist, whatever the page does.
- **inconclusive**: the page did not load (DNS, timeout, budget, crash). It neither confirms nor clears anything.

```js
if (score >= SCORING.malicious && (decisive || (distinct >= SCORING.minSignals && strong))) {
  verdict = "malicious";
} else if (score >= SCORING.suspicious) {
  verdict = "suspicious";
}
```

The numbers are in `config.mjs` and come from no training data. They are starting points chosen so a bug or a surprise
leans towards "clean". A signal that throws is recorded as a zero-score error and skipped; it cannot decide anything.

Worked example from the tests: a login form on `nbe-secure-login.example` titled "National Bank of Egypt - Login" that
posts to a Telegram bot gets a look-alike of 28, an impersonation of 45 and an exfiltration of 45, three different
signals, two of them strong: malicious with high confidence.

## 8. Not listing the wrong site

### 8.1 What can never be listed

`guard.mjs`. A host is refused, whatever the verdict, when:

- it is on the allowlist (`data/allowlist.json`, about 270 domains: the large sites, payment processors, CDNs and cloud
  hosts people depend on) or is a protected brand's own domain;
- it ends in a government, education or military suffix (`gov`, `edu`, `mil`, `int`, `gov.eg`, `gov.sa` and others).
  Only a person lists those;
- it is a public or shared-hosting suffix itself (`pages.dev`, `github.io`, `com.eg`), which would name every site
  under it. A single customer host under one (`evil.pages.dev`) can be judged and listed alone;
- it is an IP address, a private address, or a local name.

The crawler judges hosts, not URLs. That is deliberate: a rule must not be wider than the evidence. SShield's own
dangerous lists also carry link hashes; the crawler does not.

SShield's lists have their own allowlist (`shield/allowlist.txt` in pull request 3, with "whole" and "shared" entries).
The crawler's file is separate. They should become one file (section 12).

### 8.2 Two checks, expiry and appeal

`store.mjs`. State survives between runs in `state.json`.

```
 first malicious run  -> pending
 a different run, at least 30 minutes later, malicious again -> confirmed (listed)
 confirmed, confirmed again by a later run -> reconfirmed, expiry moves 14 days on
 confirmed, not seen again -> off the list after 14 days
 confirmed, two clean checks from two runs -> released
 pending, clean -> dropped; pending, not confirmed in 3 days -> dropped
 a "not dangerous" report -> cleared for 7 days; the second report -> review (only a person lists it again)
```

A second run is not the same run run twice: it has a different run id and starts at least 30 minutes after the first
malicious check. This is to survive a site that is briefly compromised, a bad network, and a one-off bug.

Suspicious sites are written to `crawler-notices.json` with `"blocks": false`. Nothing blocks on them.

### 8.3 What the crawler hands on

Written to the run's folder (`out/`), uploaded as the artifact `crawler-output`:

| File | Content |
| --- | --- |
| `crawler-dangerous.txt` | Confirmed hosts, one bare host per line, `#` comments: the format of an `entries: "hosts"` source in `shield/sources.json`, which `shield/tools/dangerous.mjs` reads and cleans against the allowlist |
| `crawler-evidence.json` | For each listed host: when first seen, every check (run, time, verdict, score) and the evidence sentences. Public, so a decision can be checked |
| `crawler-notices.json` | Suspicious hosts. Not for blocking |
| `emergency-entries.json` | The newest confirmations for `shield/tools/emergency.mjs`, with a reason in English and Arabic. `{"dangerous": host}` entries get the warning page; `--emergency-form rule` writes `{"rule": "||host^"}` entries for a build whose emergency tool has no dangerous kind (the version on `main` today) |
| `results.jsonl` | Every visit: verdict, score, signals, the redirect chain, the privacy readout |
| `state.json` | What the next run needs |

It signs nothing and publishes nothing. The owner reads `crawler-evidence.json`, then builds and signs with the tools
that already exist (section 10.3).

## 9. The numbers in one place

All in `shield/crawler/src/config.mjs`; none comes from data. The two tests that name them
(`tests/shield/crawler.test.mjs`) keep this document in step.

| Number | Value |
| --- | --- |
| Malicious score | 80 or more |
| Suspicious score | 35 or more |
| High confidence | decisive, or 90 or more |
| Second check | a different run, at least 30 minutes later |
| Pending lifetime | 3 days |
| Listed lifetime | 14 days unless confirmed again |
| Cleared by a report | 7 days; twice means a person decides |
| Maximum list size | 20,000 hosts, newest confirmations first |
| Visit | 20 s to load, 60 s in all, 300 requests, 2 clicks |
| Batch | 20 sites by default, 100 at most |
| Privacy levels | elevated at 15 tracker domains, heavy at 30; score capped at 30 |

## 10. Running it for free

### 10.1 What it costs to run

**inference** (not measured; the crawler has not run live): a visit is two page loads (visitor, then crawler), each
with up to 3 s of settling and 1.5 s of probing. About 6 to 10 seconds a site, so 20 sites in about 3 minutes and 100 in
about 15, plus about a minute to install Chromium.

For the Worker, one visit is one page load with the crawler's own user agent, up to 12 s to navigate and 1.5 s to
settle and probe: **inference** 5 to 8 s a site on a live host, with 3 pages open at once in one browser. Most queued
hosts are dead (phishing is taken down within hours), and a plain HTTP request finds that out at no browser cost.

### 10.2 Where it can run

All numbers **reported** from the provider's own pages on the date shown.

| Place | What the free plan gives | Fit |
| --- | --- | --- |
| GitHub Actions, public repository | Standard runners are free in public repositories. A job runs up to 6 hours, a workflow run is kept 35 days, the Free plan allows 20 concurrent jobs. Scheduled workflows in a public repository are disabled after 60 days without repository activity; the shortest cron interval is 5 minutes (docs.github.com) | The only free place that runs a full Chromium. See the terms below |
| Cloudflare Workers, Free | 100,000 requests a day, 10 ms CPU a request and for each Cron Trigger, 50 subrequests, 100 Workers, 5 Cron Triggers, 128 MB, 64 MiB worker size (developers.cloudflare.com/workers/platform/limits, 2026-11-25) | Cannot run a browser. Might read a few log entries; 10 ms of CPU is little for parsing certificates (**inference**) |
| Cloudflare Workers KV, D1, R2, Free | KV 100,000 reads and 1,000 writes a day, 1 GB; D1 5 million rows read and 100,000 written a day, 5 GB; R2 10 GB a month, 1 million Class A and 10 million Class B operations a month, no egress fee (developers.cloudflare.com/workers/platform/pricing, /r2/pricing, 2026-12-08) | Room to host the lists and the state. Not for crawling |
| Cloudflare Browser Run (before: Browser Rendering), Free | 10 browser minutes a day, 3 concurrent browsers, 1 new browser every 20 s, 60 s inactivity timeout (`keepAlive` 10 s to 20 min), REST API 1 request per 10 s, `/crawl` 5 jobs a day of 100 pages; past the day's minutes the answer is `429 Browser time limit exceeded for today`, reset at the UTC day (developers.cloudflare.com/browser-run/limits, 2026-12-11). Time is the browser session's life, so a session is closed as soon as work ends. The Workers binding's `script()` runs a function in an isolated Worker next to the browser, 60 s by default and 120 s at most (developers.cloudflare.com/browser-run, 2026-12-11) | Used by the Worker (section 10.4): the page work runs there, so the Worker's own CPU is not spent on pages. Requests are always identified as automated and carry headers that cannot be removed, so it can only show the crawler's view of a page, never a visitor's. Whether `script()` is open to the Free plan is **UNVERIFIED** |
| Cloudflare D1, Free | 5 million rows read and 100,000 rows written a day, 5 GB for the account, 500 MB a database, **50 queries per Worker invocation (a `db.batch()` counts as one)**, 100 bound parameters a query; limits reset at 00:00 UTC (developers.cloudflare.com/d1/platform/limits, 2026-12-11) | A run uses about 25 queries (**verified** on a test database: one run of 18 hosts used 24; a test keeps it under 40), and writes about 100 rows |
| Cloudflare Workers, Free, in detail | 10 ms CPU per HTTP request and per Cron Trigger (time waiting for the network or the database is not counted), 50 subrequests per invocation (a D1 query counts as one), 5 Cron Triggers for the account, 100,000 requests a day, a cron run may last 15 minutes of wall time (developers.cloudflare.com/workers/platform/limits, 2026-12-11) | The Worker uses one Cron Trigger. Certificates are not read in it: parsing them takes CPU that is not there (**inference**, not measured) |

GitHub's terms are the open question. The Additional Products terms (effective 2026-08-27) say Actions on GitHub-hosted
runners "should not be used for ... any other activity unrelated to the production, testing, deployment, or publication
of the software project associated with the repository", and also bar cryptomining and undue burden; the Acceptable Use
Policy (sections 4 and 9) bars excessive automated bulk activity. A crawler that tests Sadim's own protection and
produces a list that Sadim publishes is arguably within "production ... or publication of the software project"; a
standing crawl of thousands of third-party sites is a harder case. I could not find a rule that names crawling. This is
a gray area, not a clear yes or no. So the workflow:

- runs only when someone starts it (`workflow_dispatch`), with no schedule;
- visits small batches (20 by default, 100 at most) at a pace of a few seconds a site;
- identifies itself in the user agent and links to this repository;
- has the owner decide whether to schedule it, move it to a runner the owner controls, or use another provider.

Cloudflare's self-serve terms (cloudflare.com/terms, 2025-09-12) bar undue burden and facilitating phishing; its
Developer Platform terms (2026-09-28) bar volumetric attacks. I found no rule against scanning, but the crawler's
visits to third-party sites would come from Cloudflare's addresses and be marked as bots there.

### 10.3 The workflow and the runbook

`.github/workflows/shield-crawl.yml` (by hand only; the job has read access to contents and to Actions, nothing else):

1. Start it from the Actions tab: set the number of sites; CT, crt.sh and feeds can each be turned off.
2. It downloads the previous successful run's `crawler-output` artifact to keep the state (`gh run download`, so the
   artifact has to be there: it is kept 30 days; after longer the crawler starts fresh).
3. It fetches SShield's tracker lists (for the privacy readout), runs the crawl and uploads `crawler-output`.
4. The owner downloads the artifact and reads `crawler-evidence.json`. For each host: does the evidence show an attack?
   Open the site in a throwaway browser profile if in doubt. Anything wrong goes in the allowlist.
5. Add `crawler-dangerous.txt` as a source of `shield/sources.json` (`"category": "dangerous", "entries": "hosts"`), or
   hand `emergency-entries.json` to `shield/tools/emergency.mjs`, then build and sign with `shield/tools/build.mjs` and
   `sign.mjs` on the machine that holds the key.

One host by hand: `cd shield/crawler && npm ci && npx playwright-core install chromium && node src/cli.mjs analyze
https://example.org/`.

### 10.4 The Worker: where it runs now

`shield/crawler-worker/` is the crawler as a Cloudflare Worker, `sadim-shield-crawler`, deployed by
`.github/workflows/shield-crawler-deploy.yml` (off until the repository variable `SHIELD_CRAWLER_ENABLED` is `true`).
It costs nothing: every number below is a Free plan limit (section 10.2). It runs beside the GitHub workflow of 10.3,
which stays as the by-hand tool.

- **One Cron Trigger**, every 2 hours (12 runs a day, so a host's second check comes sooner). A run takes a lease in D1 (no two runs overlap), reserves its
  share of the day's browser time, takes the most urgent hosts, asks each by plain HTTP whether it answers, opens the
  ones that do in one browser, folds each verdict into the list's life and saves everything in one batch.
- **A browser-minute counter in D1** (`src/budget.mjs`). The day is the UTC day, as the provider counts it. A run
  reserves `min(90 s, what is left of the 8 minutes / runs left today)` before it starts and settles the real time
  after, using the larger of its own clock and the provider's `X-Browser-Ms-Used`. A run that dies keeps its whole slice
  counted. Eight of the ten free minutes are used, so idle tails and clock differences cannot reach the limit. A `429`
  from the provider blocks the rest of the day.
- **Page analysis runs in the browser's Worker.** `build/bundle.mjs` joins `shield/crawler/src/runner.mjs` and every
  file it imports, with the allowlist, brands and miners, into one function that Browser Run's `script()` runs. The
  Worker receives a compact verdict (signals and evidence, a few kilobytes), so its 10 ms of CPU go to the database.
  Nothing is copied: `shield/crawler/src` is the one source, and a test runs the joined script and the modules against
  the same fixtures in one Chromium and requires identical verdicts.
- **One load, no cloaking check.** Browser Run marks its requests as automated, so the Worker does one visit as the
  crawler and has no "visitor" load. The comparison of section 5 stays a command line feature.
- **Downloads** are recorded by name and address and never read (the context does not accept downloads).
- **Candidates** come from a GitHub job (`.github/workflows/shield-crawler-feed.yml`, every 3 hours,
  `shield/crawler-worker/tools/feed.mjs`): the newest entries of up to 6 CT logs (20,000 entries or 40 s each), kept if
  they look like a protected brand, best look-alike first, and Phishing.Database's new hosts. A sample of its active
  hosts is added too, from 5 to 60, larger when the Worker's queue has room (`GET /status`). It visits no site. It
  pushes to `POST /candidates`; the Worker checks each host again with the same guard. The job keeps the logs'
  positions and, for a log that answered `429`, when it may be read again (3 hours later) in the Worker (`/state`).
  The job fails, so GitHub mails the owner, when the Worker's last run is over 7 hours old or failed.
- **Reports** (`POST /report`, section 12 decision 7). Turnstile and an Origin check guard it; it fails closed. Host
  only; 5 reports a day for an address (kept as a keyed hash for two days) and 300 for the form.
- **Output.** `GET /verdicts.txt` and `/verdicts.json` with a bearer token (`SHIELD_CRAWLER_TOKEN`): only hosts that
  passed two checks from two runs at least 30 minutes apart and have not expired, still passing the guard. The export is
  built once a run and stored, so a request reads one row. The Worker never signs and holds no signing key.
- **Using it.** `shield-publish.yml` needs a source in `shield/sources.json` and the token in the fetch step; the exact
  lines are in `shield/crawler-worker/README.md`. It was not edited here.

What the limits give (**inference**, not measured, since nothing has run): about 8 minutes a day over 6 runs is 80 s a
run; a run spends about 12 s on start and overhead, and a live host takes 5 to 8 s with 3 open at once, so roughly 8 to
12 live hosts a run and **about 40 to 70 a day**; the cap is 18 hosts a run, 108 a day. Rows written a day stay in the low
thousands against 100,000. Treat all of it as a guess until a week of `GET /status` numbers exists.

## 11. What a free crawler cannot match

The honest list. Each line says what Google (or another large service) has and what SShield does instead.

| They have | Why it matters | SShield's answer |
| --- | --- | --- |
| Billions of devices reporting what they see (over 5 billion protected, over 10 billion URLs and files checked a day, Google's Web Risk page) | A new attack is seen by someone within minutes | Cannot match. Reports from the warning page, and CT, find sites in hours rather than minutes |
| Signed-in telemetry and Enhanced Protection, which send URLs, page content samples and visual features | Ground truth on what real visitors see | Cannot match, by design: Sadim sends nothing about what a user visits |
| Crawlers from many networks and countries, with real browser fingerprints | Beats cloaking by IP, country or device | One datacenter address. Cloaked pages are missed. The visitor-versus-crawler comparison catches the cloaks that react to the user agent only |
| Referrer-aware visits (the ad or mail click that leads to a page) | Many kits only show the attack to a visitor who came from a particular link | Not covered (section 5, designed). **inference** |
| Models trained on large labelled sets (client-side phishing detection, visual similarity, Gemini Nano on Enhanced) | Catches attacks no rule names | Rules only. A reader can check every decision; a rule only catches what its writer thought of |
| Human review at scale | Fewer false listings | Two independent checks, expiry and an allowlist; a person signs every list |
| URL expressions: every host suffix and path prefix of a page looked up in the list | A listed directory or a listed page under another query is caught | Done on this device for the dangerous lists (`docs/SHIELD.md` 12.3): up to 30 hashes per page load. Not done: Safe Browsing's repeated percent-unescape |
| Client-side checks on the page (a login or card field on an address that imitates a brand) | Catches imitations on no list yet | Done for the address only, on this device, with no request and no log: a bar over the page (`docs/SHIELD.md` 12.7). Not done: reading the page's content or its look, and brands outside the list of about a hundred |
| Real-time checks of every page load | Closes the window between a site going live and a list update; the majority of phishing sites live under 10 minutes (Google, 2024) | Cannot match. A 6-hour bundle and 30-minute emergency rules are the floor; most short-lived sites will be gone before they are listed |

What this means in practice: the crawler's best catches are the slower, broader attacks (look-alike sites that live for
days, ClickFix pages, fake updates, miners, skimmers on shops) and the new ones nobody has listed. It will miss short
phishing pages, cloaked pages and anything behind a login. Run beside the list, it narrows the gap; it does not close it.

## 12. Decisions left for the owner

1. **Where to run.** Built for both: the Worker on Cloudflare (section 10.4, the automatic one, 10 browser minutes a day,
   bot-labelled) and the by-hand GitHub workflow (gray area, section 10.2). A runner the owner controls would lift both
   limits.
2. **Whether to schedule it.** The by-hand workflow has no schedule. The Worker is the scheduled one, and its feed job
   on GitHub is a schedule too (it reads public CT logs and one feed and visits no site). A schedule on a public
   repository is paused after 60 days without repository activity (reported).
3. **The signing key**, which is still not made (`docs/SHIELD.md` section 11). Nothing here ships until it is.
4. **One allowlist.** Merge `shield/crawler/data/allowlist.json` and `shield/allowlist.txt` into one file and one
   reader after pull request 3 lands.
5. **Brand domains.** On 2026-12-11 each domain in `data/brands.json` was checked against Wikidata, the site's TLS
   certificate and the site itself, from one data-centre address. 150 are `verified`; 27 stay `unverified` (the site
   blocks that address or no second source names it) and need a person to confirm them against the brand's own site,
   as do the 9 brands with no verified domain (`egyptgov`, `jumia`, `talabat`, `noon`, `careem`, `zatca`, `uaepass`,
   `trezor`, `phantom`). Four domains were wrong and were removed (`docs/SHIELD.md`
   12.7). A wrong domain makes a real site a candidate, never a listed site (the allowlist and the second check stand
   between), but it is noise.
6. **Feeds.** Phishing.Database only, as in the list pipeline. PhishTank is a possible addition (free, rate limited).
7. **Reports.** The warning page's "report a mistake" opens the Worker's report page (`sadim.shield.dangerous.reportURL`),
   in Arabic and English, with no account. A person is checked with Turnstile; the page takes a bare host and a kind,
   keeps the host, the kind and the date, and keeps the sender's address only as a keyed hash for about two days. A
   "dangerous" report is a lead: the crawler visits the host first, and two checks still decide. A "mistake" report
   never unblocks anything: it goes to `GET /reviews.json` for a person, and the crawler looks again sooner if it holds
   the host; only two clean checks from two runs release it. The GitHub issue form stays as a second way. Open: who
   reads `/reviews.json`, and how often.
8. **Machine learning.** Not started. If it is wanted, the evidence files this crawler writes are the labelled set.
9. **A CT server.** Self-hosting `certstream-server-go` or `-rust` would give a live stream; it needs a machine that
   runs all day.
10. **Publishing the Worker's list.** The one-time setup and the lines `shield-publish.yml` needs are in
    `shield/crawler-worker/README.md`. Until they are added, the Worker's verdicts reach nobody.

## 13. Tests and what was not verified

- `shield/crawler/test/` (Node's test runner, no package): domain and look-alike logic, the certificate reader on a
  throwaway certificate, log selection and paging with a fake server, feeds and reports, obfuscation features, every
  signal with a positive and a negative case, verdicts, the whole list lifecycle, the published files, and an
  end-to-end run through a real headless Chromium with every address served from a fixture.
- `tests/shield/crawler.test.mjs`: the package is pinned and listed in `docs/DEPENDENCIES.md`, the crawl workflow cannot
  be scheduled or write, the data files are valid, and this document quotes the same numbers as the code.
- `shield/crawler-worker/test/` (Node's test runner and `node:sqlite` in place of D1): the browser-minute counter never
  passes its cap and blocks the day on a 429, the queue's order, dedupe and caps, the two-check lifecycle through the
  database, the export holding only confirmed and unexpired hosts, token checks, the report form (host only, Turnstile
  failing closed, per-address and daily limits, a mistake never touching the list), the report page's policy, and the
  joined browser script against the command line's modules in a real Chromium.
- `.github/workflows/shield-crawler-tests.yml` runs all of them.
- **UNVERIFIED** about the Worker: that `script()` is open to the Free plan; whether the isolated Worker that runs the
  script has a CPU or API limit the joined script exceeds; how Browser Run counts a session's minutes against the
  counter's numbers (the counter takes the larger of its own clock and `X-Browser-Ms-Used`); which API token permission the browser binding needs; the shape of `wrangler d1 list --json`
  (the deploy reads `uuid`, `id` or `database_id`); that a download still fires its event with downloads refused; that
  the Worker's 10 ms of CPU holds with a few dozen rows to read and write a run (the queries are small; nothing was
  measured); that Turnstile's widget runs under the report page's policy in every browser; and the sites a day.
- **UNVERIFIED**: the crawler has not visited a real site; the redirect and download tests depend on Chromium's
  behaviour with fulfilled routes, which CI shows; no run of the workflow has happened; the timing in section 10.1 is a
  guess; the brand domains are unchecked (decision 5).

## Sources

All opened on or before 2026-12-11.

- Safe Browsing: developers.google.com/safe-browsing (v4 update API, local databases, URL hashing, Lookup API; v5
  reference, Local Database, Real Time Mode, OHTTP; terms); cloud.google.com/web-risk/pricing and
  cloud.google.com/security/products/web-risk; support.google.com/chrome/answer/9890866 and /13844634;
  security.googleblog.com/2024/03/blog-post.html; blog.google/security (2025-05-08 and the web scams post); Chromium's
  Safe Browsing design document; Mozilla's `SafeBrowsing.sys.mjs`.
- Certificate Transparency: RFC 6962, RFC 9162, c2sp.org/static-ct-api, Google's `log_list.json`, the calidog
  `certstream-server` README and issue 114, crt.sh (Sectigo staff, June 2023), the ct-policy thread of 2025-10-04.
- Detection research: Phishpedia (USENIX Security 2021); CrawlPhish and PhishFarm (cloaking); MineSweeper (CCS 2018);
  Englehardt and Narayanan, online tracking measurement; Veracode and Zscaler on entropy; Zozzle and JStap on script
  classification; the DuckDuckGo Tracker Radar data model; Unicode UTS #39; Chromium `docs/idn.md`; Firefox's IDN
  display algorithm.
- Attacks: Microsoft Security blog on ClickFix (2025-08-21); Rapid7 and SANS on fake updates; Avast on Parrot TDS;
  Proofpoint on SocGholish; Sansec on the SVG onload skimmer; Malwarebytes on the favicon loader; mrd0x and Kaspersky on
  browser in browser; KnowBe4 and StalkPhish on Telegram exfiltration.
- Hosting: developers.cloudflare.com (Workers limits and pricing, R2 pricing, D1 limits and pricing, Browser Run limits,
  the Workers binding and its `script()` method, FAQ and request headers, Turnstile server-side validation; read
  2026-12-11); cloudflare.com/terms; docs.github.com (Additional Products terms, Acceptable Use Policies, Actions limits).
- Lists: github.com/Phishing-Database/Phishing.Database (MIT); PhishTank and OpenPhish terms; `docs/SHIELD.md` 4.3.
