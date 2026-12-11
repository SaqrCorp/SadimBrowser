# The Sadim mark

These SVGs are exported by `scripts/make-branding-art.py` from the first row of the owner's brand board,
`docs/design/Branding.svg`. Do not edit them by hand: change the board, rerun the script and commit both.

| File | What | From |
| --- | --- | --- |
| `sadim-tile.svg` | The app tile, for the operating system's app icon only: white mark with its drop shadow on the indigo (`#3A5A7A`) to purple (`#6C4F98`) gradient | The left tile, as drawn |
| `sadim-tile-light.svg` | The gradient mark on white | The right tile, as drawn |
| `sadim-tile-small.svg` | The app tile without the thin second underline and the shadow, for 16 to 24 px, where both blur | Derived from the left tile |
| `sadim-tile-private.svg` | Private windows: the white mark on deep violet (`#2B203D`, the purple at 40% over black; white on it 15.3:1), no shadow `[CONFIRM]`. No Saqr Tech colour (`.agents/memory/no-saqr-colours.md`) | Derived from the left tile |
| `sadim-mark.svg` | The gradient mark alone, transparent, cropped to the mark | The right tile |
| `sadim-mark-white.svg` | The white mark alone, transparent, cropped to the mark | The left tile |
| `sadim-mark-plain.svg` | The mark in one colour, `context-fill`: drawn in the colour of wherever it is, black on light and white on dark (the new tab's tab icon, Settings' Sadim icon) | `sadim-mark-white.svg` |
| `sadim-mark-auto.svg` | The mark in one colour for images that take no `context-fill`: black, and white when the page is dark (`prefers-color-scheme` inside the SVG). Square. It is `branding/sadim/content/about-logo.svg`, which every in-app use of the app icon points at (`scripts/plain-mark.py`), and replaces Mozilla's mascot illustrations | `sadim-mark-white.svg` |

The assistant panel uses the Wasl mark from `SaqrCorp/Wasl`, not a mark from this folder or the board
(`.agents/memory/assistant-is-wasl.md`).

Open questions for the owner, `[CONFIRM]`: the tiles are square as drawn (no rounded corners); the private-window
colours; there is no Sadim wordmark yet, so the About dialog sets "Sadim" in the system font.

Rows 2 and 3 of the board are the owner's marks for Zaki (the gradient rounded square) and Nour (the black and
white "N", exported in `SaqrCorp/NourSearch`). Neither is part of Sadim's application branding, so neither is
exported here.
