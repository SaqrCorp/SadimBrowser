# Features that could win users for Sadim

Date: 2026-12-12. Every fact below comes from a page opened on 2026-12-12 and is cited with its URL. Lines marked
"Inference" are my reading of the cited facts, not something a source states. Measurements marked "Measured" were
made on the Sadim test build of 2026-12-12 (BuildID 20261212210330) or on Firefox ESR 153.9.0 under Xvfb.

The audit of what Sadim already has, and how well it works, is in `docs/research/feature-audit.md`.

## 1. Where the users are

| Market (StatCounter, November 2026) | Chrome | Firefox (all platforms) | Firefox (desktop) | Mobile share of traffic |
| --- | --- | --- | --- | --- |
| Worldwide | 69.63% | 2.48% | 5.64% | 60.9% |
| Saudi Arabia | 61.23% | "Mozilla" 2.75% | 4% | 64.3% |
| UAE | 77.65% | 1.58% | 4.91% | 69.8% |
| Egypt | 80.56% | 2.64% | 7.26% | 63.73% |
| Jordan | 76.69% | 1.94% | 9.03% | 78.54% |
| Algeria | 82.45% | 3.63% | 8.09% | 56.34% |

Sources: [worldwide](https://gs.statcounter.com/browser-market-share), [worldwide desktop](https://gs.statcounter.com/browser-market-share/desktop/worldwide),
[Saudi Arabia](https://gs.statcounter.com/browser-market-share/all/saudi-arabia), [UAE](https://gs.statcounter.com/browser-market-share/all/united-arab-emirates),
[Egypt](https://gs.statcounter.com/browser-market-share/all/egypt), [Jordan desktop](https://gs.statcounter.com/browser-market-share/desktop/jordan),
[Algeria](https://gs.statcounter.com/browser-market-share/all/algeria), [UAE platforms](https://gs.statcounter.com/platform-market-share/desktop-mobile-tablet/united-arab-emirates),
all opened 2026-12-12.

- Firefox's desktop share is above its worldwide figure in Jordan, Algeria, Egypt, Qatar and Morocco
  ([source](https://gs.statcounter.com/browser-market-share/desktop/jordan), opened 2026-12-12). Inference: a Gecko
  browser has its easiest audience on desktop in North Africa and the Levant.
- Arabic is the content language of 0.7% of websites W3Techs can identify
  ([source](https://w3techs.com/technologies/details/cl-ar-), opened 2026-12-12), against about 237 million Arabic
  speaking internet users, 5.2% of the world total
  ([source](https://web.archive.org/web/20240511094044/https:/www.internetworldstats.com/stats7.htm), opened 2026-12-12).
  Inference: Arabic speakers spend much of their time on English pages and type in both scripts, often in one session.
- Firefox's Arabic localisation in Pontoon has 3,805 of 18,236 strings missing
  ([source](https://pontoon.mozilla.org/ar/firefox/project-info/), opened 2026-12-12).

## 2. Why people switch, and why they leave

Switching:

- In Opera's U.S. survey, 85% "would consider switching for the right reason", and "Privacy, speed, and security lead
  the list" ([source](https://www.opera.com/research/state-of-browser-choice/part-1), opened 2026-12-12).
- Chrome ended Manifest V2 extensions, disabling uBlock Origin
  ([source](https://www.pcworld.com/article/3160794/the-last-lifeline-for-ublock-origin-in-chrome-is-almost-gone-for-good.html),
  opened 2026-12-12); "The war on Adblock. That is a dealbreaker." was the top answer in r/browsers
  ([source](https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1qks0t6&limit=200), opened 2026-12-12).
- Arc stops working on December 22, 2026, and account data is deleted within 30 days
  ([source](https://techcrunch.com/2026/10/22/arc-browser-sunsets-december-22-as-the-browser-company-doubles-down-on-dia/), opened 2026-12-12;
  [source](https://arc.net/), opened 2026-12-12). Dia, the replacement, imports Arc Spaces, Folders and link rules
  ([source](https://arc.net/), opened 2026-12-12) but runs only on macOS and Windows
  ([source](https://www.diabrowser.com/), opened 2026-12-12).
- AI that cannot be switched off pushes people away: "It seems like it should be opt-in instead of opt-out"
  ([source](https://news.ycombinator.com/item?id=46309039), opened 2026-12-12).
- Bundled crypto and extras push people away from Brave
  ([source](https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1sps2dg&limit=200), opened 2026-12-12).

Leaving after a try:

- Sync that loses data, or no sync: "lost all my bookmarks on both machines"
  ([source](https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1szse6a&limit=200), opened 2026-12-12).
- No mobile app ([source](https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1vtj04k&limit=200), opened 2026-12-12).
- Captcha loops and site breakage on forks ([source](https://www.theregister.com/2025/03/04/cloudflare_blocking_niche_browsers/), opened 2026-12-12).
- Slow security patches on forks ([source](https://www.ctrl.blog/entry/downstream-firefox-security-updates/), opened 2026-12-12).

## 3. What competitors offer

Condensed from 42 competitor pages opened on 2026-12-12 (full list in section 7).

| Feature | Who has it | Sadim today |
| --- | --- | --- |
| Ad and tracker blocking on by default | Brave, Opera, Vivaldi, DuckDuckGo, Orion, Waterfox, LibreWolf | SShield, on by default |
| Free VPN in the browser | Opera, Vivaldi (Proton), Edge Secure Network, Firefox 151 and 161 | VPN handler for the user's own WireGuard or proxy; no Sadim server |
| Per-site VPN rules | Firefox 161 | Per window, container, private windows, all tabs; not per site |
| Tor in a private window | Brave only | Yes, "New private window with Tor" |
| Command palette | Floorp (F2), Vivaldi Quick Commands | Yes, F2 or ">" |
| Fire button that clears recent data | DuckDuckGo, Firefox 161 | No (Firefox's Forget widget exists in ESR 153, not placed) |
| Arc import with Spaces | Dia | Yes |
| Hijri dates, prayer times | None of the 42 pages | Yes, off by default |
| Wrong keyboard layout fixer | No browser; a 16-user Chrome extension | Added in this change |
| Arabic-aware find in page | No browser | No |
| Sync | Brave, Opera, Vivaldi, Edge, Chrome, Orion, DuckDuckGo | No |
| Mobile app | Most mainstream browsers | No |

Sources: [Brave](https://brave.com/features/), [Opera VPN](https://www.opera.com/features/free-vpn),
[Vivaldi VPN](https://help.vivaldi.com/desktop/privacy/proton-vpn-for-vivaldi/), [Edge](https://www.microsoft.com/en-us/edge/features),
[Firefox 151](https://www.firefox.com/en-US/blog/more-control-firefox/), [Firefox 161](https://www.firefox.com/en-US/blog/firefox-161-updates/),
[Floorp palette](https://docs.floorp.app/docs/features/shortcuts-and-palette), [Vivaldi](https://vivaldi.com/features/),
[DuckDuckGo](https://duckduckgo.com/app), [Dia via Arc](https://arc.net/),
[HotFix extension](https://chromewebstore.google.com/detail/hotfix/bgcndgpfodpknlbgfhkaaleddlbfhgbj), all opened 2026-12-12.

## 4. Arabic and MENA gaps

- Typing in the wrong layout is handled only by small extensions; "HotFix" has 16 users
  ([source](https://chromewebstore.google.com/detail/hotfix/bgcndgpfodpknlbgfhkaaleddlbfhgbj), opened 2026-12-12).
  Firefox once switched layouts automatically between Arabic and English, removed it as "too buggy to be useful", and
  the request to bring it back (bug 413267) is still NEW
  ([source](https://bugzilla.mozilla.org/rest/bug/413267/comment), opened 2026-12-12).
- Find in page: Firefox folds generic diacritics but has no Arabic-specific handling in nsFind
  ([source](https://searchfox.org/mozilla-central/source/toolkit/components/find/nsFind.cpp), opened 2026-12-12); PDF.js
  issue 2575 on Arabic search has been open since 2013 ([source](https://github.com/mozilla/pdf.js/issues/2575), opened 2026-12-12).
  Measured on the Sadim test build (Gecko from Firefox ESR 153.9.0), on a page with both spellings: alef with hamza
  (أ, إ, آ) and tashkeel fold already; «المدرسه» finds only the one «المدرسه» and neither «المدرسة», «مستشفي» finds
  nothing against «مستشفى», and «مسئولية» finds nothing against «المسؤولية».
- Arabic in the PDF viewer: copying «غير» gives «غري» (bug 2063904)
  ([source](https://bugzilla.mozilla.org/rest/bug/2063904/comment), opened 2026-12-12).
- VPN use is high: UAE 39.7% of internet users, Saudi Arabia 27.9%, Egypt 20.9%
  ([source](https://vpnstatistics.net/vpn-usage-by-country/), opened 2026-12-12); UAE and Saudi Arabia are rated "Not Free"
  with sites blocked ([source](https://freedomhouse.org/country/united-arab-emirates/freedom-net/2025), opened 2026-12-12;
  [source](https://freedomhouse.org/country/saudi-arabia/freedom-net/2025), opened 2026-12-12).
- Hijri and prayer add-ons for Firefox have from 9 to a few thousand users
  ([source](https://addons.mozilla.org/api/v5/addons/addon/hijri-calendar/), opened 2026-12-12), and SalamWeb, the
  one Muslim-focused browser with prayer times, closed in 2021 ([source](https://en.wikipedia.org/wiki/SalamWeb), opened 2026-12-12).
  Inference: these are good to have, not a reason to switch on their own.
- Sadim already bundles the Arabic spell check dictionary for every interface language (Measured: `dictionaries/ar.dic`
  in the test build's omni.ja), which Firefox does only for Arabic builds
  ([source](https://bugzilla.mozilla.org/rest/bug/1967733/comment), opened 2026-12-12).

## 5. Ranked candidates

Value: how many people it helps and how strong the evidence is (5 high). Cost: work in Sadim's own files, patches to
Firefox, servers (5 high). Rules: fits Sadim's rules (both languages, right to left, Saqr Icons, no data leaving the
device without a choice). Score = value × 2 minus cost.

| Rank | Feature | Value | Cost | Rules | Score | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Retype in Arabic and English (wrong layout fixer) | 4 | 1 | Yes, on device | 7 | Bug 413267 open; only a 16-user extension; every Arabic typist switches layouts |
| 2 | Arabic-aware find in page (ة/ه, ى/ي, ؤ/ئ/ء, tatweel) | 4 | 2 | Yes | 6 | Measured gap above; nsFind has no Arabic folding |
| 3 | Arc refugee path: a "Coming from Arc?" entry, link rules, Peek | 3 | 2 | Yes | 4 | Arc ends 2026-12-22; Dia is macOS and Windows only, Sadim runs on Linux too |
| 4 | Fire button: forget the last 5 minutes, 2 hours or day | 3 | 2 | Yes, Saqr icon needed | 4 | Firefox 161 and DuckDuckGo have it; Firefox's Forget widget is in ESR 153 |
| 5 | Arabic PDF fixes: copy order, find with folding | 4 | 4 | Yes | 4 | Bug 2063904; PDF.js issue 2575 since 2013 |
| 6 | Sync or encrypted backup without a Sadim account server | 5 | 5 | Needs a design for where data goes | 5 | Top churn reason; "Sync versioning" asks |
| 7 | Per-site VPN rules | 3 | 2 | Yes | 4 | Firefox 161 |
| 8 | Data saver (images, video quality, a usage meter) | 2 | 3 | Yes | 1 | UAE mobile data $4.61 per GB ([source](https://www.cable.co.uk/mobiles/worldwide-data-pricing/), opened 2026-12-12) |
| 9 | Kashida justification in reader view | 2 | 3 | Yes | 1 | Bug 185600 open since 2002 |
| 10 | Hijri option in date pickers | 2 | 3 | Yes | 1 | No requests in Bugzilla |
| 11 | Gulf e-government and bank compatibility checks | 3 | 3 | Yes | 3 | Firefox 2.75% in Saudi Arabia |
| 12 | Mobile app | 5 | 5 | Large new product | 5 | Mobile is most traffic in 8 of 9 target markets |
| 13 | On-device Arabic voice input | 3 | 5 | Blocked until Sadim moves past ESR 153 | 1 | SpeechRecognition arrived in Firefox 160 |

Sync and a mobile app score high on value but each is a product of its own; they are listed, not picked.

## 6. Top 5

1. **Retype in Arabic and English.** Text typed with the wrong layout on ("lvpfh" for «مرحبا», «اثممخ» for "hello") is
   the most common Arabic typing slip, and no browser fixes it. It runs on the device, needs no patch to Firefox and
   no server, and the user sees the result before choosing it. Built in this change: the page's context menu on a
   text field offers "Retype in Arabic: مرحبا" or «أعِد الكتابة بالإنجليزية: hello world»; Undo restores the text.
   It is on by default (owner, 2026-12-13), the one regional feature that is, since it shows only for such text;
   Settings, Languages, Regional turns it off.
2. **Arabic-aware find in page.** People spell ة/ه, ى/ي and hamza seats both ways, and Firefox finds only one of them.
   Folding these when "Match Diacritics" is off would make Ctrl+F work on Arabic news and government pages. It needs a
   change to nsFind (a patch) or a find layer in Sadim's own code; not built here.
3. **Arc refugee path.** Arc closes in ten days. Sadim already imports Spaces, pinned tabs and folders (this change also
   turns on the sidebar layout after importing spaces, so they are visible). What is missing: an entry on first run
   and on the new tab for Arc users, and Arc's link rules and Peek.
4. **Fire button.** Firefox 161 and DuckDuckGo let people clear recent activity in one click; privacy is the first
   reason people switch. Firefox's Forget widget already exists in ESR 153; Sadim needs to place it, name it in both
   languages and give it a Saqr icon.
5. **Arabic PDF text fixes.** Copying Arabic from PDFs reverses or reorders letters, and PDF search has no Arabic
   folding. High value for students and government forms, but PDF.js work costs more than the others.

## 7. Sources

All opened on 2026-12-12.

Market and switching: https://gs.statcounter.com/browser-market-share,
https://gs.statcounter.com/browser-market-share/desktop/worldwide, https://gs.statcounter.com/browser-market-share/all/saudi-arabia,
https://gs.statcounter.com/browser-market-share/all/united-arab-emirates, https://gs.statcounter.com/browser-market-share/all/egypt,
https://gs.statcounter.com/browser-market-share/desktop/jordan, https://gs.statcounter.com/browser-market-share/all/algeria,
https://gs.statcounter.com/platform-market-share/desktop-mobile-tablet/united-arab-emirates,
https://www.opera.com/research/state-of-browser-choice/part-1,
https://www.pcworld.com/article/3160794/the-last-lifeline-for-ublock-origin-in-chrome-is-almost-gone-for-good.html,
https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1qks0t6&limit=200,
https://techcrunch.com/2026/10/22/arc-browser-sunsets-december-22-as-the-browser-company-doubles-down-on-dia/,
https://news.ycombinator.com/item?id=46309039, https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1sps2dg&limit=200,
https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1szse6a&limit=200,
https://arctic-shift.photon-reddit.com/api/comments/tree?link_id=1vtj04k&limit=200,
https://www.theregister.com/2025/03/04/cloudflare_blocking_niche_browsers/, https://www.ctrl.blog/entry/downstream-firefox-security-updates/,
https://pontoon.mozilla.org/ar/firefox/project-info/.

Competitors: https://brave.com/features/, https://arc.net/, https://www.diabrowser.com/, https://www.opera.com/features/free-vpn,
https://help.vivaldi.com/desktop/privacy/proton-vpn-for-vivaldi/, https://vivaldi.com/features/, https://www.microsoft.com/en-us/edge/features,
https://www.firefox.com/en-US/blog/more-control-firefox/, https://www.firefox.com/en-US/blog/firefox-161-updates/,
https://docs.floorp.app/docs/features/shortcuts-and-palette, https://duckduckgo.com/app.

Arabic and MENA: https://w3techs.com/technologies/details/cl-ar-,
https://web.archive.org/web/20240511094044/https:/www.internetworldstats.com/stats7.htm,
https://chromewebstore.google.com/detail/hotfix/bgcndgpfodpknlbgfhkaaleddlbfhgbj, https://bugzilla.mozilla.org/rest/bug/413267/comment,
https://searchfox.org/mozilla-central/source/toolkit/components/find/nsFind.cpp, https://github.com/mozilla/pdf.js/issues/2575,
https://bugzilla.mozilla.org/rest/bug/2063904/comment, https://vpnstatistics.net/vpn-usage-by-country/,
https://freedomhouse.org/country/united-arab-emirates/freedom-net/2025, https://freedomhouse.org/country/saudi-arabia/freedom-net/2025,
https://addons.mozilla.org/api/v5/addons/addon/hijri-calendar/, https://en.wikipedia.org/wiki/SalamWeb,
https://bugzilla.mozilla.org/rest/bug/1967733/comment, https://www.cable.co.uk/mobiles/worldwide-data-pricing/.

The working notes behind this summary drew on 211 pages (42 on competitors, 109 on market share and switching, 60 on
Arabic and MENA needs). They are not committed; every claim used above is cited inline.
