# New tab: what people use, and protection feedback that helps

Research for the new tab's round 3 (`docs/design/REDESIGN.md`, section 12). Every source was opened or searched on
**2026-12-12**. **[O]** means the page was opened and read; **[S]** means only the search result was seen (Reddit
returned 403, Mozilla Connect 403, and support.mozilla.org a script check). Vendor pictures are linked, never copied.
Facts and opinions are kept apart.

## 1. What people use a new tab for

### Measured

| Source | Finding |
| --- | --- |
| Mozilla Test Pilot, 2011, 256,282 submissions [O] https://blog.mozilla.org/metrics/2011/08/03/test-pilot-new-tab-study-results/ | The first page loads a median 6 s after the tab opens. 17% of domains take 80% of page loads; heavy users go back to fewer sites |
| The same study broken down [O] https://www.donotlick.com/2011/09/28/how-people-use-new-tabs/ | Actions on a new tab: the address bar 53%, the search bar 27%, the bookmarks toolbar 16%, history and bookmark menus under 5%. A technical sample |
| Vivaldi poll, search [O] https://forum.vivaldi.net/topic/105447/friday-poll-search | Address field 57%, a separate search field 23%, the start page's search field 9%. Self-selected |
| Vivaldi poll, Top Sites [O] https://forum.vivaldi.net/topic/103288/friday-poll-top-sites | 37% use it, 41% have not turned it on, 22% had not heard of it |
| Vivaldi poll, Dashboard widgets [O] https://forum.vivaldi.net/topic/102308/friday-poll-we-have-a-new-feature-the-dashboard | Calendar 13%, email 10%, date 10%, notes 9%, speed dials, feeds and tasks 8% each, bookmarks 7%, privacy statistics 6% (last, tied) |
| Chrome Web Store, user counts read on the day | Momentum 2M (photo, focus, to-do); Infinity 400K (tiles, widgets); Bonjourr 300K (photo, clock); Speed Dial 2 300K; Tabliss 100K; Empty New Tab Page 100K (a blank page); start.me 100K; Humble New Tab Page 30K |
| Brave staff, October 2025 [O] https://community.brave.app/t/new-tab-layout-1-83-112-feedback-its-terrible/644098 | More top-site tiles is "one of the most requested features we've ever had"; "a surprising number" of questions about the background pictures |

### What other browsers put there

| Browser | New tab | Source |
| --- | --- | --- |
| Brave | Stats ("Trackers & ads blocked", "Bandwidth saved", "Time saved"), Sponsored Images on "every fourth new tab" | [O] https://github.com/brave/brave-core/blob/master/browser/resources/brave_new_tab_page_refresh/components/widgets/stats_widget.tsx, [O] https://brave.com/blog/sponsored-images-now-available-on-all-brave-platforms/ |
| Edge | Quick links, a background, the Microsoft News feed; no custom address for the page | [S] https://support.microsoft.com/en-us/edge/make-the-switch-to-microsoft-edge, [O] https://learn.microsoft.com/en-us/answers/questions/5553603/how-can-i-change-the-new-tab-page-in-edge |
| Chrome | Shortcuts (mine, most visited or none), themes, cards for signed-in users, in a side panel | [O] https://support.google.com/chrome/answer/11032183 |
| Opera | Speed Dial, Easy Setup, news on the start page | [O] https://help.opera.com/en/latest/start-page/ |
| Vivaldi 7.7 | Widgets and Speed Dials on one Start Page; a separate Privacy Dashboard | [O] https://vivaldi.com/blog/vivaldi-on-desktop-7-7/ |
| Arc | No new tab page: the command bar opens | [S] https://start.arc.net/command-bar-actions |
| Zen | "NEW TABS HAVE BEEN REMOVED, instead we are opting for opening the URL bar" | [O] https://github.com/zen-browser/desktop/discussions/7372 |
| Firefox | Shortcuts, stories, a weather widget (AccuWeather labelled "Sponsored"), to-do and timer widgets; about:protections lists blocks "over time" | [S] https://support.mozilla.org/en-US/kb/customize-items-on-firefox-new-tab-page, [O] https://www.firefox.com/en-US/features/protections-dashboard/ |
| Momentum, Bonjourr, Tabliss | A greeting by name, a photo, weather, one focus (Momentum); "Minimalist & lightweight", "No generative AI" (Bonjourr); "No ads" (Tabliss) | [S] https://get.momentumdash.help/hc/en-us/articles/115007780748-How-Momentum-works, [O] https://bonjourr.fr/, [S] https://tabliss.io/ |

### Design guidance

- Chromium's new tab design: the page "is not intended to be a destination... we strongly want to avoid cognitive load
  and distractions". [O] https://www.chromium.org/user-experience/new-tab-page/
- NN/g: users "rarely, if ever, customize", so defaults are what most people see. [O]
  https://www.nngroup.com/articles/customization-of-uis-and-products/

### Opinions

Hated:
- Edge's feed: "the WORST page of the internet", and it turns itself back on. [O]
  https://learn.microsoft.com/en-us/answers/questions/2398207/edges-new-tab-page-has-to-go-worst-page-of-the-int ;
  "MSN annoying rubbish KEEPS COMING BACK" [S] https://www.reddit.com/r/browsers/comments/1cbvn7m/
- Firefox: "5th time Mozilla opted me into something like this w/o asking"; "The new tab page has no functionality
  that isn't matched by the address bar". [O] https://news.ycombinator.com/item?id=41497051 ; sponsored tiles that look
  like your own [O] https://news.ycombinator.com/item?id=41292062 ; Mozilla's October 2026 survey on sponsored stories
  [O] https://piunikaweb.com/2026/10/14/mozilla-firefox-new-tab-sponsored-posts-news-survey/
- Brave: sponsored pictures "make it feel like I download adware" [S]
  https://www.reddit.com/r/brave_browser/comments/ogu86b/ ; "'Estimated Time Saved' is much much less than time
  wasted waiting for a new tab" [O] https://community.brave.app/t/opening-a-new-tab-is-way-too-slow/127093 ; "Brave
  stats are not even accurate" [S] https://www.reddit.com/r/brave_browser/comments/lva7uf/

Praised:
- Bonjourr's "No news, no ads, no AI" (684 upvotes) [S] https://www.reddit.com/r/firefox/comments/1ijudt4/
- Brave users share their stats ("Flex your brave stats") [S] https://www.reddit.com/r/brave_browser/comments/1kmbbli/ ;
  stats valued "in a corner", not as the centrepiece (the Brave thread above)
- A blank page, or the last session's tabs [O] https://news.ycombinator.com/item?id=28848712

### Ranking and what Sadim does with it

| Rank | Element | Evidence | On Sadim's new tab |
| --- | --- | --- | --- |
| 1 | Speed, and a quiet page | 6 s median; Empty New Tab Page at 100K; slow-tab complaints | Nothing animates in; one Nour request at most every 30 minutes; no feed |
| 2 | Shortcuts the user picks | 80/20; Speed Dial 2; Brave's most requested | One click: the Shortcuts switch under the search box. Off by default (owner, 2026-12-11: no tiles by default) |
| 3 | Search | 80% start in the browser's bars, 9% on the page | Central, handing off to the address bar as Firefox's box does; Nour's button picks the engine |
| 4 | Bookmarks | 16% in 2011 | The bookmarks toolbar, unchanged |
| 5 | Background picture | Momentum, Bonjourr, Tabliss | In Customize (Inspirational layout) |
| 6 | Date and clock | 10% (Vivaldi) | Top block, inline end |
| 7 | Weather | Momentum, Firefox; no measured share | In the same block as the clock |
| 8 | To-do, focus | 8 to 9% (Vivaldi) | Not built: Wasl's Planner does this |
| 9 | Privacy statistics | 6% (Vivaldi) | Replaced by the two protection blocks (section 2) |
| 10 | Greeting | Momentum only | Top block, inline end, the owner's choice; the name is optional |
| 11 | Recently closed | No data | Firefox's History menu, unchanged |
| 12 | News feed | Disliked | Behind the News switch, off |

The owner's brief fixes ranks 6, 7, 9 and 10 at the top and keeps rank 2 one click away, against the ranking. The
data does not argue for a counter at the top; it does argue for protection the user can act on, which is what the two
blocks are.

## 2. Protection feedback that helps, and counters that do not

### How Brave's numbers are made (brave-core `master` at 1a0bbcd3564e, read on the day)

- The count shown is ads plus trackers blocked (`brave_new_tab_message_handler.cc`). [O]
- Time saved is that count times 50 ms (`getTimeSaved(adsBlocked) { return adsBlocked * 50 }`). [O]
- Bandwidth saved is a per-page regression predicting log10 of bytes saved (`components/brave_perf_predictor`). [O]
- Brave's own blog calls 50 ms "very conservative and somewhat naive"; the regression scored R² 0.68 on 1,686 page
  loads, average 899 KB and median about 500 KB saved. [O] https://brave.com/blog/accurately-predicting-ad-blocker-savings/

### Research

| Source | Finding |
| --- | --- |
| Schaub et al., 24 participants [O] https://www.blaseur.com/papers/usec16browserextensions.pdf and [O] https://www.ndss-symposium.org/wp-content/uploads/2017/09/watching-them-watching-me-browser-extensions-impact-on-user-privacy-awareness-and-concerns.pdf | Many never noticed the count on the icon; nothing said what a higher or lower count means; counts fluctuate and habituate. Seeing tracking raised concern, "mitigated by feeling protected". Recommends categories over counts, colour only for exceptional states, everything on the main panel |
| Weinshel et al., 425 participants [O] https://www.blaseur.com/papers/ccs19-trackingtransparency.pdf | People guessed 10 to 20 trackers a week; the median met was 148. A personal, long-term view raised intent to protect more than static explanations. 43.5% would block even if pages break, 41.9% want pages to work |
| Bemmann et al., 227 participants [O] https://maximiliane-windl.com/papers/privacy_dashboard.pdf | Raw logging data deterred; offering control made up for it, even when the controls were rarely used |
| Herder and van Maaren, UMAP 2020 [O] https://eelcoherder.com/images/publications/2020/privacy_dashboards_20200408.pdf | Derived data (averages, classes) lowered trust more than raw data; more control raised it |
| Farke et al., USENIX Security 2021, 153 participants [O] https://ar5iv.labs.arxiv.org/html/2105.14066 | Transparency built trust but not action: about 25% planned to change anything |
| Nisenoff et al., USENIX Security 2023 [O] https://www.usenix.org/system/files/sec23fall-prepub-83-nisenoff.pdf | 69% had turned a blocker off for a site, 3.5 times as often as allowing only what was needed; 45% of breakage threads mention turning the tool off entirely. Recommends easy per-site and temporary turning off, and easy undo |
| Mathur et al., SOUPS 2018 [O] https://www.usenix.org/system/files/conference/soups2018/soups2018-mathur.pdf | 180 of 480 had met breakage; about half left the site, the rest turned blocking off by how much they trusted it |
| Mozilla shield study, 19,000 users [O] https://blog.mozilla.org/data/2018/01/26/improving-privacy-without-breaking-the-web/ | 5.7 to 9.7% turned the study off; fewer problems reported with protection on, because pages were faster |
| NN/g on vanity metrics [O] https://www.nngroup.com/articles/vanity-metrics/ | A number that only grows is a vanity metric; give it a time frame or a rate |
| uBlock Origin Lite FAQ [O] https://github.com/uBlockOrigin/uBOL-home/wiki/Frequently-asked-questions-(FAQ) | Lists update only with the extension; how fresh they are is invisible |
| Brave Shields per-site settings [S] https://support.brave.app/hc/en-us/articles/360023646212-How-do-I-configure-global-and-site-specific-Shields-settings | The list of sites with Shields off lives in a settings page |

### Firefox's own protection log (TrackingDBService, `esr153`)

[O] https://raw.githubusercontent.com/mozilla-firefox/firefox/esr153/toolkit/components/antitracking/TrackingDBService.sys.mjs

- Types: 1 trackers, 2 tracking cookies, 3 cryptominers, 4 fingerprinters, 5 social, 6 suspicious fingerprinters,
  7 bounce trackers; 0 is never stored.
- On `esr153`, `STATE_REPLACED_TRACKING_CONTENT` is recorded as trackers (Bug 2035421, 2026-05-11). SShield's blocks
  and redirects go through the same channel classifier path, so while SShield works the trackers row holds some of
  SShield's own decisions; the page leaves that row out then, and shows it only when SShield is off.
- It counts one per third-party origin per page log, per UTC day: a different unit from SShield's per-request count,
  so the two are never added together.

### What the protection blocks do instead of a counter

| Finding | Block |
| --- | --- |
| Counts without meaning habituate; categories help (Schaub) | Today's stops split into ads, trackers, harmful pages and other; harmful pages in bold, the only emphasis |
| A number needs a time frame (NN/g) | "Today on your sites" and seven days as bars; no lifetime total |
| Personal, long-term views change intent (Weinshel) | The three sites where SShield stopped the most today, by name |
| Derived numbers cost trust (Herder; Brave's own caveat) | No time or bandwidth estimate anywhere; every number is a count of SShield's own decisions on this device |
| Control restores trust (Bemmann, Herder) | Each problem state has one button: Turn on, Check for updates |
| 69% turn blocking off per site; undo must be easy (Nisenoff) | "Off on these sites", with until when, and Turn back on per site |
| List age is invisible elsewhere (uBO Lite) | The level and the lists' date in the head; stale or missing lists say so |

## 3. Mistakes to avoid

1. A feed forced on, or brought back after it was turned off.
2. Sponsored tiles that look like your own.
3. A slow page, costing more than any "time saved" figure.
4. "Time saved" or "bandwidth saved" built on one constant.
5. Lifetime counters with no time frame.
6. Expecting people to customise: the defaults are the page.
