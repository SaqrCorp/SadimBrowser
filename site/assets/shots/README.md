# Screenshots of Sadim for the website

Every picture of the browser on the website is a screenshot of a built Sadim, never a drawing. They were taken on
2026-12-13 from the test build of `main` (`153.9.0.1a0`, Linux x64) under Xvfb at 1280 by 800, with a fresh profile
per language and scheme, then cropped and saved as WebP.

| Name | What it shows |
| --- | --- |
| `tabs` | Tabs above the address bar, on Wikipedia's article Nebula (Arabic: «سديم») |
| `sidebar` | The same window with vertical tabs, the address field in the toolbar beside them (retaken 2026-12-13 from `main` at 241965f, with Wikipedia's own setting to follow the system's scheme set by its `mwclientpreferences` cookie) |
| `newtab` | A new tab: the greeting, the time and the weather, SShield's state, the mark and Nour's search box |
| `tor` | A Private window with Tor, on its connection page once connected |
| `settings` | Settings, General: the Built into Sadim tiles |
| `shield` | The site panel's SShield section on a recipe site, cropped to the panel |

Each name exists as `<name>-<lang>-<scheme>-<width>.webp` for `ar` and `en`, `light` and `dark`, at 720 and 1280
pixels wide (`shield` at 600 and 880). `site/lib/pages.mjs` (`SHOTS`) lists the widths and heights, and
`site/tests/build.test.mjs` caps each file's size and each page's total.

Retake them when a pictured screen changes: the same window size, a fresh profile, no other add-ons, and only
pages that are public. Commit all four of a name's variants together.
