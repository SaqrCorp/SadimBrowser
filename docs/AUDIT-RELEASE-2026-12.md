# First-release readiness audit, December 2026

What stands between `main` (26442e7, 19 December 2026) and a stable `153.9.0.1` on the release channel, checked
against the live services, the published files and the repository's own checks. This is not a stability audit of the
browser: `docs/AUDIT-STABILITY-2026-12.md` is that pass, and every P0, P1 and P2 in it is fixed.

## Verdict

Nothing in this repository or on the website blocks the first stable release. What is left is a CI run, one owner
approval, and the Windows signature that needs a legal entity the company does not have yet. Two presentation steps
go with the release and are easy to miss (section 3).

## 1. What was checked, and what it said

**The release gate.** `node scripts/check-protection.mjs` against the live server passes: bundle 1797700213, issued
2026-12-19T17:10:14Z, expires 2027-01-18, signed by a key in `PINNED_KEYS`, with `phishing-domains` (378,354 rules)
and `phishing-links` (557,634) each matching the hash its manifest gives. The first of `docs/RELEASING.md`'s three
gates is satisfied today, not on trust but by running the gate itself.

**The published files.** Both `v153.9.0.1b3` files the download page offers were downloaded and hashed:
`sadim-153.9.0.1b3.en-US.linux-x86_64.tar.xz` is `62e764da…` and `sadim-153.9.0.1b3.en-US.win64.installer.exe` is
`5822db4e…`, the two SHA-256 checksums the page prints. What the site promises about the bytes it hands out holds.

**The update files.** `updates/beta-WINNT_x86_64-msvc-x64.xml` and its Linux pair serve b3, and
`updates/release-*.xml` answers `<updates/>`, which is right while the release channel has no build.

**The website.** Every URL in `sitemap.xml` (20 pages) answers 200, and every internal link on those pages (30) does
too. Pages and assets carry CSP, HSTS, COOP, a referrer policy and a Permissions-Policy; hashed assets are immutable;
each language has a 404 page; every page has a canonical, hreflang, Open Graph and Twitter card; `robots.txt` and
`llms.txt` agree with the pages they list.

**The rendered pages.** Home, download, features and update log, in Arabic and English, light and dark, at 1440 px and
390 px, with reduced motion: no layout, type or contrast defect found, and the pages show the browser's own
screenshots rather than drawings of features that do not exist.

**The claims about the product.** Each line of the features page was read against the build: the memory saver's
120 minutes and the energy saver's 20% (`settings/prefs.js`), the new tab's cards and their defaults
(`sadim.home.*`), the search engine, the VPN's scopes, the importer, the updater. One line was out of date with the
newest release and is fixed in this branch: the new tab's entry still said it showed the picture of the day, the
clock, the weather and the search box "and nothing else unless you add it", which stopped being true in b3 when the
row of cards arrived. Its picture and its alt text had been updated for b3; the sentence beside them had not.

**The repository's own checks.** `node --test site/tests/*.test.mjs` 76 pass, `node --test` in `worker/` 65 pass,
`scripts/check-patches.py` 99 patches each with its reason, `scripts/check-names.sh` clean.

**The product.** `docs/AUDIT-STABILITY-2026-12.md` leaves seven P3s open (the error page's log line, the logins import
report, Tor status polling and duplicate circuit rows, the hidden new tab's cards, uncaught promise rejections, two
English-only overlays, and the Arabic reading-time plural) and no P0, P1 or P2.

## 2. What still stands between here and a stable release

1. **The build.** `release.yml` with channel `release` builds Windows and Linux from Firefox ESR: hours of CI. Its
   sign job runs only when `SADIM_RELEASE_ENV_PROTECTED` is `true` and the `release` environment's reviewer approves
   it; without the MAR key the packages are staged and no install can ever update.
2. **The Windows signature.** The installer stays unsigned until SignPath Foundation accepts the project, and that
   needs a legal entity (`docs/RELEASING.md`, "Before the first public release"). Until then every Windows install
   meets SmartScreen, which the download page's checksum block and the "why Windows warns" page exist to answer.
3. **The release notes page.** `site/releases/153.9.0-1.json` is a draft, so its page says the version is planned.
   Publishing a `v153.9.0.1` release takes the file over with GitHub's date and notes, with no edit.

## 3. Two presentation steps that go with the release

- **Redraw the share cards** (`node site/scripts/social.mjs`, then commit `site/assets/social/`). The card's channel
  line comes from `COPY[lang].channel`, which reads "Beta for Windows and Linux" and "نسخة تجريبية لويندوز ولينكس";
  `shareAlt` says the same for screen readers. Without the redraw, every link preview of a stable release still calls
  it a beta. The page's own title, download buttons and version line switch from beta to release on their own
  (`site/lib/pages.mjs`), so the cards are the only words left behind.
- **Read the four pages that change** once the deploy is done: the home page's title and buttons, the download page's
  two cards, the update log's first row, and the release's own page.

## 4. Not checked

- A Windows install on a clean machine. No Windows was available, and the launch plan's clean-machine test is still
  open.
- Whether the `release` environment holds the MAR key and whether `SADIM_RELEASE_ENV_PROTECTED` is set. Both need
  Actions access this audit did not have; `check-setup.yml`, run by hand, answers both without printing a value.
- Anything that needs a built browser. This audit reads code, the site and the published files.

## 5. To cut it

1. Actions, Check setup, Run workflow: every release secret and variable answers yes.
2. Actions, Release, Run workflow on `main`, channel `release`; approve the `release` environment when it asks.
3. When the draft appears, download both installers, install each, and publish.
4. Redraw the share cards (section 3), commit them, and let the deploy run: the download page then offers `153.9.0.1`
   in place of `153.9.0.1b3`, and the home page switches from beta to release without an edit.
