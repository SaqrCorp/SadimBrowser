# Screenshots of Sadim for the website

Every picture of the browser on the website is a screenshot of a built Sadim, never a drawing. They were taken on
2026-12-17 from the beta `153.9.0.1b2` (Linux x64) under Xvfb at twice the pixel density, with a fresh profile per
language and scheme, then cropped to the one thing the page's words describe and saved as WebP. The pages opened in
them are a local test site (`news.example`, served over HTTPS on the capture machine) and Wikipedia's article Nebula
(Arabic: «سديم»), so no real person's data is pictured.

| Name | What it shows |
| --- | --- |
| `home` | The new tab after one visit to `news.example`: the greeting, the time and the weather, the blocking card ("Blocked 3 this week"), the mark and the search box. The hero on a wide screen |
| `homephone` | The same new tab cut to its top corner (greeting, time, weather, the blocking card), for the hero on a phone |
| `shield` | The site panel on `news.example`, cut to the panel: blocked on this page, ads and trackers, the servers, the switch for this site |
| `tabs` | Vertical tabs, cut to the sidebar and the edge of the page beside it |
| `tor` | A Private window with Tor on `about:sadim-tor` once connected, the whole window at 712 px with its tab strip and toolbar, cut under the connected card (English is padded with the page's own colour to the Arabic height; captured on the beta, 2026-12-17) |
| `count` | The last frame of the `count` clip: the site panel on `news.example/live/` once all 12 test trackers and ads are blocked |
| `tabsclip` | A frame of the `tabs` clip with the tabs in the sidebar |
| `wasl` | The page's context menu on a news story with Wasl's submenu open |
| `nour` | The address bar with a search typed: "Search with Nour", then a page from history |
| `actions` | The actions list (F2) over a page, with the shortcuts |
| `split` | Two pages of `news.example` in split view |
| `reader` | Reader view of a story, with the Hijri date turned on in Settings, Languages, Regional |
| `vpn` | Settings, VPN, with no connection added yet |
| `savers` | Settings, Performance: unload tabs, save energy on battery, use less data |
| `arc` | The import window with Arc picked, reading the Arc test profile in `arcimport/tests/fixtures/` |
| `updates` | The About Sadim window saying Sadim is up to date |

The home page also has two short clips in `site/assets/clips/` (`<name>-<lang>-<scheme>.mp4`, H.264, muted, under
200 KB each), recorded from the same beta and cropped the same way: `count`, the site panel counting up as
`news.example/live/` loads 12 test trackers and ads (the first 0.8 s, before the panel opens, cut), and `tabs`, the
tabs moving from the top to the sidebar and back from the tab menu. Each plays over the still of its last frame
(`count`, `tabsclip`), which is what shows without script and with reduced motion.

Each name exists as `<name>-<lang>-<scheme>-<width>.webp` for `ar` and `en`, `light` and `dark`, at two widths: the
size the page draws it at and twice that (`home` at 1100 and 1400). The home page uses `home`, `homephone`, `count`,
`tabsclip` and `tor`; the features page (`/<lang>/features/`) uses the rest as well. `site/lib/pages.mjs` (`SHOTS`) lists the widths
and heights, and `site/tests/build.test.mjs` caps each file's size and each page's total.

Retake them when a pictured screen changes: the same window size, a fresh profile, no other add-ons, and only
pages that are public or local. Commit all four of a name's variants together.
