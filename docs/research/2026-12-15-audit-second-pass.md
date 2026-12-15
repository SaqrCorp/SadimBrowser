# Audit, second pass: domain, pipeline, content, design and product, 2026-12-15

Written 2026-12-15. A second pass after the first audit of the same day (#93,
`docs/research/2026-12-15-audit.md` on its branch), which covered the website, the download path, `README.md` and
the beta. Its findings are not repeated here. This pass covers five areas: moving Sadim to the company domain,
the delivery pipeline, the website's content, its design, and the product in a running build. It also asks one
question across all five: does Sadim read as a product of Saqr Tech, a software company with a family of products?

Every fix is in its own pull request (section 7). Findings in files other open pull requests change are reported
only. What needs the owner is in section 8. Every peer page named was read on 2026-12-15.

## 1. How this was done

- **Domain.** Every host and address in the repository, read against `launch/hosts.json`, and Cloudflare's
  documentation on custom domains and the `CF-Worker` header
  (https://developers.cloudflare.com/fundamentals/reference/http-headers/).
- **Pipeline.** Every workflow in `.github/workflows/`, `worker/wrangler.toml` and the deploy and release docs,
  against Cloudflare's Workers, D1 and logs documentation and GitHub's Actions documentation.
- **Content.** Every page of the local site build in English and Arabic, `README.md`, `docs/PRIVACY.md`,
  `docs/INSTALL.md` and `.github/`, against the footers and legal pages of firefox.com, orionbrowser.com,
  linear.app, cloudflare.com, proton.me, brave.com and mistral.ai, and Saqr Tech's own site.
- **Design.** The live site and the local build in Chromium (Playwright 1.61.1) with axe-core 4: 12 pages, English
  and Arabic, light and dark, 1280, 390 and 320 wide. The same measurements on Stripe, Linear, Vercel, Cloudflare,
  Proton, Kagi, Brave, Firefox, Arc and saqrcorp.tech. Phone captures use tall windows, not full-page screenshots,
  so the touch rules apply.
- **Product.** The "Test build: main" draft (`a34d566`, `153.9.0.1a0`, Linux x64) under Xvfb at 1280 by 800 with
  fresh profiles, English light and Arabic dark, driven over Marionette: first run, new tab, Settings, menus,
  error pages, the About window and private windows.

The test suites were not run for any pull request; CI runs them.

## 2. Summary

The browser and its site are in good shape where the first audit found them: contrast passes on every colour pair,
the focus ring shows on every tab stop, nothing scrolls sideways on a phone, and right to left mirrors correctly.

What this pass found is mostly about how Sadim presents itself:

- Sadim's site gave no route to the company behind it: no company, news, contact or legal links, no copyright
  line, and Saqr Tech only as one link among the products. Peers name their company on every page
  ("Powered by Mozilla", "Made by Kagi", "Brave Software, Inc.").
- Everything lived on `*.workers.dev` hosts. #94 moves Sadim, Wasl, Saqr ID and the icons to `saqrcorp.tech`.
- Nothing tells anyone when a deploy breaks the site, `main` is not protected, and no tool proposes action updates.
- Settings says two things that are not true in Sadim (DNS over HTTPS "in regions where it's available", and the
  "latest, safest version" on a build that gets no updates), and Mozilla's Arabic says «التأريخ» for History.

## 3. Domain

| # | Severity | Finding | State |
| --- | --- | --- | --- |
| D1 | High | Sadim's site and crash intake, Wasl, Saqr ID and the icons are on `*.workers.dev`, which reads as a test host and cannot carry a company's email or security contact | #94 moves them to `sadim.saqrcorp.tech`, `wasl.`, `id.` and `icons.saqrcorp.tech`, with `hello@` and a new `security@` |
| D2 | High | Nour's search, suggestions, weather and news must not move behind a forwarder: suggestions would count twice against the account's daily request quota, and Nour's `/api/v1/here` reads the visitor's place from `request.cf`, which a Worker forwarding from another zone replaces with its own address | Kept on `search.nourengine.workers.dev` in the browser; `nour.saqrcorp.tech` is for links people follow (#94) |
| D3 | Medium | A user who saved Wasl's old server address in the add-on would keep it after the move | #94 maps the former defaults to the new one (`serverFor` in `extensions/wasl/extension/lib/address.js`) |
| D4 | Low | Icon `NOTICE` files name the old icon host | Left: they are copied verbatim from Saqr Icons at the pinned commit, and the Generated files check compares them |

## 4. Pipeline

| # | Severity | Finding | Peer or source | State |
| --- | --- | --- | --- | --- |
| H1 | High | A deploy that breaks the site passes: `deploy-site.yml` never requests the deployed pages | Cloudflare recommends a check after deploy and gradual deployments (https://developers.cloudflare.com/workers/versions-and-deployments/) | #95 requests every host after deploy and records the version |
| H2 | High | `main` has no branch protection or ruleset | GitHub rulesets (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets) | Owner step |
| H3 | High | No Dependabot: pinned action commits are never proposed for update | https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/auto-update-actions | #95 adds weekly action updates |
| M1 | Medium | A rollback in the Cloudflare dashboard is undone by the next push that deploys | Workers rollbacks (https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) | #95 documents it in `docs/DEPLOYMENT.md` |
| M2 | Medium | The D1 crash table has no documented backup or restore | D1 Time Travel (https://developers.cloudflare.com/d1/reference/time-travel/) | #95 documents Time Travel |
| M3 | Medium | The Worker keeps no logs, so a failing crash intake cannot be diagnosed | Workers Logs (https://developers.cloudflare.com/workers/observability/logs/workers-logs/) | #95 turns on logs with query strings redacted and invocation logs off |
| M4 | Medium | The Linux build's timeout leaves no room under GitHub's 6 hour job limit for the steps after it | https://docs.github.com/en/actions/reference/limits | #95 sets 345 minutes |
| M5 | Medium | `npx wrangler@4.173.1` pins Wrangler but not its dependencies | | Reported |
| M6 | Medium | The Cloudflare token's scope and expiry are not recorded | Cloudflare API token permissions (https://developers.cloudflare.com/fundamentals/api/reference/permissions/) | Owner step |
| M7 | Medium | GitHub turns off scheduled workflows after 60 days without repository activity (`upstream-check.yml`, `crash-summary.yml`) | https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows | Reported |
| L1 | Low | Nobody is told when a workflow on `main` fails | GitHub Actions notifications | Owner step |
| L2 | Low | No Workers alerts | Cloudflare notifications | Owner step |

## 5. Content

| # | Severity | Finding | Peer | State |
| --- | --- | --- | --- | --- |
| C1 | High | The footer had no route to Saqr Tech's About, News, Contact, privacy policy or terms, and no copyright line | firefox.com ("Powered by Mozilla", privacy and terms), orionbrowser.com ("Made by Kagi"), linear.app (Company and Legal columns), cloudflare.com (copyright beside privacy and terms), brave.com ("Brave Software, Inc.") | #96: "Sadim by Saqr Tech" («سديم من صقر تك»), Company and Legal columns, copyright from `launch/hosts.json` |
| C2 | High | The planned 153.9.0-1 notes said the private window connects through Tor; only "New private window with Tor" does | | #96, both languages |
| C3 | Medium | The privacy page did not say who publishes Sadim or link a company contact | proton.me and mistral.ai name the company in their policies | #96 |
| C4 | Medium | Structured data named the publisher without its site | | #96 |
| C5 | Medium | `.github/CONTRIBUTING.md`'s example commit came from another repository; the bug template's version looked like `v0.1.0`; `SUPPORT.md` stated a team size | | #96 |
| C6 | Low | README's Arabic half lacked the trademark notice, Arabic-Indic digits and the Support, Code of Conduct and Governance links | | #96 |
| C7 | Low | Page descriptions used a colon as a dash; the English home description lacked the Tor fact the Arabic one has | | #96 |
| C8 | Low | «قوائم الحماية من التتبع» on the site, against the owner's «المتتبعات» and «يحظر» | | #96 |

## 6. Design and product

Design, against `docs/DESIGN.md`:

| # | Severity | Finding | Peer | State |
| --- | --- | --- | --- | --- |
| G1 | High | Every control was a pill (`border-radius: 999px`) | saqrcorp.tech 8 px, stripe.com 4 px, vercel.com and kagi.com 6 to 8 px | #97: 8 px controls, 4 px tags |
| G2 | High | The 404 page had no header and one link | proton.me, kagi.com, brave.com, cloudflare.com and saqrcorp.tech keep the header and offer next steps | #97 |
| G3 | Medium | What Sadim sends cut its third column off on a phone (axe `scrollable-region-focusable`, serious) | WCAG 2.2 SC 1.4.10 | #97; axe now reports none |
| G4 | Medium | 16 font sizes at 1280 | vercel.com 8, kagi.com 9, proton.me and cloudflare.com 10 | #97: 11 |
| G5 | Medium | Phone tap targets of 21 to 36 px | WCAG 2.5.8; DESIGN.md asks 44 px | #97 |
| G6 | Low | SShield's figures out of line; an orphan row in Also in Sadim; spacing off the 4 px grid | | #97 |
| G7 | Low | `theme-color` is violet in both schemes | Proton, Vercel, Linear and saqrcorp.tech match the page surface | Owner decision |

Product, in main's test build (`a34d566`):

| # | Severity | Finding | State |
| --- | --- | --- | --- |
| P1 | High | About says "Sadim is up to date" above "This is a test build. It does not receive updates."; Settings adds "latest, safest version" | #98 fixes the Settings line; hiding the About line on test builds needs a patch (owner) |
| P2 | High | DNS over HTTPS "Default protection: Use secure DNS in regions where it's available" is false: Sadim turns the regional rollout off | #98 |
| P3 | High | Mozilla's Arabic says «التأريخ» for History in 137 strings and «شريط العناوين» for the address bar, against DESIGN.md's «السجل» and «شريط العنوان» | #98, at build time in `scripts/apply-l10n.py` |
| P4 | High | Every "Learn more" opens support.mozilla.org | Owner: Sadim's help site |
| P5 | High | A fresh profile's new tab asks `spocs.getpocket.com` | Reported: `settings/prefs.js` is in #85 and #88 |
| P6 | Medium | First run says "Welcome to Sadim" on every screen, has three exits per screen, and its ready card overflows an 800 px window | Owner decision; card reported |
| P7 | Medium | The import screen with no browser found shows an error and Mozilla's wording | #98 fixes the words |
| P8 | Medium | Settings leads with "Sadim is protecting you" and Firefox's count beside SShield's | Owner decision |
| P9 | Medium | Arabic Search settings mirror engine keywords ("bing@") | Reported: needs isolation in Firefox's components |
| P10 | Medium | Arabic «العلامات» and «الامتدادات» against DESIGN.md's «إشارة مرجعية» and «إضافة» | Owner: native review |
| P11 | Low | Sentence case on the certificate error tab, "Backup is off", "Address bar"; "sneaky" | #98 |
| P12 | Low | The SShield button is a gold mark on black, close to Saqr's gold and ink | Reported for #87 |

## 7. Pull requests

| PR | Area |
| --- | --- |
| #94 | Move to saqrcorp.tech: Sadim's site, crash intake, Wasl, Saqr ID and icons on the company domain |
| #95 | Pipeline: deploy check, Dependabot, Workers Logs, rollback and D1 restore docs, Linux timeout |
| #96 | Content: company footer, copyright from `launch/hosts.json`, copy fixes in both languages |
| #97 | Design: no pills, one type scale, a 404 with the header, phone fixes |
| #98 | Product: true words for DNS over HTTPS, updates and import; Arabic «السجل» and «شريط العنوان» |

They merge with each other without conflicts. #94 should merge only after `sadim.saqrcorp.tech` answers, because
#95's check requests the hosts in `launch/hosts.json`.

## 8. Owner decisions and steps

Company:

1. Saqr Tech's registered legal name, address and registration number, for the copyright line (`launch/hosts.json`
   `operator`, and the comment in `site/lib/pages.mjs`).
2. Terms of use for Sadim; today "Saqr Tech terms" covers only the company website.
3. The company site's terms name the laws of Egypt and the courts of Cairo, and its About page calls Saqr Tech
   "independent". Keep both?
4. A press kit, a security page, a status page and a careers page: peers have them, Saqr Tech has none.

Domain and pipeline:

5. The Cloudflare and Email Routing steps in #94's description, before it merges.
6. A ruleset on `main`, Actions failure notifications, a recorded Cloudflare token scope and expiry, and Workers
   alerts.

Design and product:

7. `theme-color`, "by Saqr Tech" beside the name in the header, the hero's "Beta" chip, one type family across
   Saqr Tech's sites, and "no pills" for every product site.
8. First-run words in place of "Welcome to Sadim"; where Help goes; hiding the About update line on test builds;
   one blocker or two in Settings; a native review of «العلامات» and «الامتدادات»; menu casing and spelling.
9. A new beta, so the published build matches what the site and docs describe.
