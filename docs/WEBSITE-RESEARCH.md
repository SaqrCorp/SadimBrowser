# Sadim's website: what large product sites do, and what fits a browser

Read 2026-12-14. Each page below was fetched that day (its HTML: title, meta description, Open Graph and X card
tags, the h1 to h3 outline, the footer's headings). Write-ups by third parties are marked "secondary". Nothing here
is copied: not wording, not pictures, not layouts. The site's own rules stay in `docs/DESIGN.md` (steel and violet,
no Saqr Tech gold) and in the voice notes at the top of `site/lib/copy.mjs`.

Browsers' own sites were studied on 2026-12-18, for their pictures, motion and weight and what Sadim's site took from
them: `docs/research/2026-12-18-browser-sites.md`.

## Sources

| Page (opened 2026-12-14) | What it shows |
| --- | --- |
| https://www.apple.com/safari/ | The h1 is the browser's name. One line under it, then sections by what the person gets (privacy, speed), each with named features and a measured claim with a footnote. |
| https://www.apple.com/macbook-air/ | The h1 is the product name only; short section names; the description is one sentence of facts. |
| https://www.apple.com/newsroom/ | Dated stories with a category each; a footer of grouped columns that ends with legal links. |
| https://brave.com and https://brave.com/download/ | One line under the h1, then features, then questions. The download page offers one button for the visitor's system and lists the others below it. |
| https://www.mozilla.org/en-US/firefox/new/ | One download button; sections per benefit. |
| https://proton.me and https://proton.me/mail | A footer whose Products column links every sibling product from every page. |
| https://www.cloudflare.com | Proof is a number with its scope, never an adjective. |
| https://linear.app/changelog | Dated entries, each with a title and a picture of the change. |
| https://stripe.com, https://vercel.com | `twitter:card` is `summary_large_image`; one primary and one secondary action in the hero. Secondary: iter0.com/blog/stripe-homepage-decoded, designmunk.com. |
| https://www.anthropic.com, https://openai.com, https://about.google | `twitter:image:alt` is set and describes the picture. |

## What fits Sadim, and how the site does it

| Pattern | On Sadim's site |
| --- | --- |
| The name is the headline, one line says what it does for the person | The home h1 is "Sadim" («سديم»); under it the line from the README that says what Sadim is ("A web browser that blocks ads and trackers."), then the download. The named features follow in the strip under the picture, one line each, so the hero does not say them twice. |
| Sections named by what the person gets, with named features | Already the site's shape: SShield, tabs on top or in a sidebar, the private window through Tor, the new tab, Settings, each beside a screenshot of a built Sadim (`site/assets/shots/`). |
| Proof is a number with its scope and source | The version, its date and each file's size come from `updates/channels.json` and the published release; SShield's rule counts from its signed bundle. Benchmark figures stay in `docs/PERFORMANCE.md`: they were taken on a test machine, not a reader's. |
| A real screenshot is the main picture | The hero shows Sadim itself, in the page's language and scheme. |
| One primary action | The download button names the reader's system (`download.js`); the source code is in the footer. The download page keeps one card per system with its own button, and links the release on GitHub. |
| A footer that links the company's other products | Every page's footer has a Saqr Tech column: the company site, Wasl, Nour, SShield and Saqr Icons, the hosts read from `launch/hosts.json`. The header links the company site. |
| A title, description and card per page | Each indexed page has its own description in both languages (about 150 to 160 characters), Open Graph and X tags with `summary_large_image`, and `og:image:alt` and `twitter:image:alt` in the page's language. |
| Calm tone, no self-explanation | Lines about which languages the site or browser speaks, about plans, about how the site is published, and internal build labels are gone (owner, 2026-12-14; `docs/DESIGN.md`, "Website words"). |

## What does not fit, and why

- **Counts of people.** Proton and Cloudflare prove scale with user counts. Sadim has no accounts and measures no
  usage (`docs/PRIVACY.md`), so it has no such number and the site shows none.
- **Comparisons and named rivals.** Browser sites often compare themselves with others. The site names no other
  browser (`site/tests/build.test.mjs` checks), and `docs/PERFORMANCE.md`'s comparison stays in the repository.
- **Footnoted lab claims** ("up to N times faster"). Sadim's figures are medians from one test machine; the site shows
  them with that machine and links the method instead of a footnote.
- **Logo walls, testimonials, ratings.** Sadim has none that exist, and the proof rule allows none that do not.
- **Mobile store badges and more platforms.** Sadim has files for Windows and Linux only; the site lists those and
  nothing planned.
- **A newsroom.** The update log already is one: dated versions with what changed, one page each.
- **Large display type in bold, gradients, shadows.** `docs/DESIGN.md` rules them out; the site keeps weight 600 at
  most and flat surfaces, set apart by space rather than lines or panels.
