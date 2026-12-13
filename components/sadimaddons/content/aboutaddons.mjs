/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Add-ons and themes, Themes: one line above the list that opens Settings,
 * Appearance, where the mode, accent colour, density and text size are, so a
 * theme and the rest of Sadim's look are one step apart. Loaded by
 * aboutaddons.html (patches/0187-sadim-appearance.patch); strings in
 * browser/sadim/appearance.ftl, styles in theme/toolkit/themes/shared/sadim/pages.css.
 */

document.l10n.addResourceIds(["browser/sadim/appearance.ftl"]);

function addAppearanceLink() {
  const list = document.querySelector('#main addon-list[type="theme"]');
  if (!list || list.previousElementSibling?.classList.contains("sadim-addons-appearance")) {
    return;
  }
  const line = document.createElement("p");
  line.className = "sadim-addons-appearance";
  const link = document.createElement("a");
  link.href = "about:preferences#appearance";
  document.l10n.setAttributes(link, "sadim-addons-appearance-link");
  link.addEventListener("click", event => {
    event.preventDefault();
    window.browsingContext.topChromeWindow.openPreferences("paneAppearance");
  });
  line.append(link);
  list.before(line);
}

document.addEventListener("view-loaded", addAppearanceLink);
addAppearanceLink();
