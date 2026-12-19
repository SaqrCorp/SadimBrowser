# The Sadim mark

These SVGs are exported by `scripts/make-branding-art.py` from the first row of the owner's brand board,
`docs/design/Branding.svg`. Do not edit them by hand: change the board, rerun the script and commit both.

| File | What | From |
| --- | --- | --- |
| `sadim-tile.svg` | The owner's left tile as drawn (white mark on the indigo to purple gradient), kept as a reference only: since round 2 nothing ships a tile (owner, 2026-12-12) | The left tile, as drawn |
| `sadim-tile-light.svg` | The owner's right tile as drawn, the gradient mark on white, kept as a reference | The right tile, as drawn |
| `sadim-mark.svg` | The gradient mark alone, transparent, cropped to the mark: the logo everywhere on a light ground (app icons, installer art, the new tab, the website) | The right tile |
| `sadim-mark-dark.svg` | The same mark with its gradient lifted to steel `#899CAF` and lilac `#A795C1`, for dark grounds (the new tab in dark, private windows, Windows' dark unplated icon, the website in dark) | Derived from `sadim-mark.svg` |
| `sadim-mark-private.svg` | Private windows: the mark in the private gradient (lilac to purple). No Saqr Tech colour (internal no-saqr-colours decision) | Derived from `sadim-mark.svg` |
| `sadim-mark-auto.svg` | The gradient mark that switches itself: `sadim-mark.svg`'s colours, lifted when the page is dark (`prefers-color-scheme` inside the SVG). Square. It is `branding/sadim/content/about-logo.svg`, which every in-app use of the app icon points at (`scripts/plain-mark.py`), the new tab's tab icon and the website's favicon. The menu button is three lines (Saqr Icons' `menu`, SadimBrowser #130) | `sadim-mark.svg` |
| `sadim-mark-white.svg` | The white mark alone, for press and for anywhere a single colour is needed | The left tile |

The assistant panel uses the Wasl mark from `SaqrCorp/Wasl`, not a mark from this folder or the board
(internal assistant-is-wasl decision).

Open questions for the owner, `[CONFIRM]`: the private-window gradient; there is no Sadim wordmark yet, so the About dialog sets "Sadim" in the system font.

Rows 2 and 3 of the board are the owner's marks for Zaki (the gradient rounded square) and Nour (the black and
white "N", exported in `SaqrCorp/NourSearch`). Neither is part of Sadim's application branding, so neither is
exported here.
