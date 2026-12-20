/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Settings, Appearance: Sadim's "Look and feel" group, first in the section
 * (patches/0187-sadim-appearance.patch adds it to the pane's groups and imports
 * this module from Firefox's config/appearance.mjs). Every control writes one
 * preference, and theme/toolkit/themes/shared/sadim/appearance.css applies it in
 * every window at once:
 *
 * - Mode: ui.systemUsesDarkTheme (cleared to follow the system);
 * - Theme: Sadim's built-in themes, turned on through the add-ons manager, so
 *   Add-ons and themes shows the same choice (extensions.activeThemeID);
 * - Accent colour, Tabs and toolbar, Glass, Text size, Stronger contrast and the
 *   space tint: sadim.appearance.*;
 * - Density: Firefox's browser.uidensity; Always reduce motion: Firefox's
 *   ui.prefersReducedMotion (cleared to follow the system).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { SadimAddons, DEFAULT_THEME_ID } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimaddons/SadimAddons.sys.mjs"
);

document.l10n.addResourceIds(["browser/sadim/appearance.ftl"]);
{
  const link = document.createElementNS("http://www.w3.org/1999/xhtml", "link");
  link.rel = "stylesheet";
  link.href = "chrome://browser/content/sadimaddons/appearance-settings.css";
  document.head.append(link);
}

const THEMES = [
  ["sadim", DEFAULT_THEME_ID],
  ["dusk", "dusk@themes.sadim"],
  ["dune", "dune@themes.sadim"],
  ["oasis", "oasis@themes.sadim"],
  ["sea", "sea@themes.sadim"],
  ["charcoal", "charcoal@themes.sadim"],
  ["night", "night@themes.sadim"],
];
const ACCENTS = ["theme", "violet", "steel", "blue", "teal", "green", "copper", "rose", "graphite"];
const TEXT_SIZES = ["small", "standard", "large", "larger"];
// browser.uidensity: 0 normal, 1 compact, 2 touch
const DENSITIES = [
  ["compact", 1],
  ["normal", 0],
  ["touch", 2],
];
const MODES = ["auto", "light", "dark"];

Preferences.addAll([
  { id: "ui.systemUsesDarkTheme", type: "int" },
  { id: "extensions.activeThemeID", type: "string" },
  { id: "sadim.appearance.accent", type: "string" },
  { id: "sadim.appearance.frame", type: "string" },
  { id: "browser.uidensity", type: "int" },
  { id: "sadim.appearance.textSize", type: "string" },
  { id: "sadim.appearance.contrast", type: "bool" },
  { id: "sadim.appearance.glass", type: "bool" },
  { id: "ui.prefersReducedMotion", type: "int" },
  { id: "sadim.appearance.spaceTint", type: "bool" },
  // Firefox's own panes may add one of these; adding one twice throws.
].filter(({ id }) => !Preferences.get(id)));

Preferences.addSetting({
  id: "sadimAppearanceMode",
  pref: "ui.systemUsesDarkTheme",
  get: value => (value === 1 ? "dark" : value === 0 ? "light" : "auto"),
  // undefined clears the preference, so the system decides again
  set: value => (value == "auto" ? undefined : value == "dark" ? 1 : 0),
});

Preferences.addSetting({
  id: "sadimAppearanceTheme",
  pref: "extensions.activeThemeID",
  // The add-ons manager writes the preference once the theme is on; a Promise
  // here keeps Settings from writing it first.
  set: value => SadimAddons.enableTheme(value),
});

Preferences.addSetting({
  id: "sadimAppearanceAccent",
  pref: "sadim.appearance.accent",
});
Preferences.addSetting({
  id: "sadimAppearanceFrame",
  pref: "sadim.appearance.frame",
});
Preferences.addSetting({
  id: "sadimAppearanceDensity",
  pref: "browser.uidensity",
  get: value => String(value ?? 0),
  set: value => Number(value),
});
Preferences.addSetting({
  id: "sadimAppearanceTextSize",
  pref: "sadim.appearance.textSize",
});
Preferences.addSetting({
  id: "sadimAppearanceContrast",
  pref: "sadim.appearance.contrast",
});
Preferences.addSetting({
  id: "sadimAppearanceGlass",
  pref: "sadim.appearance.glass",
});
Preferences.addSetting({
  id: "sadimAppearanceReduceMotion",
  pref: "ui.prefersReducedMotion",
  get: value => value === 1,
  set: checked => (checked ? 1 : undefined),
});
Preferences.addSetting({
  id: "sadimAppearanceSpaceTint",
  pref: "sadim.appearance.spaceTint",
});

SettingGroupManager.registerGroups({
  sadimAppearance: {
    l10nId: "sadim-appearance-group",
    iconSrc: "chrome://browser/skin/sadim/icons/paintbrush.svg",
    headingLevel: 2,
    items: [
      {
        id: "sadimAppearanceMode",
        l10nId: "sadim-appearance-mode",
        control: "moz-radio-group",
        options: MODES.map(mode => ({
          value: mode,
          l10nId: `sadim-appearance-mode-${mode}`,
        })),
      },
      {
        id: "sadimAppearanceTheme",
        l10nId: "sadim-appearance-theme",
        control: "moz-visual-picker",
        options: THEMES.map(([name, id]) => ({
          value: id,
          l10nId: `sadim-appearance-theme-${name}`,
          controlAttrs: {
            class: "setting-chooser-item sadim-theme-choice",
            imagesrc: `resource://sadim-themes/${name}/swatch.svg`,
          },
        })),
      },
      {
        id: "sadimAppearanceAccent",
        l10nId: "sadim-appearance-accent",
        control: "moz-select",
        options: ACCENTS.map(accent => ({
          value: accent,
          l10nId: `sadim-appearance-accent-${accent}`,
        })),
      },
      {
        id: "sadimAppearanceFrame",
        l10nId: "sadim-appearance-frame",
        control: "moz-radio-group",
        options: ["tinted", "neutral"].map(frame => ({
          value: frame,
          l10nId: `sadim-appearance-frame-${frame}`,
        })),
      },
      {
        id: "sadimAppearanceGlass",
        l10nId: "sadim-appearance-glass",
      },
      {
        id: "sadimAppearanceDensity",
        l10nId: "sadim-appearance-density",
        control: "moz-radio-group",
        options: DENSITIES.map(([name, value]) => ({
          value: String(value),
          l10nId: `sadim-appearance-density-${name}`,
        })),
      },
      {
        id: "sadimAppearanceTextSize",
        l10nId: "sadim-appearance-text-size",
        control: "moz-select",
        options: TEXT_SIZES.map(size => ({
          value: size,
          l10nId: `sadim-appearance-text-size-${size}`,
        })),
      },
      {
        id: "sadimAppearanceContrast",
        l10nId: "sadim-appearance-contrast",
      },
      {
        id: "sadimAppearanceReduceMotion",
        l10nId: "sadim-appearance-reduce-motion",
      },
      {
        id: "sadimAppearanceSpaceTint",
        l10nId: "sadim-appearance-space-tint",
      },
    ],
  },
});
