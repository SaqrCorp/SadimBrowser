/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General (and Tabs and browsing in the redesigned Settings): the
 * options under Firefox's own choice of horizontal or vertical tabs (the
 * browserLayout group):
 *
 * - focus mode (sadim.focus.enabled, SadimFocus.sys.mjs), in both layouts,
 *   with its key, Ctrl+Shift+F; while it is on, whether resting on the line
 *   grows the frame (sadim.focus.revealOnLine) and, with vertical tabs,
 *   whether the window's edge shows the sidebar (sadim.focus.revealOnEdge);
 * - spaces at the bottom of the sidebar (sadim.spaces.enabled), with
 *   vertical tabs only.
 *
 * Imported by Firefox's main.js after tabs-browsing.mjs, which registers the
 * group (patches/0150-sadim-tabs.patch).
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const { PREFS } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimtabs/SadimTabsModel.sys.mjs"
);
const { TABS_FTL } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimtabs/SadimTabs.sys.mjs"
);

document.l10n.addResourceIds([TABS_FTL]);

Preferences.addAll([
  { id: PREFS.focus, type: "bool" },
  { id: PREFS.focusRevealOnLine, type: "bool" },
  { id: PREFS.focusRevealOnEdge, type: "bool" },
  { id: PREFS.spacesEnabled, type: "bool" },
]);

const vertical = ({ browserLayoutRadioGroup }) =>
  browserLayoutRadioGroup.value === "true";

Preferences.addSetting({
  id: "sadimFocus",
  pref: PREFS.focus,
});
Preferences.addSetting({
  id: "sadimFocusRevealOnLine",
  pref: PREFS.focusRevealOnLine,
  deps: ["sadimFocus"],
  visible: ({ sadimFocus }) => sadimFocus.value,
});
Preferences.addSetting({
  id: "sadimFocusRevealOnEdge",
  pref: PREFS.focusRevealOnEdge,
  deps: ["sadimFocus", "browserLayoutRadioGroup"],
  visible: deps => deps.sadimFocus.value && vertical(deps),
});
Preferences.addSetting({
  id: "sadimSpacesEnabled",
  pref: PREFS.spacesEnabled,
  deps: ["browserLayoutRadioGroup"],
  visible: vertical,
});

const SADIM_ITEMS = [
  {
    id: "sadimFocus",
    l10nId: "sadim-focus-setting",
    // Nested under the checkbox, as Firefox nests link previews' options.
    items: [
      { id: "sadimFocusRevealOnLine", l10nId: "sadim-focus-setting-reveal-line" },
      { id: "sadimFocusRevealOnEdge", l10nId: "sadim-focus-setting-reveal-edge" },
    ],
  },
  { id: "sadimSpacesEnabled", l10nId: "sadim-tabs-setting-spaces" },
];

const layout = SettingGroupManager.get("browserLayout");
if (!layout.items.some(item => item.id == SADIM_ITEMS[0].id)) {
  // After the layout picker, before Firefox's "Show sidebar".
  layout.items.splice(1, 0, ...SADIM_ITEMS);
}
