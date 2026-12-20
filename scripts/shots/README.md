# Capturing the site panel for `site/assets/shots/shield-*`

Every picture of the browser on the site is a screenshot of a built Sadim (`site/assets/shots/README.md`). This
directory is what makes that reproducible: the fixture the panel is captured on, the server that answers for it,
and the rules the frames follow.

## The fixture

`fixture/` is served as `https://news.example/` on the capture machine. It is not a mockup of a page and its
numbers are not written anywhere: they are what SShield reports for the requests the page makes.

| Page | Requests it makes | What the panel must read |
| --- | --- | --- |
| `fixture/index.html` (`/`) | `pagead2.googlesyndication.com/pagead/js/adsbygoogle.js` (ad), `www.google-analytics.com/analytics.js` (tracker) | Blocked on this page: 2, Ads 1, Trackers 1 |
| `fixture/three/index.html` (`/three/`) | the same two, plus `securepubads.g.doubleclick.net/tag/js/gpt.js` (tracker) | Blocked on this page: 3, Ads 1, Trackers 2 |

The front page is the one the `shield-*` frames are taken on, and its 2 is the point: the home page's hero
recording shows a new tab reading "2 ads and trackers blocked this week", so the panel beside it has to read 2 on
the page or the two pictures contradict each other on one screen. `three/` exists only for the frame check below —
it reproduces the 17 December captures, which were taken with 3 blocked.

## The server

`serve.py` answers for `news.example` on `127.0.0.1:8443` as an HTTP CONNECT proxy: the browser is told by a PAC
file to send that one host here, the proxy answers the CONNECT, and the TLS session that follows uses a
certificate this machine signs for `news.example` with a CA it makes on first run. The CA is added to the capture
profile as trusted, so the panel reads "Connection secure" because the connection is secure — not because a
certificate error was clicked through. Nothing leaves the machine: the fixture's only off-origin requests are the
ad and tracker hosts the page names, and SShield stops them before they are sent.

## The frame

- Window: Xvfb `2732x1536x24` with `xfwm4`, the browser maximised, `layout.css.devPixelsPerPx=2`.
- A fresh profile per language and scheme, no add-ons, `intl.locale.requested` set, `ui.systemUsesDarkTheme` for the
  scheme, `sadim.regional.arabicIndicDigits` on for Arabic.
- The panel is opened from the shield button in the address bar (`#sadim-shield-button`), not from the identity box.
- The crop is the panel's own rect from `getBoundingClientRect()` on `#trustpanel-popup`, plus **40 CSS px of the
  window above its top edge** (the address bar it hangs from), **407 wide by 408 tall**. That is the whole rule.
- Saved twice: `<name>-814.webp` at 814x816 device pixels, and `<name>-407.webp`, **one** LANCZOS downscale of the
  same crop. Never a second downscale, never a stretch.
- All four of a name's variants (`en`/`ar` x `light`/`dark`) are captured from the same build and committed
  together.

## The check, before any new frame is trusted

Rerun `/three/` in `en`/`light` and compare the crop with the committed `site/assets/shots/shield-en-light-814.webp`:

```sh
python3 scripts/shots/capture.py --binary <build>/sadim --verify
```

It prints the panel's rect and the mean absolute difference against the 17 December frame and exits non-zero above
the threshold in the script. The frames agree on the panel's position and width and on every line of its text; the
residual is text antialiasing and the lossy WebP of the old file. If a change to the window, the panel's anchor or
the crop rule moves anything, this check fails before a new picture is committed. A capture nobody can check
against an existing one is a claim, not a screenshot.

## Two things that are artefacts of the crop, not of the panel

- The strip of chrome above the panel is whatever the address bar happens to show at that x: a short URL can leave
  it blank where the 17 December files caught "news.example/en/". It is not a reason to retake a frame.
- The panel's own content height varies with how many hosts it lists and with the language. A frame 408 CSS tall
  taken on a page with fewer hosts can catch the divider above "This site" at its very bottom edge. That is the
  crop doing its job, not a defect in the panel.

## The frame's height is 452 in both languages from b3 on

`shield` is not one size for both languages. On `153.9.0.1b3` the Arabic SShield area lays out 38.8 CSS px taller
than the English one for identical content (476.9 against 438.1 to the settings row), and it is layout, not type:
both builds load Sora and IBM Plex Sans Arabic at 13px with the same leading. A 408-tall Arabic frame therefore
cuts the "إعدادات SShield" row. The set was retaken on 2026-12-21 at 452 CSS in both languages
(`--frame-h 452`, `site/lib/pages.mjs` `SHOTS.shield.height = 904`): the Arabic panel is whole, and the English
frame shows 44 px more of the page below it, which is page and not panel.

## Builds

The frames must come from the build the site ships. A panel captured from an older beta is a small dishonesty that
shows the moment someone puts it beside a recording from the current one — in Arabic especially, where the type
scale changed between `153.9.0.1b2` and `153.9.0.1b3` (the SShield area is 38.8 CSS px taller for identical
content, so a 408 frame cuts the settings row on b3). Retake all four of a name when the pictured screen changes.
