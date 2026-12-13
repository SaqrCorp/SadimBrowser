/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Sadim's built-in themes, in the shape of Firefox's BuiltInThemeConfig, which
 * takes this map in place of Firefox's Light, Dark and Alpenglow
 * (patches/0187-sadim-appearance.patch). Firefox's BuiltInThemes installs every
 * entry at idle startup and when the Themes list opens, and shows
 * `${path}preview.svg` on its card.
 *
 * `inApp` themes keep the page and frame on Sadim's own tokens: Firefox sets no
 * lwtheme attribute for them, and each manifest asks for no colour scheme of
 * its own, so light and dark follow the system or Settings, Appearance. The
 * colours are in theme/toolkit/themes/shared/sadim/appearance.css, keyed on
 * extensions.activeThemeID. The ids, the version and the folders come from
 * palettes.json; tests/appearance checks this map against it.
 */

const VERSION = "1.0.0";
const NAMES = ["dusk", "dune", "oasis", "sea", "charcoal", "night"];

export const SadimThemeConfig = new Map(
  NAMES.map(name => [
    `${name}@themes.sadim`,
    {
      version: VERSION,
      path: `resource://sadim-themes/${name}/`,
      inApp: true,
    },
  ])
);
