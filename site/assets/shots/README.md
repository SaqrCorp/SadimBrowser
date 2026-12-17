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
| `tor` | A Private window with Tor on its connection page once connected, cut to the heading and the connected card |

Each name exists as `<name>-<lang>-<scheme>-<width>.webp` for `ar` and `en`, `light` and `dark`, at two widths: the
size the page draws it at and twice that (`home` at 1100 and 1400). `site/lib/pages.mjs` (`SHOTS`) lists the widths
and heights, and `site/tests/build.test.mjs` caps each file's size and each page's total.

Retake them when a pictured screen changes: the same window size, a fresh profile, no other add-ons, and only
pages that are public or local. Commit all four of a name's variants together.
