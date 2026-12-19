# Sadim's illustrations

Sadim draws its own pictures where Firefox shows an illustration: the error pages, the empty states, the crashed
tab, about:license and the privacy shields; the website draws its own in the same line (section 10). This page is
the system they follow, the list of every place Firefox shows a picture and what Sadim shows there, and how a new
drawing ships.

## 1. What an illustration is for

A picture on a page that says something has gone wrong, or that a list is empty, tells the reader at a glance what
happened before they read a word. Sadim's pictures do that with one real object that means the thing: a cable pulled
out of its socket, a page behind a barrier, a chain with a broken link, a closed padlock, an empty shelf. No
characters, no mascots, no abstract shapes or blobs, no scenery for its own sake.

- **One idea a picture.** One object carries the meaning; at most two small supporting shapes (a clock over the
  shelf, the stripes on the barrier). One picture a page.
- **Neutral tone.** Never a joke and never alarm. A security error gets a plain barrier, not a frightened face; the
  words on the page say how serious it is.
- **The picture supports the words, never replaces them.** Every page that shows one also says it in text, so the
  picture is decoration to a screen reader (Firefox's own `alt=""` stays).
- **Where there is nothing to say, no picture.** A promo or a feature Sadim turns off keeps an empty file
  (`branding/blank/`), never a drawing.

## 2. Built from the mark

The Sadim mark (`brand/sadim/`, from row 1 of `docs/design/Branding.svg` by `scripts/make-branding-art.py`) is a
flowing shape in steel that turns violet towards its base, standing over a separate thin bar. The drawings take three
things from it:

- **The two colours and their order.** Steel is the object, the structure, what the reader recognises. Violet is the
  part that carries the meaning: the break, the check, the stripes, the seal, the slash. Steel above, violet below,
  as in the mark.
- **The ground line.** Every scene stands on a short violet line under the object, separate from it, as the mark's
  bar stands under its shape. Spots of 64 px and under have no room for it and leave it out.
- **No gradient.** The mark is the one gradient Sadim draws. Its drawings are flat.

## 3. Colour

Only these four values appear in a drawing, and `tests/identity/test_illustrations.py` fails on any other.

| Role | Light | Dark | Contrast |
| --- | --- | --- | --- |
| Steel: the object's lines | `#3a5a7a` | `#899caf` | 7.18:1 on white, 6.51:1 on the light canvas `#f4f3f8`; 5.84:1 on the dark card `#1e1e2a`, 6.55:1 on the dark canvas `#131319` |
| Violet: the meaning, the ground line | `#6c4f98` | `#a795c1` | 6.54:1 on white, 5.93:1 on `#f4f3f8`; 6.05:1 on `#1e1e2a`, 6.80:1 on `#131319` |

Every line is over WCAG 2.2's 3:1 for graphics in both schemes. Fills are tints of the same two colours: steel at 10%
(16% dark) for an object's body, violet at 14% (20% dark) for a violet part's body. Solid violet only for a small
detail (the password dots, the barrier's stripes, the seal's core). No Saqr Tech colour (gold `#DAA842`, `#c0902f`,
`#8a6420`, ink `#14171D`), no white or black: the page shows through, so one file works on any surface.

Light and dark live in the file: an internal `<style>` with five classes and one `prefers-color-scheme` query. Firefox
resolves the query against the page that shows the picture, so the drawing follows the page's scheme.

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" fill="none"
  stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter"><style>.s{stroke:#3a5a7a}.v{stroke:#6c4f98}
  .t{fill:#3a5a7a;fill-opacity:.1}.u{fill:#6c4f98;fill-opacity:.14}.f{fill:#6c4f98}
  @media (prefers-color-scheme:dark){.s{stroke:#899caf}.v{stroke:#a795c1}.t{fill:#899caf;fill-opacity:.16}
  .u{fill:#a795c1;fill-opacity:.2}.f{fill:#a795c1}}</style>
  <circle class="s t" cx="60" cy="32" r="20"/>      <!-- the object: steel line, steel tint -->
  <path class="v" d="M60 20V32L69 38"/>             <!-- the meaning: violet -->
  <path class="v" d="M38 108H82"/>                  <!-- the ground line -->
</svg>
```

## 4. Line, grid and shapes

- **Outline drawings**, like Saqr Icons (24 grid, 1.75 stroke, square caps): square caps, miter joins, `fill="none"`
  on the root and a tint where a body needs mass.
- **Line weight: 2 to 3.5 px at the size the page shows it.** The file's viewBox is its Firefox size, so the stroke is
  set in that grid to land in the range where it is shown; each file's comment says the size it is drawn for.
- **Grid:** whole units, on a 4-unit grid where the shape allows; small corner radii (1 to 10 units) unless the
  object is round by nature (a chain's links); angles in steps of 15 degrees.
- **Front view only.** No perspective, no tilt, no 3D, no shadow.
- **Marks that mean the same everywhere:**
  - a dashed line (`stroke-dasharray="3 4"`): empty, or not there yet (the ghost book on the shelf, the dashed tab,
    the dashed puzzle piece);
  - three short violet ticks fanning out from a gap: broken (the cable, the chain, the tab);
  - one violet slash: blocked (the tracker's eye);
  - a check or an upright line and dot inside a shield: protected, or something needs you.
- **No text,** no letters, digits or punctuation drawn as text, no flags, hands or other symbols that change meaning
  between cultures.

## 5. Sizes

| Kind | Shown at | Stroke in its grid | Ground line | Drawings |
| --- | --- | --- | --- | --- |
| Spot | 40 to 100 px | 2.5 to 3 | from 80 px | `tracking-protection`, `shield-check`, `shield-alert`, `tab-crashed` |
| Scene | 100 to 180 px | 2.5 to 3 | yes | `security-error`, `no-connection`, `history-empty`, `tab-groups-empty`, `extensions-empty` |
| Large scene | 200 to 300 px | 3 to 4 | yes | `about-license`, `error-malformed-url`, `passwords-empty` |

Each file is under 4 KB (they are 1.0 to 1.5 KB today). The art takes no more of its card than Firefox's did; on the
error pages it sits above the words at 112 px tall.

## 6. How a scene is built

1. Name the one object that means the thing. If none does, the place gets no picture.
2. Draw it front on in steel, centred on the grid, with a steel tint for its body.
3. Add the part that carries the meaning in violet: the break ticks, the slash, the check, the dashed ghost.
4. Stand it on the violet ground line, a little narrower than the object, one gap below it.
5. Where one shape stands in front of another, stop the back line short instead of filling the front shape, so the
   drawing needs no background colour (the page behind the barrier).
6. Check it light and dark, English and Arabic, at the size the page shows it, and under 4 KB.

## 7. Right to left

The same file serves English and Arabic. Nothing is mirrored: the test fails on any `transform`. Drawings are
symmetric where the object allows; where it is not (a folder's tab, a cable's run), the side carries no meaning, as
Apple's guidance for real objects says. A picture that would ever show reading direction or forward and back motion
gets a second file for right to left, never a flip.

## 8. Where Sadim shows a picture

Checked on Firefox ESR 153.9.0's source and on the main build. "Drawing" is a file in this system; "mark" is the
Sadim mark; "blank" is an empty picture; "icon" is a Saqr Icons outline from `scripts/sync-icons.mjs`.

| Place | Firefox's file | Sadim |
| --- | --- | --- |
| Error pages: no connection, offline, timed out, server not found, the VPN's kill switch | `toolkit/themes/shared/illustrations/no-connection.svg` | Drawing `no-connection` (was the mark at the card's top, the illustration off) |
| Error pages: certificate errors and every other page Sadim will not load | `illustrations/security-error.svg` | Drawing `security-error` (was the mark) |
| The older error page Firefox keeps for a few errors | none | The mark, as before |
| Certificate viewer's error | `illustrations/error-malformed-url.svg` | Drawing `error-malformed-url` (was the `link-2-off` icon) |
| The website's missing page (`site/`, `/<lang>/404`) | none | The site's own drawing `lost` (section 10), inlined by `site/lib/icons.mjs` (the site's policy has no inline styles); `site/assets/site.css` gives its classes the same values |
| about:license | `illustrations/about-license.svg` | Drawing `about-license` (was the `scroll-text` icon) |
| Crashed tab (about:tabcrashed), crashed frame | `browser/themes/shared/incontent-icons/tab-crashed.svg` | Drawing `tab-crashed`; about:tabcrashed had no picture, it now shows the drawing at 80 px |
| Settings, Privacy and security card | `illustrations/shield-check.svg`, `shield-alert.svg` | Drawings `shield-check`, `shield-alert` (were icons) |
| about:protections, tracking card (light, dark) | `browser/base/content/logos/tracking-protection.svg`, `-dark-theme.svg` | Drawing `tracking-protection` for both (was an icon) |
| Empty history, recently closed tabs (Sadim View, the sidebar) | `browser/components/firefoxview/content/history-empty.svg` | Drawing `history-empty` (was the mark) |
| Empty about:logins and passwords list | `toolkit/components/satchel/megalist/content/icons/cpm-fox-illustration.svg` | Drawing `passwords-empty` (was the mark) |
| Main menu, list of tab groups with none | `browser/themes/shared/illustrations/tab-groups.svg` | Drawing `tab-groups-empty` (was Firefox's picture) |
| Extensions panel with no extension | `browser/themes/shared/addons/extensions-panel-empty-illustration.svg` | Drawing `extensions-empty` (was the `puzzle` icon) |
| Site panel's fox (enabled, warning, off) | `browser/themes/shared/identity-block/trustpanel-graphic-*.svg` | Blank: `privacy-panel.css` shows a Saqr Icons shield in every theme; the fox no longer ships |
| Tabs from other devices (empty, error) | `firefoxview/content/synced-tabs-*.svg` | Blank: Sync is off (were icons) |
| Address bar suggestion opt-ins | `browser/themes/shared/illustrations/market-opt-in.svg`, `yelpRealtime-opt-in.svg` | Blank: Suggest is off |
| Settings' default browser card, the PDF viewer's promo, the new tab's notice | `illustrations/kit-happy.svg`, `kit-concerned.svg`, `kit-in-circle.svg` | Mark: Firefox shows its own character there, Sadim its own mark |
| about:debugging's This Firefox, the profiler, Settings' Home, the sidebar's logo and pin promo, about:protections' passwords card | `aboutdebugging-firefox-*.svg`, `fox-smiling.svg`, `window-firefox.svg`, `sidebar/firefox.svg`, `foxy.svg`, `lockwise.svg` | Mark: these are the product's logo, not a picture of an event |
| about:privatebrowsing | `privatebrowsing/pbm-logo.svg`, `fox-tail.svg` | Mark; the fox tail blank |
| Onboarding (about:welcome), in-product messages, Mozilla's promos (VPN, Monitor, Relay, Focus, accounts, Sync, More from Mozilla, the AI window), the customise unicorn, the new tab's promos | The other `blank` rows of `branding/firefox-art.tsv` (83 in all) | Blank: Sadim's first run and home page replace them, the rest are off |
| about:robots, and the address bar under remote control | `browser/base/content/aboutRobots-icon.png`, `robot.ico`, `static-robot.png` | Icon: Saqr Icons' `bot` in the text colour (`patches/0173`); Firefox's robot pictures blank |
| Import wizard | `browser/components/migration/content/brands/*.png` | Icon: the globe for every browser (`patches/0146`), as for Arc; the name says which browser. The other browsers' logos blank (owner, 2026-12-13) |
| Add-ons manager theme previews | `toolkit/mozapps/extensions/default-theme/preview.svg`, `browser/themes/addons/*/preview.svg` | The themes work's |
| New tab lists widget, wallpapers, World Cup widget | `browser/extensions/newtab/data/content/assets/lists-empty-state-*.svg`, `wallpapers/`, `worldcup-*.png` | Not shown: Sadim's home page replaces Firefox's new tab sections |
| PDF viewer, reader view | pdf.js toolbar images; none | Icons only, no illustration |

## 9. How a drawing ships

- The files are `theme/toolkit/themes/shared/sadim/illustrations/<name>.svg`, written by hand. `scripts/sync-icons.mjs`
  leaves `sadim/` folders alone, so the Generated files check does not touch them.
- `branding/firefox-art.tsv` names, for each Firefox file, `illustration:<name>` and where it shows.
  `scripts/apply.sh` copies the drawing over Firefox's file at the same path, so every page that shows Firefox's
  picture shows Sadim's with no patch; it fails if Firefox no longer has the path or the drawing is missing.
- `scripts/check-package-names.py` fails a package that still holds Firefox's picture at any listed path
  (`scripts/firefox-art.sha256`, rewritten with `--make-known` when the list changes).
- `tests/identity/test_illustrations.py` checks every drawing against this page: the four colours with a dark lift
  for each, no gradient, text, link, script or transform, a viewBox that matches the file's size, square caps, tints
  at 20% or less, under 4 KB, not a Firefox file; and that every drawing is used, every row names one, and
  `scripts/sync-icons.mjs` writes none of these paths.
- The error pages show the drawing because `browser.netError.illustration.enabled` is true (`settings/prefs.js`);
  `theme/toolkit/themes/shared/sadim/content.css` puts it above the words. about:tabcrashed's drawing is also placed
  by `content.css`.

## 10. The website

The owner, 2026-12-17: the website needs drawings of its own as well as the browser's screenshots, each at the scale
of the section it explains, not the size of an icon. They follow this page's line, colours and classes, with one
change for the site only: a website composition may layer real screenshots, tilt them a few degrees and stand
drawings behind and beside them for depth, and a shape inside a drawing may be turned a few degrees (a card in a
stack, a window behind another). The drawings stay flat line drawings: no characters, no mascots, no gradient, no
shadow, no text. Each frames a real screen or explains a feature, a section or an empty state; none stands alone.

The files are `site/drawings/<name>.svg`, written by hand with no `<style>` (the site's policy has none): `art()` in
`site/lib/icons.mjs` inlines them hidden from screen readers, and `site/assets/site.css` colours `.s`, `.v`, `.t`,
`.u` and `.f` with the page's steel and violet, as for the missing page above. The site adds `.b`, a fill in the
colour of the surface the drawing stands on (`--ill-back`: the page's, and the stage's on the stage), so a shape in
front hides the line behind it. `site/tests/build.test.mjs` checks each file (square caps, the six classes, no
text, style, script or link, at most 4 KB) and where it shows. A drawing that points a direction (something coming
in from the page's edge, a path, an arrow across) has its own right to left file, `<name>-rtl.svg`, the same drawing
in `matrix(-1 0 0 1 <width> 0)`; the Sadim mark, the download and the empty states point nowhere and have one file.

| Drawing | Built from | Where | What it does |
| --- | --- | --- | --- |
| `stack` | Two Sadim windows with their tab strips, turned a degree or so | Home, the stage, behind the window's screenshot | Only the tab strips show above the screenshot, so the window stands in front of others |
| `mark` | The Sadim mark in outline, its bar in violet | Home, the stage, behind the window at its inline-start edge, from 1280 px | Sadim's own shape behind its window; never turned or mirrored |
| `trackers`, `trackers-rtl` | An ad, two trackers' eyes, each struck through, and a violet line | Home, the stage, beside the site panel's screenshot from 1200 px, with the count the screenshot shows (3) | What the panel stopped came in from the page's edge and stopped at the line beside it |
| `trackers-row`, `trackers-row-rtl` | SShield's shield (`components/sadimshield/content/sshield-icon.svg`) with its check, a violet line and the same three marks | Home, the stage, below the window on a phone, with the same count | The same story where the panel's screenshot does not fit |
| `requests`, `requests-rtl` | A scene, 560 by 480: a Sadim window with the shield at the start of its address field, a slot under it for the site panel's screenshot (the `count` clip), and beside it the page's text, two ads and two trackers; each is struck through in turn, then the shield fills | Home, the first feature, about 640 px wide | What a page asked for and what was stopped, beside the panel counting it |
| `tabs-fold`, `tabs-fold-rtl` | A scene, 560 by 480: a Sadim window with its tabs on top, the chosen one violet, and in front of it a slot for the sidebar's screenshot (`tabs`); the chosen tab's way from the strip into the sidebar, then the way back | Home, the tabs feature, about 640 px wide | One switch moves the tabs, and back |
| `relays`, `relays-rtl` | A scene, 560 by 480: a computer, a violet path through three relays, and a window frame with its violet tab whose slot holds the Tor window's screenshot (`torcard`) | Home, the Tor feature, about 640 px wide | A Tor window reaches a site through three relays |
| `changes`, `changes-rtl` | A stack of version cards, the newest with its channel tag and the two turning arrows of an update, on a lit stage | Home, See what changed | The newest version on top of the ones before |
| `download` | A Sadim window going down into an open box that carries the mark, on a lit stage | Home, the closing section; the download page's heading | Where the files go; no system's logo |
| `not-yet` | A calendar with a dashed clock beside three dashed version cards | The update log with no version; a download card with no files | Nothing here yet, the dashed line as in section 6 |
| `lost` | A Sadim window whose page is a dashed outline, beside a chain with its link broken | The website's missing page | The link that led here is broken and the page is not there |

The site panel's screenshot on the stage stands turned 3 degrees on a violet plate turned the other way, by
`rotate` in `site.css` (no shadow).

A scene (owner, 2026-12-18, from the browser sites study in `docs/research/2026-12-18-browser-sites.md`) is a
drawing that leaves a slot for a real screenshot: `site.css` lays the screenshot over it at 64% of the drawing's
width, at the slot's place in the 560 by 480 grid, so the two stay together at every size, and the right to left
file has the slot at the other side, where the Arabic screenshot goes. On a phone (560 px and under) the scene
shows only the part of the drawing around the slot, 390 to 406 of its 560 units, so the screenshot is drawn at
0.72 of its size or more at 390 px instead of about half. The beats beside the slot then fall outside it; what
plays there is the clip and the shield filling (`requests`), the chosen tab's way into the sidebar and back
(`tabs-fold`) and the path's last arrow into the window (`relays`). The drawing is the picture's ground and
explanation, never a copy of the screen: no text in it, and the screenshot carries the words.

A drawing that tells a story carries its beats as attributes, which `site.css` plays and `build.test.mjs` checks
(`docs/DESIGN.md`, Motion): `data-act` on a part names how it arrives (`rise`, or `fly` in along its line from the
inline end), `data-step` (0 to 7) its order, 320 ms apart, and `art()` marks the drawing `data-story` where it
plays. A scene is marked on its figure instead, so the scene and its screenshot arrive as one picture and the
drawing's parts then play around the screenshot once 60% of the scene shows. The stack, the mark and a scene's
window or frame carry none: they arrive with their picture and never move. A part's own drawn position is its last
frame, so with reduced motion or without script the drawing is whole and still.

## 11. Sources

Read on 2026-12-13.

- Firefox Photon, Illustration (archived): illustrations for frustration, loss and errors, 20 to 40% of the space, not
  when the user is in danger. https://web.archive.org/web/20191001034152/https://design.firefox.com/photon/visuals/illustration.html
- Firefox Acorn, empty states: the art belongs to the feature or the slot stays empty; light, dark and private.
  https://acorn.firefox.com/latest/mobile/components/empty-state/android-cUm2wK16
- Material Design, empty states and imagery: one focal point, neutral tone, the image is not interactive.
  https://m2.material.io/design/communication/empty-states.html, https://m2.material.io/design/communication/imagery.html
- Material 3, designing icons: keylines, 2 dp stroke, square terminals, face forward.
  https://m3.material.io/styles/icons/designing-icons
- Atlassian, illustrations and empty states: one concept a spot, neutral or light tone, metaphors and translation.
  https://atlassian.design/foundations/illustrations, https://atlassian.design/components/empty-state/usage
- Microsoft, Fluent illustrations: one symbolic metaphor, shapes shared with the icon set.
  https://microsoft.design/articles/embracing-vibrant-universality-in-fluent-illustrations/
- Apple HIG, right to left: do not flip illustrations or real objects; draw a second version if direction matters.
  https://developer.apple.com/design/human-interface-guidelines/right-to-left
- GitLab Pajamas, creating and exporting illustrations: one 2 px stroke, square caps, miter joins, a dashed stroke for
  empty, no text, colours as variables checked in both themes.
  https://design.gitlab.com/product-foundations/illustration-creation-guide/,
  https://design.gitlab.com/product-foundations/illustration-export-guide/
- IBM pictograms: one stroke, front or profile views, angles in 15 degree steps, 4.5:1 contrast.
  https://www.ibm.com/design/language/iconography/pictograms/design/
- Shopify Polaris, illustrations (archived): one idea, flat, few colours, the same weight across a set.
  https://web.archive.org/web/2021id_/https://polaris.shopify.com/design/illustrations
- Salesforce Lightning, illustrations: one a page, the art adds to the text.
  https://www.lightningdesignsystem.com/2e1ef8501/p/759a28-illustrations
- Brave's error art is Chromium's (a sad page, a triangle, a clock, a signal, the dinosaur); a branded set was
  proposed and closed: https://github.com/brave/brave-browser/issues/1149. Arc's and Vivaldi's error and empty art
  could not be checked from a published source.
