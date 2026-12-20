# Sadim: every audit finding in both repositories (20 December 2026)

> **Provenance.** Recovered from the agent message of 20 December 2026; the contents are verbatim and the
> original file no longer exists. Frozen: it records what was decided at the time, including the parts since
> changed. A correction belongs in a new document that cites this one, not in an edit to it.

Scope: SaqrCorp/SadimBrowser (public) and SaqrCorp/SadimBrowser-internal (private). Every pull request in both
repositories was read (90 internal, 153 public), and every audit document committed into either repository was read
in full.

Status key: **V** = I checked current `main` myself (file:line given); **D** = status taken from a later audit
document; **A** = status as the audit itself recorded it, not re-checked.

## Sources

| # | Document | Repository and path | Added by |
| --- | --- | --- | --- |
| A | Sadim audit, December 2026, 61 findings (P0 3, P1 12, P2 25, P3 21) | internal `docs/AUDIT-2026-12.md` | internal PR#32 https://github.com/SaqrCorp/SadimBrowser-internal/pull/32 |
| B | Security audit 2026-12-15, all 15 SaqrCorp repos | internal `security/AUDIT-2026-12-15.md` | internal PR#69 https://github.com/SaqrCorp/SadimBrowser-internal/pull/69 |
| C | SadimBrowser handover audit, 13 Dec 2026 | internal `md-archive/SadimBrowser/HANDOVER-AUDIT.md` | internal PR#57 https://github.com/SaqrCorp/SadimBrowser-internal/pull/57 |
| D | Audit: website, download, README and beta, 2026-12-15 | public `docs/research/2026-12-15-audit.md` | public PR#93 https://github.com/SaqrCorp/SadimBrowser/pull/93 |
| E | Audit, second pass: domain, pipeline, content, design, product | public `docs/research/2026-12-15-audit-second-pass.md` | public PR#99 https://github.com/SaqrCorp/SadimBrowser/pull/99 |
| F | Stability audit, December 2026, 20 findings | public `docs/AUDIT-STABILITY-2026-12.md` | public PR#66 https://github.com/SaqrCorp/SadimBrowser/pull/66 |
| G | First-release readiness audit, December 2026 | public `docs/AUDIT-RELEASE-2026-12.md` | public PR#142 https://github.com/SaqrCorp/SadimBrowser/pull/142 |
| H | Security model and requirements, per-row Fixed/Open/Accepted | public `docs/SECURITY.md` | kept in main |
| I | Feature audit and its fix rounds | public PR#42 body https://github.com/SaqrCorp/SadimBrowser/pull/42 | PR#42 |
| J | Security audit 2026-12-15, Sadim rows (same findings as B) | public PR#103 https://github.com/SaqrCorp/SadimBrowser/pull/103 | PR#103 |

## A. docs/AUDIT-2026-12.md (internal PR#32), 61 findings

Audited `d2236a1`, the head of public PR#31, on 2026-12-11.

| ID | Sev | Finding | Status now |
| --- | --- | --- | --- |
| U1 | P0 | The daily upstream check never ran: `upstream-check.yml` was not on `main` | Partly. The workflow is on `main` now (V: `.github/workflows/upstream-check.yml`). The proposed heartbeat (a dated line, a 36-hour failure) is absent |
| U2 | P0 | Nothing counts the two days a Mozilla security release may wait: no deadline alarm | Still open (V: no deadline job in `upstream-check.yml`; only an issue and a checklist line at :255) |
| U3 | P0 | No path to ship: MAR keys, deployed update Worker, Safe Browsing key with Google's agreement, a protected signing place | Partly. The update Worker and publish chain exist and the sign job is gated (V: `release.yml:352-362`); the `release` environment is still the owner's step; the Safe Browsing key is still owner (V: `docs/SECURITY.md` H1) |
| S1 | P1 | The sign job used `environment: release` while no environment existed, so the MAR key was a repository secret any branch could read | Fixed in PR#32 (V: `release.yml:357` gate on `vars.SADIM_RELEASE_ENV_PROTECTED`) |
| S2 | P1 | Release builds restored sccache and toolchains from the Actions cache, so a branch's object could reach a signed package | Fixed in PR#32 (A) |
| S3 | P1 | `requirements-updates.txt` pinned versions but no hashes, and the signing job installed it beside the MAR key | Fixed in PR#32 (A) |
| S4 | P1 | The Safe Browsing key never reached the build; the release check only tested that the secret existed | Gate and wiring fixed in PR#32 (V: `mozconfigs/common:79-80` passes `--with-google-safebrowsing-api-keyfile`; `release.yml:157,170`). The key itself is the owner's |
| S5 | P2 | Docs said there is no app updater; the updater is on | Fixed in PR#32 (A) |
| S6 | P2 | Source and Tor downloads accepted any `VALIDSIG`, including from a revoked or expired subkey | Fixed in PR#32 (A) |
| S7 | P2 | Mozilla's DoH rollout could turn itself on by region | Fixed (V: `settings/prefs.js:370`, `doh-rollout.enabled` false) |
| S8 | P2 | Geolocation posted nearby Wi-Fi networks to Google's geolocate API | Fixed (V: `settings/prefs.js:170`, `geo.provider.network.url` empty) |
| S9 | P2 | The no-page-to-chrome scan read only `patches/`, not the folders `apply.sh` copies in | Fixed in PR#32 (A); `docs/SECURITY.md` L14 confirms |
| S10 | P2 | The Tor window replays a held load with the system principal | Partly (V: `components/tor/modules/TorStartup.sys.mjs:250` now uses `createNullPrincipal`). The user-gesture restriction the audit also asked for is not in that file |
| S11 | P2 | CI never checks that a built updater refuses an unsigned or wrongly signed MAR | Still open (V: `.github/workflows/updates.yml` has no respin or error-19 test) |
| S12 | P3 | `services.addons.mozilla.org` is asked at startup while NETWORK.md says Off; `extensions.getAddons.cache.enabled` still true | Still open (V: `settings/prefs.js:280` sets only `extensions.getAddons.showPane`) |
| S13 | P3 | The new tab feed's fetches have no timeout, size cap or redirect rule | Still open (V: `homepage/lib/SadimHomeFeed.sys.mjs` has no `AbortSignal` or `redirect`) |
| S14 | P3 | Test hooks ship in release builds (`sadim.home.here.testFile`, `browser.sadim.sponsored.testFile`) | Partly (V: `settings/prefs.js:524` still ships `sadim.home.here.testFile`); automation gating not verified |
| S15 | P3 | The Arc importer opens Arc's saved URLs with the system principal and accepts `file:` and `ftp:` | Still open (V: `arcimport/SadimArcWorkspaces.sys.mjs:88-89` `getSystemPrincipal()`) |
| S16 | P3 | `patches/0024` lets about:welcome's `SET_PREF` set `intl.locale.requested` | Not re-checked |
| S17 | P2 | The VPN bridge logged wireproxy's output, which names every host it resolved | Fixed in PR#32 (A) |
| S18 | P3 | A writable install folder's `defaults/pref` file can override locked values | Accepted, won't-fix (A) |
| S19 | P3 | Updater, Wasl and Nour live on `*.workers.dev`; a lost subdomain could be claimed by someone else | Still open (V: `launch/hosts.json:6,9,10`); owner decision |
| S20 | P2 | The workflow-expression test missed `github.ref_name` and other jobs' outputs | Fixed in PR#32 (A) |
| B1 | P2 | The sign job restored packages from the cache by key, with nothing tying them to the build | Fixed in PR#32 (A) |
| B2 | P2 | about:license does not list Sadim's additions | Fixed (A), one `[CONFIRM]`: wireproxy's Go module licence texts still not shipped |
| B3 | P1 | CI cost over the free tier (386 billable minutes a push) | Fixed by the build label rule (A); cost is still a live constraint |
| B4 | P3 | Mozilla's art and names still ship (`firefox.svg`, the fox, the default bookmarks' folder) | Fixed later by public PR#54 (internal PR#47 records it) |
| B5 | P3 | `fetch-source.sh`'s curl lacks `--proto '=https' --tlsv1.2` | Still open (V: no `--proto` in `scripts/fetch-source.sh`) |
| B6 | P3 | `tests/bench/requirements.txt` has no hashes | Still open (V: versions only) |
| B7 | P3 | The three icon sync scripts are not rerun in CI | Not re-checked |
| B8 | P3 | wireproxy reports a `+dirty` version string | Not re-checked |
| B9 | P3 | Signed respin MARs are kept in the Actions cache | Moot while signing is off (A); same as SAD-7 |
| B10 | P3 | `components/tor/tests/prefs-exist.sh` has no MPL header | Not re-checked |
| U4 | P1 | Patches apply with GNU patch's default fuzz; on 162.0 fuzz put `0140` in the wrong place | Still open (V: `scripts/apply.sh:23` is `patch --strip=1 --forward --silent`, no `--fuzz=0`; `scripts/rebase-check.py:119-131` only warns) |
| U5 | P1 | An ESR bump pull request runs no build and no smoke test | Still open (V: `upstream-check.yml:210` tells the reader to run the builds by hand) |
| U6 | P1 | `apply.sh` stops at the first failure, hiding later problems | Not re-checked |
| U7 | P1 | `rebase-check.py`'s pref check reads `settings/prefs.js` only | Still open (V: `scripts/rebase-check.py:240` default `prefs=REPO/"settings/prefs.js"`; nothing for `locked-prefs.js` or the Tor prefs) |
| U8 | P1 | After 2027-06-29 the check proposes ESR 175 and stops tracking 153's security releases | Still open (V: `upstream-check.yml:106-109` still keys on `FIREFOX_ESR` / `FIREFOX_ESR_NEXT`) |
| U9 | P2 | Files most likely to break on the next major (0111, 0121, 0153, 0154, ActivityStream hooks, 0003) | Advisory, still true by nature |
| U10 | P3 | The two-day rule is realistic only for point releases, and only with U1, U2 and an owner on call | Doc change not made (A) |
| T1 | P2 | `check_browser.py` failed two checks because of the 6 px page inset | Fixed in PR#32 (A) |
| T2 | P3 | Churn's last round jumped to 414 MB after nine flat rounds; one run only | Still open: needs a 30-round rerun (A) |
| T3 | P3 | With the crash reporter compiled out, a crash leaves nothing to learn from | Owner decision, open (A) |
| T4 | P3 | Under Marionette, killing a content process drops the session | Harness limit, no action (A) |
| C1 | P1 | AGENTS.md and the docs describe things the code does not | Partly fixed by later doc passes; not re-checked line by line |
| C2 | P2 | Dead code: `patches/if-absent/0137`, unused Plex Arabic TTFs, an unreachable regional fallback | Not re-checked (0137 no longer listed under `patches/if-absent`, V) |
| C3 | P2 | `apply.sh` is one 493-line script and cannot run twice on one tree | Still true in shape (V: `scripts/apply.sh` is 624 lines) |
| C4 | P2 | 84 tests run in no workflow | Fixed (V: `.github/workflows/unit-tests.yml:56-65` runs the vpn, performance, warnings, features, tabs, arcimport, tor and appearance suites) |
| C5 | P2 | `home-tests.yml`'s path filter misses `theme/toolkit/themes/shared/sadim/content.css` | Fixed (V: `home-tests.yml:13`) |
| C6 | P2 | Browser builds ran on test-only changes | Fixed by the label rule (A) |
| C7 | P3 | `SadimHome.mjs` is 856 lines, AGENTS.md 114 KB, 22 pref lines repeat Firefox's defaults | Not re-checked |
| X1 | P1 | On day one Settings tells a new user the browser is unsafe and broken (Safe Browsing warning, "trouble updating itself") | Not re-checked; depends on S4 and U3 |
| X2 | P2 | About, Arabic: "Extended Support Release" in Latin script | Fixed by public PR#42 (I) |
| X3 | P2 | First run: slate-to-violet gradient and a gradient tile, against the design rules | Not re-checked |
| X4 | P2 | Private window page: purple gradient, boxed card, a second wordmark | Not re-checked |
| X5 | P2 | Settings, Privacy: Firefox's multicolour shield illustration | Fixed; internal PR#47 marks X5 fixed |
| X6 | P2 | New tab: a 26 px pill search box, boxed clock and weather cards, 14 px glass blur | Not re-checked |
| X7 | P2 | The Tor address-bar action never shows: it waits for `window.SadimTor.openWindow`, which nothing defines | Not re-checked (V: no `openWindow` in `TorStartup.sys.mjs`) |
| X8 | P2 | Seven surfaces load Sadim's `.ftl` as required resources, so a language pack makes the whole page English | Not re-checked |
| X9 | P3 | The new tab's search box cannot be reached with Tab | Not re-checked |
| X10 | P3 | "addons.mozilla.org" in Latin script in Arabic | Accepted (A) |

## B. security/AUDIT-2026-12-15.md (internal PR#69), the Sadim rows

| ID | Sev | Finding | Status now |
| --- | --- | --- | --- |
| SAD-1 | P2 | The waitlist's only limit was per-isolate memory, so a flood could use D1's daily writes | Fixed in public PR#103 (A) |
| SAD-2 | P3 | Bodies without Content-Length were read whole before the size check | Fixed in public PR#103 (A) |
| SAD-3 | P3 | SShield took page-chosen names of any length | Fixed in public PR#103 (A) |
| SAD-4 | P3 | No test that each secret is named only in its own jobs | Fixed in public PR#103 (A) |
| SAD-5 | P3 | `CRASH_READ_TOKEN` belongs in a `crash` environment | Still open (V: `.github/workflows/crash-summary.yml:54` reads it as a repository secret, no `environment:`) |
| SAD-6 | P3 | serde_json RUSTSEC-2026-0649, 0650, 0659 in `components/sadimshield/rust/core/Cargo.lock` | Not resolved here (V: `serde_json 1.0.149`); whether that version is patched needs the advisory text |
| SAD-7 | P3 | Signed respin MARs kept in the Actions cache | Still open, moot while signing is off (same as B9) |
| SAD-8 | P3 | The Worker's 404 page CSP has no `script-src` | Still open (V: `worker/src/site.js` `PAGE_HEADERS` CSP has `default-src 'none'`, `style-src`, `img-src`, `font-src`, `base-uri`, `form-action`, `frame-ancestors`, no `script-src`) |
| SAD-9 | P3 | The waitlist confirms by GET | Still open (V: `worker/src/waitlist.js:17` `/waitlist/confirm?t=`) |
| SAD-U4 | P1 | Patches apply with fuzz | Still open (same as A's U4) |
| SAD-U7 | P1 | The pref check misses `locked-prefs.js` and the Tor prefs | Still open (same as A's U7) |
| SAD-U8 | P1 | The upstream check would stop tracking 153 after 2027-06-29 | Still open (same as A's U8) |
| SAD-S11 | P2 | CI never checks that the updater refuses an unsigned MAR | Still open (same as A's S11) |
| SAD-RULESET | P2 | Public repositories have no ruleset on `main` | Owner step; the internal repository still shows "Your main branch isn't protected" (V, repo page) |
| INT-1 | P2 | An old Firebase web API key is in the history of `md-archive/Wasl/docs/archive/FIREBASE_SETUP.md` | Owner step: restrict or delete the project |
| INT-2 | P3 | Cloudflare account ids in `md-archive/LAUNCH-RUNBOOK.md` | Keep, repository is private (A) |
| INT-3 | P3 | Actions is on in the internal repository with 16 copied workflows | Owner step; not verified |
| INT-4 | P3 | No `security/` folder for audits | Fixed by this report |

## C. md-archive/SadimBrowser/HANDOVER-AUDIT.md (internal PR#57), 17 findings plus domain notes

| # | Sev | Finding | Status now |
| --- | --- | --- | --- |
| C1 | Med | Crash intake: one D1 row per made-up stack, and the body read before its size check | Fixed in public PR#103 (A) |
| C2 | Med | Dev and beta builds accept bundles signed with the public TEST key whenever `sadim.shield.testKey` is true | Fixed (V: `settings/prefs.js:413` false, comment says only the `test` channel honours it) |
| C3 | Low | A failed news fetch did not record the attempt, so every new tab asked again | Fixed in PR#59 (A) |
| C4 | Low | `make-mar-keys.sh` named a helper that no longer exists | Fixed in PR#59 (A) |
| C5 | Low | A comment said no SShield key was pinned; one is | Fixed in PR#59 (A) |
| C6 | Low | `.gitignore` did not cover the benchmark's drivers or `tests/bench/out/` | Fixed in PR#59 (A) |
| C7 | Low | Code and docs cited files that were already gone, or named the private repository | Fixed in PR#58 (A) |
| C8 | Low | `ENGINEERING.md` described Blacksmith runners; `DESIGN.md` contradicted the code | Fixed in PR#58 (A) |
| C9 | Low | `tests/shield/crawler.test.mjs` checked sentences in a stale copy of SShield's design doc | Fixed in PR#58 (A) |
| C10 | Low | The waitlist join limit is per isolate and in memory | Partly: a daily cap landed in PR#103; no per-minute binding (A) |
| C11 | Low | `tests/security/test_security.py:644` asserted a comment string in `release.yml` | Still open (V: `tests/security/test_security.py:712` `self.assertIn("internal audit notes S1", sign)`) |
| C12 | Low | `check-patches.py`'s header regex also matches body lines starting `--- ` | Not re-checked |
| C13 | Low | Patch comments cite moved notes (0024, 0141, 0190, 0193) | Not re-checked |
| C14 | Low | About 100 files carry dated decision history in comments | Open by choice (A) |
| C15 | Low | `docs/SECURITY.md`'s findings table still describes pre-move details | Partly: rewritten with Fixed/Open/Accepted rows (V); some rows still cite internal research |
| C16 | Low | Files in PR#57 still cite `docs/design/REDESIGN.md`; `RELEASE_ENGINEERING.md` named the private repository | Partly: public PR#69 and #70 name moved notes in words; not re-checked file by file |
| C17 | Low | The Wasl limit message says "Six steps" while the number is a constant | Not re-checked |
| C-D1 | — | `RELEASE_ENGINEERING.md` lines 14-20 named the archive repository | Addressed by public PR#69 (A) |
| C-D2 | — | A site redirect and `security.txt` needed `run_worker_first` and `site/build.mjs`, both in open PRs | Closed: both landed (V: `worker/src/site.js` header; `security.txt` in PR#91) |
| C-D3 | — | SignPath's certificate names "SignPath Foundation" as publisher, not the operator | Open (G: still waiting on SignPath) |
| C-D4 | — | `shield/*` is a synced copy of SShield-Extended: change hosts there first | Process note, still true |

## D. docs/research/2026-12-15-audit.md (public PR#93), website, download, README, beta

| # | Sev | Finding | Status now |
| --- | --- | --- | --- |
| D-1 | High | The SShield panel shows two numbers for one page and keeps Mozilla's lines | Reported to PR#84; PR#87 reworked the counting. Not re-checked in a build |
| D-2 | High | Windows users meet SmartScreen because the installer is unsigned | Steps fixed in PR#90; signing needs a legal entity (G) |
| D-3 | High | The beta predated Saqr ID, so no sign-in screen and Wasl said "Continue with Wasl" | Fixed: b2 and b3 shipped |
| D-4 | High | Nothing said how to report a security problem or reach anyone; no terms | `security.txt` and footer links fixed in PR#91; terms still open (owner) |
| D-5 | Med | Phones, iPads and Macs were offered a Windows download | Fixed in PR#90 |
| D-6 | Med | The Linux commands were cut off and not keyboard reachable (the site's only axe failure) | Fixed in PR#90 |
| D-7 | Med | A "Planned" card sat beside the published beta; the update log listed the planned version first | Home fixed in PR#91; the update log is an owner decision, still open |
| D-8 | Med | Nothing changed on the page after the download click | Owner decision (a new page or panel); still open |
| D-9 | Med | The beta's Arabic used «التأريخ», «علامات», «أدوات التتبع» and Western digits | Trackers and digits fixed in PR#84; History and Bookmarks waited on the l10n overlay; native review still deferred (F, S-L5) |
| D-10 | Med | The README never showed the browser | Fixed in PR#92 |
| D-11 | Med | No system requirements anywhere | Fixed in PR#90 |
| D-12 | Med | "Check your file" said to compare the SHA-256 but not how | Fixed in PR#90 |
| D-13 | Med | The hero screenshot starts below the fold at 1366x800 | Owner decision, still open |
| D-14 | Med | The feature screenshots are small and their text unreadable; the SShield shot shows Firefox's count | Report only, to retake after PR#84. Not re-checked |
| D-15 | Med | The beta's release notes are one line, repeated under Security | Owner decision, still open |
| D-16 | Low | The phone header shows no page links | Report only (PR#84 changed the header's targets). Not re-checked |
| D-17 | Low | Sections fade in on scroll, so a full-page render comes out blank | Report only (PR#84 removes the `rise` animation). Not re-checked |
| D-18 | Low | Lighthouse SEO 92 because its robots.txt fetch is blocked by the CSP | Not changed on purpose (A) |
| D-19 | Med | `docs/INSTALL.md` said "no release yet", "three short screens", "no account is asked for" | Fixed in PR#90 |
| D-20 | Low | The Linux archive has no README inside | Report only, open |
| D-21 | Med | The first screen is "Welcome to Sadim", which DESIGN.md bans; nothing says what Sadim does until screen 4 | Owner decision, still open (E, P6) |
| D-22 | Med | The import screen says "Choose a browser" when none is found, shows an error, offers only Skip | Report only; words fixed by PR#98 (E, P7) |
| D-23 | Med | Privacy and security shows Firefox's protection at Strict while SShield says Standard | Owner decision (one blocker or two), still open (E, P8) |
| D-24 | Med | History, Downloads and the Bookmarks Toolbar in the Library are blank; `about:downloads` says only "There are no downloads" | Report only, open |
| D-25 | Med | The SShield panel does not scroll and is cut off at 800 px | Report only (PR#84). Not re-checked |
| D-26 | Med | In 60 seconds with no action the beta asked AMO about Wasl and the themes, sent build facts to aus5, downloaded Widevine, and fetched Remote Settings collections | Report only: each is a product decision; NETWORK.md lists most as not done |
| D-27 | Low | The Arabic "ready" card overflows at 1366x800 | Report only, open |
| D-28 | Low | The About dialog says "Extended Support Release" above "Beta channel" | Report only; the About window was rebuilt in PR#42 |
| D-29 | Low | The File menu shows "Restart (Developer)"; private-window items cased differently | Report only, open |
| D-30 | Low | Ctrl+Shift+W in the Tor window asked to quit with a normal window open | Report only, open |
| D-31 | Low | `about:sadim` says it could not reach the server at about:sadim | Report only, open |
| D-32 | Low | Arabic Search settings show engine aliases as "bing@" | Report only; needs isolation in Firefox's components (E, P9) |
| D-33 | Low | Settings copy from Firefox that does not fit Sadim | Report only, open |

## E. docs/research/2026-12-15-audit-second-pass.md (public PR#99)

| ID | Sev | Finding | Status now |
| --- | --- | --- | --- |
| D1 | High | Site and services on `*.workers.dev`, which cannot carry a company's email or security contact | Fixed in PR#94 for the site, Wasl, Saqr ID and icons; Nour's browser calls stay on workers.dev by decision |
| D2 | High | Nour's search must not move behind a forwarder (quota counted twice; `request.cf` place) | Kept by decision (A) |
| D3 | Med | A user who saved Wasl's old server address would keep it after the move | Fixed in PR#94 (`serverFor` in `extensions/wasl/extension/lib/address.js`) |
| D4 | Low | Icon `NOTICE` files name the old icon host | Left on purpose (copied verbatim) |
| H1 | High | A deploy that breaks the site passes: `deploy-site.yml` never requests the deployed pages | Fixed in PR#95 |
| H2 | High | `main` has no branch protection or ruleset | Owner step, still open (SAD-RULESET) |
| H3 | High | No Dependabot, so pinned action commits are never proposed for update | Fixed in PR#95 |
| M1 | Med | A dashboard rollback is undone by the next push | Documented in PR#95 |
| M2 | Med | The D1 crash table has no documented backup or restore | Documented in PR#95 |
| M3 | Med | The Worker keeps no logs, so a failing crash intake cannot be diagnosed | Fixed in PR#95 |
| M4 | Med | The Linux build's timeout leaves no room under GitHub's 6 hour limit | Fixed in PR#95 (345 minutes) |
| M5 | Med | `npx wrangler@4.173.1` pins Wrangler but not its dependencies | Reported only, open |
| M6 | Med | The Cloudflare token's scope and expiry are not recorded | Owner step, open |
| M7 | Med | GitHub disables scheduled workflows after 60 days without activity | Reported only, open |
| L1 | Low | Nobody is told when a workflow on `main` fails | Owner step, open |
| L2 | Low | No Workers alerts | Owner step, open |
| C1 | High | The footer had no route to the company, no legal links and no copyright line | Fixed in PR#96 |
| C2 | High | The planned notes said the private window uses Tor; only "New private window with Tor" does | Fixed in PR#96 |
| C3 | Med | The privacy page did not say who publishes Sadim | Fixed in PR#96 |
| C4 | Med | Structured data named the publisher without its site | Fixed in PR#96 |
| C5 | Med | CONTRIBUTING's example commit came from another repo; the bug template's version looked like `v0.1.0`; SUPPORT.md stated a team size | Fixed in PR#96 |
| C6 | Low | README's Arabic half lacked the trademark notice, Arabic-Indic digits and links | Fixed in PR#96 |
| C7 | Low | Page descriptions used a colon as a dash; the English home description lacked the Tor fact | Fixed in PR#96 |
| C8 | Low | «قوائم الحماية من التتبع» against the owner's «المتتبعات» | Fixed in PR#96 |
| G1 | High | Every control was a pill (`border-radius: 999px`) | Fixed in PR#97 |
| G2 | High | The 404 page had no header and one link | Fixed in PR#97 |
| G3 | Med | "What Sadim sends" cut its third column off on a phone (axe serious) | Fixed in PR#97 |
| G4 | Med | 16 font sizes at 1280 | Fixed in PR#97 (11) |
| G5 | Med | Phone tap targets of 21 to 36 px | Fixed in PR#97 |
| G6 | Low | SShield's figures out of line; an orphan row; spacing off the 4 px grid | Fixed in PR#97 |
| G7 | Low | `theme-color` is violet in both schemes | Owner decision, still open |
| P1 | High | About says "Sadim is up to date" above "This is a test build"; Settings adds "latest, safest version" | Partly: the Settings line fixed in PR#98; hiding the About line on test builds needs a patch (owner), open |
| P2 | High | DNS over HTTPS says "in regions where it's available", which is false | Fixed in PR#98 |
| P3 | High | Mozilla's Arabic says «التأريخ» in 137 strings and «شريط العناوين» | Fixed in PR#98 at build time |
| P4 | High | Every "Learn more" opens support.mozilla.org | Owner: Sadim's help site, still open |
| P5 | High | A fresh profile's new tab asks `spocs.getpocket.com` | Reported only (prefs are in PR#85 and #88); not re-checked |
| P6 | Med | First run says "Welcome to Sadim" on every screen, has three exits per screen, ready card overflows | Owner decision, open |
| P7 | Med | The import screen with no browser found shows an error and Mozilla's wording | Words fixed in PR#98 |
| P8 | Med | Settings leads with "Sadim is protecting you" beside Firefox's count | Owner decision, open |
| P9 | Med | Arabic Search settings mirror engine keywords ("bing@") | Reported only, open |
| P10 | Med | Arabic «العلامات» and «الامتدادات» against DESIGN.md | Owner: native review, open |
| P11 | Low | Sentence case and wording slips on several surfaces | Fixed in PR#98 |
| P12 | Low | The SShield button is a gold mark on black, close to Saqr's gold and ink | Reported for PR#87; not re-checked |

## F. docs/AUDIT-STABILITY-2026-12.md (public PR#66), 20 findings

Fixed in PR#66 or PR#62: S-L2, S-L1, S-T1, S-V1, S-W1, S-K1 (P1s), and S-L3, S-F1, S-V2, S-S1, S-L4, S-W3, S-P1 (P2s).
The release audit (G) states every P0, P1 and P2 in this pass is fixed. The seven P3s were still open on 19 December:

| ID | Sev | Finding | Status now |
| --- | --- | --- | --- |
| S-N1 | P3 | `aboutNetErrorHelpers.mjs:46` logs "RPMGetBoolPref is not defined" on a real error page | Open (D) |
| S-N2 | P3 | `aboutLoginsImportReport.mjs:27` throws when opened by address with no import | Open (D) |
| S-T2 | P3 | `about:sadim-tor` and Settings start a new control-port request every 2-3 s even if the last has not answered; a rejected request is unhandled | Open (D) |
| S-T3 | P3 | The circuit display can add duplicate rows when two refreshes overlap (`TorIndicator.sys.mjs`) | Open (D) |
| S-H1 | P3 | The clock and prayer cards render every minute in hidden new tabs | Open (D) |
| S-A1 | P3 | Uncaught promise rejections in the shield panel, the home feed and `about:sadim-tor` | Open (D) |
| S-L5 | P3 | `aboutGlean` and `aboutThirdParty` overlays are English only; the Arabic reading-time plural has no `[many]`; some Arabic access keys may no longer match their labels | Open; native review deferred by the owner (D) |

## G. docs/AUDIT-RELEASE-2026-12.md (public PR#142), first-release readiness

| Item | Sev | Finding | Status now |
| --- | --- | --- | --- |
| G-1 | Blocker | The release build itself has to run: `release.yml` with channel `release`, hours of CI, and the sign job needs the `release` environment reviewer | Open at the time; the owner's step |
| G-2 | Blocker | The Windows installer stays unsigned until SignPath Foundation accepts the project, which needs a legal entity | Open (owner, money/legal) |
| G-3 | Blocker | `site/releases/153.9.0-1.json` is a draft, so its page says the version is planned | Open until a `v153.9.0.1` release is published |
| G-4 | Presentation | The share cards still say "Beta for Windows and Linux" and must be redrawn (`node site/scripts/social.mjs`) | Open |
| G-5 | Presentation | Four pages change with the release and must be read once the deploy is done | Open |
| G-6 | Fixed in PR#142 | The new tab entry said it showed "the picture of the day, the clock, the weather and the search box and nothing else", false since b3 | Fixed in PR#142 |
| G-7 | Not checked | A Windows install on a clean machine | Still not done |
| G-8 | Not checked | Whether the `release` environment holds the MAR key and whether `SADIM_RELEASE_ENV_PROTECTED` is set | Still open; `check-setup.yml` answers it by hand |
| G-9 | Not checked | Anything that needs a built browser | Still open |

## H. docs/SECURITY.md rows that are open in main today (V)

| ID | Finding | Status |
| --- | --- | --- |
| H1 | Safe Browsing is off; Google's API terms bar commercial use without a separate agreement | **Open**, release blocker. The release gate accepts a live signed SShield dangerous list instead |
| L11 | Settings still says "Send technical and interaction data to Saqr Tech" though nothing is sent | **Open**: the privacy page rewrite |
| L13 | Wasl's inspector guard treats an outer-minus-inner window size over 160 px as open developer tools, which is always true in Sadim, so one main-thread stall covers Wasl with a warning | **Open**: the fix belongs in SaqrCorp/Wasl |
| L14 | The R2.1 scan read only `patches/` | **Fixed** |

## I. Feature audit (public PR#42) and its fix rounds

PR#42 fixed the defects it found in its own area (error pages, context menus, About, notifications, Wasl styling,
search suggestions) and left three items outside its scope:

| Item | Finding | Status |
| --- | --- | --- |
| I-1 | NourSearch `/api/v1/suggest` returns raw Wikipedia titles, adult terms included | Raised for SaqrCorp/NourSearch; Sadim added a device-side floor. Open upstream |
| I-2 | An English "weather" query shows an Arabic weather panel | Raised for NourSearch; open upstream |
| I-3 | The audit's earlier "no suggestions for weather" was a Marionette artifact | Corrected in PR#42 |

## Actionable set: raised and never fixed

These are the findings that are still open in `main` today, in the order I would fix them.

1. U4 / SAD-U4 — patches apply with fuzz; `apply.sh` has no `--fuzz=0` and `rebase-check.py` only warns. A patch that lands wrongly drops a protection silently.
2. U7 / SAD-U7 — `rebase-check.py`'s pref check reads `settings/prefs.js` only, missing `locked-prefs.js` and the Tor prefs.
3. U2 — no deadline alarm for a Mozilla security release, though the rule is to ship within two days.
4. U1 (second half) — the upstream check has no heartbeat, so a silent schedule failure looks like "nothing to do".
5. U8 / SAD-U8 — the upstream check will propose ESR 175 after 2027-06-29 and stop tracking 153's security releases.
6. U5 — an ESR bump pull request runs no build and no smoke test.
7. S11 / SAD-S11 — CI never proves the updater refuses an unsigned MAR.
8. H1 — Safe Browsing is off and is a release blocker (owner: key and Google's agreement).
9. G-2 — the Windows installer is unsigned until SignPath accepts the project (owner: legal entity).
10. SAD-5 — `CRASH_READ_TOKEN` is a repository secret instead of a `crash` environment secret.
11. SAD-RULESET / H2 — no ruleset on `main` in any public repository (owner step).
12. S19 — updater, Wasl and Nour still on `*.workers.dev` (owner decision).
13. S15 — the Arc importer opens Arc's saved URLs with the system principal and accepts `file:` and `ftp:`.
14. S13 — the new tab feed's fetches have no timeout, size cap or redirect rule.
15. S12 — `services.addons.mozilla.org` is still asked at startup while NETWORK.md says Off.
16. S10 (second half) — the Tor replay uses a null principal now, but the user-gesture restriction is still missing.
17. SAD-8 — the Worker's 404 page CSP has no `script-src`.
18. SAD-9 — the waitlist confirms by GET.
19. B5 — `fetch-source.sh`'s curl lacks `--proto '=https' --tlsv1.2`.
20. B6 — `tests/bench/requirements.txt` has no hashes.
21. C11 — `tests/security/test_security.py:712` asserts a comment string in `release.yml`.
22. C3 — `apply.sh` is still one 624-line script that cannot run twice on one tree.
23. T2 — the churn memory spike needs a 30-round rerun before it is called a leak.
24. F — the seven P3s from the stability audit (S-N1, S-N2, S-T2, S-T3, S-H1, S-A1, S-L5).
25. L13 — Wasl's inspector guard false-positives in Sadim (fix belongs in Wasl).
26. G-1, G-3, G-4, G-5, G-7, G-8 — the release run, the release notes draft, the share cards, the four pages to read, the clean Windows install, and the environment check.
27. Owner decisions still open: terms of use, a page after the download click, the update log's planned version, the first screen's words, one blocker or two in Settings, the help site behind "Learn more", `theme-color`, the hero's place, native Arabic review, crash reports in or out, and INT-1's Firebase key.

## What I could not verify

- Repository settings (environments, rulesets, Actions permissions) answer 403 to the tools' token, so INT-3, SAD-5's environment, SAD-RULESET and G-8 rest on the audit's own statement.
- No browser build was run: every item marked "not re-checked" that is visual (X3, X4, X6, X9, D-1, D-25, P12) needs a build to settle.
- PR review comments: the 243 PR bodies were read in full, but review comments were not read one by one; the bodies already carry the bots' summaries. No audit finding appeared only in a review comment in the PRs I opened.
