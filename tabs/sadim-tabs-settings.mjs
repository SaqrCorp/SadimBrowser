/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Settings, General (and Tabs and browsing in the redesigned Settings): the
 * Arc-style options under Firefox's own choice of horizontal or vertical tabs
 * (the browserLayout group). They show only while vertical tabs are on:
 *
 * - the address bar at the top of the sidebar (sadim.tabs.addressInSidebar);
 * - compact mode, the sidebar hidden until the pointer reaches the edge
 *   (sadim.tabs.compact), with its key, Ctrl+Alt+C;
 * - spaces at the bottom of the sidebar (sadim.spaces.enabled).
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
  { id: PREFS.addressInSidebar, type: "bool" },
  { id: PREFS.compact, type: "bool" },
  { id: PREFS.spacesEnabled, type: "bool" },
]);

const vertical = ({ browserLayoutRadioGroup }) =>
  browserLayoutRadioGroup.value === "true";

Preferences.addSetting({
  id: "sadimTabsAddressInSidebar",
  pref: PREFS.addressInSidebar,
  deps: ["browserLayoutRadioGroup"],
  visible: vertical,
});
Preferences.addSetting({
  id: "sadimTabsCompact",
  pref: PREFS.compact,
  deps: ["browserLayoutRadioGroup", "sadimTabsAddressInSidebar"],
  visible: deps => vertical(deps),
  disabled: ({ sadimTabsAddressInSidebar }) => !sadimTabsAddressInSidebar.value,
});
Preferences.addSetting({
  id: "sadimSpacesEnabled",
  pref: PREFS.spacesEnabled,
  deps: ["browserLayoutRadioGroup"],
  visible: vertical,
});

const SADIM_ITEMS = [
  { id: "sadimTabsAddressInSidebar", l10nId: "sadim-tabs-setting-address" },
  { id: "sadimTabsCompact", l10nId: "sadim-tabs-setting-compact" },
  { id: "sadimSpacesEnabled", l10nId: "sadim-tabs-setting-spaces" },
];

const layout = SettingGroupManager.get("browserLayout");
if (!layout.items.some(item => item.id == SADIM_ITEMS[0].id)) {
  // After the layout picker, before Firefox's "Show sidebar".
  layout.items.splice(1, 0, ...SADIM_ITEMS);
}
